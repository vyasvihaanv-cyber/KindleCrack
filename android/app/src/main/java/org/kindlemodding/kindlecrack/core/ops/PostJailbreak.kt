package org.kindlemodding.kindlecrack.core.ops

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Request
import org.kindlemodding.kindlecrack.core.catalog.OfficialSync
import org.kindlemodding.kindlecrack.core.catalog.VersionUtils
import org.kindlemodding.kindlecrack.core.download.Downloader
import org.kindlemodding.kindlecrack.core.model.CopyStats
import org.kindlemodding.kindlecrack.core.model.JailbreakMethod
import org.kindlemodding.kindlecrack.core.model.PayloadSource
import org.kindlemodding.kindlecrack.core.transport.KindleStorage
import org.kindlemodding.kindlecrack.core.vault.DeviceVault
import java.io.File
import java.net.URI

object PostJailbreak {
    data class PayloadResult(
        val tag: String,
        val assetName: String,
        val stats: CopyStats
    )

    data class HotfixResult(val tag: String, val fileName: String)
    data class KualMrpiResult(val installedType: String, val fileName: String?)
    data class OtaBlockerResult(val method: String, val message: String)
    data class KoreaderResult(val tag: String, val variant: String, val stats: CopyStats)

    suspend fun scrapeKindleModdingLinks(pageUrl: String, linkPattern: Regex): List<String> =
        withContext(Dispatchers.IO) {
            runCatching {
                val req = Request.Builder()
                    .url(pageUrl)
                    .header("User-Agent", OfficialSync.USER_AGENT)
                    .build()
                Downloader.httpClient.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) return@use emptyList()
                    val html = resp.body?.string() ?: return@use emptyList()
                    val matches = mutableListOf<String>()
                    val base = URI(pageUrl)
                    val hrefRegex = Regex("href=[\"']([^\"']+)[\"']", RegexOption.IGNORE_CASE)
                    for (m in hrefRegex.findAll(html)) {
                        val href = m.groupValues[1]
                        if (linkPattern.containsMatchIn(href)) {
                            val resolved = if (href.startsWith("http", ignoreCase = true)) {
                                href
                            } else {
                                base.resolve(href).toString()
                            }
                            if (resolved !in matches) matches.add(resolved)
                        }
                    }
                    matches
                }
            }.getOrDefault(emptyList())
        }

    suspend fun installUsbJailbreakPayload(
        method: JailbreakMethod,
        storage: KindleStorage,
        workDir: File,
        onLog: (String) -> Unit = {}
    ): PayloadResult {
        if (method.desktopOnlyHelper) {
            throw IllegalStateException(
                "${method.name} requires a PC helper executable. Run KindleCrack Desktop on Windows/macOS/Linux for this step."
            )
        }
        val src = method.payloadSource
            ?: throw IllegalStateException("${method.name} does not have an automated download source.")

        val downloadUrl: String
        val archiveName: String
        val tag: String
        val targetSubdir: String

        when (src) {
            is PayloadSource.GithubRelease -> {
                onLog("Checking latest release for ${src.owner}/${src.repo}...")
                val asset = Downloader.resolveGithubReleaseAsset(src.owner, src.repo, src.assetPattern)
                downloadUrl = asset.downloadUrl
                archiveName = "${method.id}_${asset.tag}_${asset.name}"
                tag = asset.tag
                targetSubdir = src.targetSubdir
            }
            is PayloadSource.DirectArchive -> {
                downloadUrl = src.url
                archiveName = "${method.id}_${src.archiveName}"
                tag = "latest"
                targetSubdir = src.targetSubdir
            }
        }

        val cacheFile = File(workDir, "cache/$archiveName")
        onLog("Downloading $archiveName...")
        Downloader.downloadFile(downloadUrl, cacheFile)

        val stageDir = File(workDir, "staging/${method.id}_extract")
        onLog("Extracting payload locally (safe staging)...")
        Downloader.extractArchive(cacheFile, stageDir)
        val payloadDir = Downloader.unwrapSingleRootFolder(stageDir)

        onLog("Copying ${method.name} files (including hidden dotfiles) to Kindle...")
        val stats = storage.copyDirectoryToKindle(payloadDir, targetSubdir)
        onLog("Copied ${method.name} payload (${stats.filesCopied} file(s)).")
        return PayloadResult(tag = tag, assetName = archiveName, stats = stats)
    }

    suspend fun installUniversalHotfix(
        storage: KindleStorage,
        workDir: File,
        backupDir: File?,
        serial: String?,
        onLog: (String) -> Unit = {}
    ): HotfixResult {
        if (backupDir != null) {
            runCatching {
                DeviceVault.autoSnapshotBeforeRiskyWrite(storage, backupDir, serial, "pre_hotfix")
            }
        }
        onLog("Resolving latest KindleModding/Hotfix release...")
        val asset = Downloader.resolveGithubReleaseAsset(
            "KindleModding",
            "Hotfix",
            Regex("Update_hotfix.*\\.bin$", RegexOption.IGNORE_CASE)
        )
        val cacheFile = File(workDir, "cache/hotfix_${asset.tag}_${asset.name}")
        onLog("Downloading ${asset.name} (${asset.tag})...")
        Downloader.downloadFile(asset.downloadUrl, cacheFile)

        storage.writeFile(cacheFile, asset.name)
        onLog("Copied ${asset.name} to Kindle root. Next: Settings -> Update Your Kindle, then run the Hotfix booklet.")
        return HotfixResult(tag = asset.tag, fileName = asset.name)
    }

    suspend fun installKualAndMrpi(
        storage: KindleStorage,
        firmware: String?,
        workDir: File,
        onLog: (String) -> Unit = {}
    ): KualMrpiResult {
        val fw = firmware?.ifBlank { null } ?: "5.16.0"
        val useCoplate = (VersionUtils.compareFirmware(fw, "5.9.0") ?: 0) >= 0
        val isKhf = (VersionUtils.compareFirmware(fw, "5.16.3") ?: -1) >= 0

        onLog("Resolving official MRPI & KUAL packages from kindlemodding.org...")
        val pages = listOf(
            "https://kindlemodding.org/jailbreaking/Legacy/post-jailbreak/installing-kual-mrpi/",
            "https://kindlemodding.org/jailbreaking/post-jailbreak/kual-mrpi/"
        )
        var mrpiLinks = emptyList<String>()
        var kualLinks = emptyList<String>()
        for (page in pages) {
            if (mrpiLinks.isEmpty()) {
                mrpiLinks = scrapeKindleModdingLinks(
                    page,
                    Regex("(kual-mrinstaller|mrpi).*\\.(tar\\.xz|zip|tar\\.gz)$", RegexOption.IGNORE_CASE)
                )
            }
            if (kualLinks.isEmpty()) {
                kualLinks = scrapeKindleModdingLinks(
                    page,
                    Regex("KUAL.*\\.(tar\\.xz|zip|tar\\.gz)$", RegexOption.IGNORE_CASE)
                )
            }
            if (mrpiLinks.isNotEmpty() && kualLinks.isNotEmpty()) break
        }

        val mrpiUrl = mrpiLinks.firstOrNull { if (isKhf) it.contains("khf", true) else !it.contains("khf", true) }
            ?: mrpiLinks.firstOrNull()
            ?: if (isKhf) {
                "https://kindlemodding.org/jailbreaking/Legacy/post-jailbreak/installing-kual-mrpi/kual-mrinstaller-khf.zip"
            } else {
                "https://kindlemodding.org/jailbreaking/Legacy/post-jailbreak/installing-kual-mrpi/kual-mrinstaller-1.7.N-r19303.zip"
            }

        val kualUrl = kualLinks.firstOrNull {
            if (useCoplate) it.contains("coplate", true) || it.contains("khf", true) else !it.contains("coplate", true)
        } ?: kualLinks.firstOrNull()
            ?: "https://fw.notmarek.com/khf/KUAL-v2.7.37-g1e91d75-20250419.tar.xz"

        val mrpiName = mrpiUrl.substringAfterLast('/').substringBefore('?').ifBlank { "mrpi.zip" }
        val mrpiArchive = File(workDir, "cache/$mrpiName")
        onLog("Downloading MRPI from $mrpiUrl...")
        Downloader.downloadFile(mrpiUrl, mrpiArchive)

        val mrpiStage = File(workDir, "staging/mrpi")
        Downloader.extractArchive(mrpiArchive, mrpiStage)
        storage.copyDirectoryToKindle(Downloader.unwrapSingleRootFolder(mrpiStage), "")
        onLog("Copied MRPI (extensions + mrpackages) to Kindle.")

        val kualName = kualUrl.substringAfterLast('/').substringBefore('?').ifBlank { "kual.tar.xz" }
        val kualArchive = File(workDir, "cache/$kualName")
        onLog("Downloading KUAL from $kualUrl...")
        Downloader.downloadFile(kualUrl, kualArchive)

        val kualStage = File(workDir, "staging/kual")
        Downloader.extractArchive(kualArchive, kualStage)
        val kualRoot = Downloader.unwrapSingleRootFolder(kualStage)

        val bookletRegex = Regex("Update_KUALBooklet.*install\\.bin$", RegexOption.IGNORE_CASE)
        val candidates = kualRoot.walkTopDown().filter { it.isFile && bookletRegex.matches(it.name) }.toList()
        val chosen = candidates.firstOrNull {
            if (useCoplate) it.name.contains("coplate", true) else !it.name.contains("coplate", true)
        } ?: candidates.firstOrNull()

        return if (chosen != null) {
            storage.writeFile(chosen, "mrpackages/${chosen.name}")
            onLog("Placed ${chosen.name} into mrpackages/. Unplug and type \";log mrpi\" in Kindle search!")
            KualMrpiResult("mrpi-booklet", chosen.name)
        } else {
            storage.copyDirectoryToKindle(kualRoot, "documents")
            onLog("Copied KUAL package into documents/.")
            KualMrpiResult("documents-kual", null)
        }
    }

    suspend fun installOtaBlocker(
        storage: KindleStorage,
        firmware: String?,
        workDir: File,
        onLog: (String) -> Unit = {}
    ): OtaBlockerResult {
        val fw = firmware?.ifBlank { null } ?: "5.16.0"
        if ((VersionUtils.compareFirmware(fw, "5.11.0") ?: 0) < 0) {
            val (_, msg) = StorageOps.createLegacyOtaBlocker(storage)
            onLog(msg)
            return OtaBlockerResult("legacy-dummy", msg)
        }

        onLog("Fetching official renameotabin package from kindlemodding.org...")
        val pages = listOf(
            "https://kindlemodding.org/jailbreaking/Legacy/post-jailbreak/disable-ota/",
            "https://kindlemodding.org/jailbreaking/post-jailbreak/disable-ota.html"
        )
        var links = emptyList<String>()
        for (page in pages) {
            links = scrapeKindleModdingLinks(
                page,
                Regex("renameotabin.*\\.(zip|tar\\.gz|tar\\.xz)$", RegexOption.IGNORE_CASE)
            )
            if (links.isNotEmpty()) break
        }
        val downloadUrl = links.firstOrNull()
            ?: "https://kindlemodding.org/jailbreaking/Legacy/post-jailbreak/renameotabin.zip"

        val cacheFile = File(workDir, "cache/renameotabin.zip")
        onLog("Downloading renameotabin from $downloadUrl...")
        Downloader.downloadFile(downloadUrl, cacheFile)

        val stageDir = File(workDir, "staging/renameotabin")
        Downloader.extractArchive(cacheFile, stageDir)
        val entries = stageDir.listFiles() ?: emptyArray()
        val hasNamedFolder = entries.size == 1 && entries[0].isDirectory && entries[0].name.contains("renameotabin", true)

        if (hasNamedFolder) {
            storage.copyDirectoryToKindle(stageDir, "extensions")
        } else {
            storage.copyDirectoryToKindle(stageDir, "extensions/renameotabin")
        }
        val msg = "Installed renameotabin into extensions/. In KUAL: Rename OTA Binaries -> Rename."
        onLog(msg)
        return OtaBlockerResult("renameotabin", msg)
    }

    suspend fun installKoreaderUsb(
        storage: KindleStorage,
        firmware: String?,
        workDir: File,
        onLog: (String) -> Unit = {}
    ): KoreaderResult {
        val fw = firmware?.ifBlank { null } ?: "5.16.3"
        val useHardFloat = (VersionUtils.compareFirmware(fw, "5.16.3") ?: 0) >= 0
        val variant = if (useHardFloat) "kindlehf" else "kindlepw2"
        val pattern = if (useHardFloat) {
            Regex("^koreader-kindlehf-v.*\\.zip$", RegexOption.IGNORE_CASE)
        } else {
            Regex("^koreader-kindlepw2-v.*\\.zip$", RegexOption.IGNORE_CASE)
        }

        onLog("Resolving latest KOReader release ($variant)...")
        val asset = Downloader.resolveGithubReleaseAsset("koreader", "koreader", pattern)
        val cacheFile = File(workDir, "cache/${asset.name}")
        onLog("Downloading ${asset.name} (${asset.tag})...")
        Downloader.downloadFile(asset.downloadUrl, cacheFile)

        val stageDir = File(workDir, "staging/koreader")
        onLog("Extracting KOReader archive...")
        Downloader.extractArchive(cacheFile, stageDir)

        onLog("Copying KOReader files to Kindle...")
        val stats = storage.copyDirectoryToKindle(Downloader.unwrapSingleRootFolder(stageDir), "")
        onLog("KOReader ${asset.tag} ($variant) installed!")
        return KoreaderResult(tag = asset.tag, variant = variant, stats = stats)
    }
}
