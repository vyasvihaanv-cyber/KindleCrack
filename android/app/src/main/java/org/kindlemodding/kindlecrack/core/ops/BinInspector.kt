package org.kindlemodding.kindlecrack.core.ops

import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorInputStream
import org.kindlemodding.kindlecrack.core.catalog.JailbreakCatalog
import org.kindlemodding.kindlecrack.core.catalog.ModelsCatalog
import org.kindlemodding.kindlecrack.core.catalog.VersionUtils
import org.kindlemodding.kindlecrack.core.download.Downloader
import org.kindlemodding.kindlecrack.core.model.BinInspectResult
import org.kindlemodding.kindlecrack.core.model.BinVerifyResult
import org.kindlemodding.kindlecrack.core.model.FirmwareEvaluationResult
import org.kindlemodding.kindlecrack.core.model.KindleModel
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder

object BinInspector {
    val VALID_BIN_MAGICS: Map<String, String> = mapOf(
        "FB01" to "Recovery Package v1",
        "FB02" to "Recovery Package v2",
        "FC02" to "OTA Update v1 (K3 and older)",
        "FC04" to "OTA Update v2 (Kindle 4 NT)",
        "FD03" to "OTA Update v1 (Legacy)",
        "FD04" to "OTA Update v2 (Kindle Touch / Paperwhite / Modern)",
        "FL01" to "OTA Update Language / Special",
        "SP01" to "Signed Package"
    )

    private val OTA_MAGICS = setOf("FC02", "FC04", "FD03", "FD04", "FL01")
    private val MD5_REGEX = Regex("^[a-f0-9]{32}$", RegexOption.IGNORE_CASE)
    private val MODEL_TOKENS = listOf(
        "kt2", "kt3", "kt4", "kt5", "kt6",
        "pw2", "pw3", "pw4", "pw5", "pw6",
        "koa1", "koa2", "koa3", "kv", "scribe", "colorsoft"
    )

    fun inspectUpdateBinFull(binFile: File): BinInspectResult {
        require(binFile.exists()) { "Update file does not exist: ${binFile.absolutePath}" }
        val size = binFile.length()
        require(size >= 64L) { "File is too small to be a valid Kindle .bin package." }

        val readLen = minOf(size, 4096L).toInt()
        val buf = ByteArray(readLen)
        FileInputStream(binFile).use { it.read(buf, 0, readLen) }

        val magic = String(buf, 0, 4, Charsets.US_ASCII)
        val magicDesc = VALID_BIN_MAGICS[magic]
        val isOta = magic in OTA_MAGICS

        var sourceRev: Long? = null
        var targetRev: Long? = null
        var deviceIdHex: String? = null
        var md5Sum: String? = null

        if (isOta) {
            val bb = ByteBuffer.wrap(buf).order(ByteOrder.LITTLE_ENDIAN)
            sourceRev = bb.getInt(4).toLong() and 0xFFFFFFFFL
            targetRev = bb.getInt(8).toLong() and 0xFFFFFFFFL
            val devCode = bb.getShort(12).toInt() and 0xFFFF
            deviceIdHex = "0x" + devCode.toString(16).uppercase().padStart(2, '0')
            val rawMd5 = String(buf, 16, 32, Charsets.US_ASCII).replace("\u0000", "").trim()
            if (MD5_REGEX.matches(rawMd5)) {
                md5Sum = rawMd5.lowercase()
            }
        }

        var gzipOffset = -1
        val scanLimit = minOf(readLen - 3, 1024)
        for (i in 4 until scanLimit) {
            if ((buf[i].toInt() and 0xFF) == 0x1F &&
                (buf[i + 1].toInt() and 0xFF) == 0x8B &&
                (buf[i + 2].toInt() and 0xFF) == 0x08
            ) {
                gzipOffset = i
                break
            }
        }

        return BinInspectResult(
            fileName = binFile.name,
            filePath = binFile.absolutePath,
            sizeBytes = size,
            magic = magic,
            magicDescription = magicDesc,
            isValidHeader = magicDesc != null,
            sourceRevision = sourceRev,
            targetRevision = targetRev,
            deviceIdHex = deviceIdHex,
            md5Sum = md5Sum,
            hasEmbeddedGzip = gzipOffset >= 0,
            gzipOffset = gzipOffset
        )
    }

    fun verifyUpdateBin(binFile: File, connectedModel: KindleModel? = null): BinVerifyResult {
        val info = inspectUpdateBinFull(binFile)
        val warnings = mutableListOf<String>()

        if (!info.isValidHeader) {
            val safeMagic = info.magic.replace(Regex("[^\\x20-\\x7E]"), "?")
            warnings.add(
                "Unrecognized Kindle update header magic \"$safeMagic\". Expected FB01/FB02/FC02/FC04/FD03/FD04/FL01."
            )
        }

        if (connectedModel != null) {
            val lowerName = info.fileName.lowercase()
            val myId = connectedModel.id.lowercase()
            val isUniversal = lowerName.contains("universal") || lowerName.contains("hotfix")
            if (!isUniversal) {
                for (tok in MODEL_TOKENS) {
                    val matchesMyModel = myId.contains(tok) ||
                        (myId.startsWith("ks") && tok == "scribe") ||
                        (myId == "cs" && tok == "colorsoft")
                    if (lowerName.contains(tok) && !matchesMyModel) {
                        warnings.add(
                            "Filename \"${info.fileName}\" mentions \"${tok.uppercase()}\", which may not match your detected ${connectedModel.id} (${connectedModel.name})."
                        )
                    }
                }
            }
        }

        return BinVerifyResult(
            fileName = info.fileName,
            sizeBytes = info.sizeBytes,
            magic = info.magic,
            magicDescription = info.magicDescription,
            isValidHeader = info.isValidHeader,
            warnings = warnings
        )
    }

    suspend fun unpackUpdateBin(binFile: File, outDir: File): Pair<String, List<String>> {
        val info = inspectUpdateBinFull(binFile)
        outDir.mkdirs()

        if (info.hasEmbeddedGzip && info.gzipOffset > 0) {
            RandomAccessFile(binFile, "r").use { raf ->
                raf.seek(info.gzipOffset.toLong())
                val fis = FileInputStream(raf.fd)
                TarArchiveInputStream(GzipCompressorInputStream(BufferedInputStream(fis))).use { tis ->
                    Downloader.extractTarStream(tis, outDir)
                }
            }
            val files = outDir.list()?.toList() ?: emptyList()
            return "embedded-gzip" to files
        }

        throw IllegalStateException(
            "Package payload is Amazon-obfuscated/encrypted. KindleTool on desktop PC is required to unpack official encrypted OTAs."
        )
    }

    fun evaluateFirmwareTransition(
        modelId: String,
        currentFirmware: String?,
        targetFirmware: String?
    ): FirmwareEvaluationResult {
        val model = ModelsCatalog.getModelById(modelId)
            ?: throw IllegalArgumentException("Model \"$modelId\" not found in official kindles.json.")

        val currentMatch = if (!currentFirmware.isNullOrBlank()) {
            JailbreakCatalog.findMatchingJailbreaks(model.id, currentFirmware, isRegistered = true, hasAds = false)
        } else null
        val targetMatch = if (!targetFirmware.isNullOrBlank()) {
            JailbreakCatalog.findMatchingJailbreaks(model.id, targetFirmware, isRegistered = true, hasAds = false)
        } else null

        val verdict = if (!currentFirmware.isNullOrBlank() && !targetFirmware.isNullOrBlank()) {
            val cmp = VersionUtils.compareFirmware(targetFirmware, currentFirmware)
            val isDowngrade = cmp != null && cmp < 0
            when {
                isDowngrade ->
                    "Caution: Amazon blocks standard firmware downgrades via Update Your Kindle unless using specialized recovery methods."
                targetMatch?.recommended != null ->
                    "Safe for jailbreak: $targetFirmware supports ${targetMatch.recommended.name}."
                else ->
                    "WARNING: Upgrading to $targetFirmware currently has NO listed jailbreak for ${model.id}!"
            }
        } else {
            "Select a target firmware version to compare jailbreak compatibility."
        }

        return FirmwareEvaluationResult(
            model = model,
            currentRecommended = currentMatch?.recommended?.name,
            targetRecommended = targetMatch?.recommended?.name,
            safetyVerdict = verdict
        )
    }
}
