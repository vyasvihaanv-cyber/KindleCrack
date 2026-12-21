package org.kindlemodding.kindlecrack.core.ops

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.graphics.RectF
import org.kindlemodding.kindlecrack.core.transport.KindleStorage
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream

object MediaAndBooks {
    val KINDLE_RESOLUTIONS: Map<String, Pair<Int, Int>> = mapOf(
        "KT2" to (600 to 800),
        "KT3" to (600 to 800),
        "KT4" to (600 to 800),
        "PW2" to (758 to 1024),
        "PW3" to (1072 to 1448),
        "KV" to (1072 to 1448),
        "KOA" to (1072 to 1448),
        "KOA1" to (1072 to 1448),
        "PW4" to (1072 to 1448),
        "KT5" to (1072 to 1448),
        "KT6" to (1072 to 1448),
        "KOA2" to (1264 to 1680),
        "KOA3" to (1264 to 1680),
        "PW5" to (1236 to 1648),
        "PW6" to (1264 to 1680),
        "CS" to (1264 to 1680),
        "KS" to (1860 to 2480),
        "KS2" to (1860 to 2480)
    )

    val SUPPORTED_BOOK_EXTENSIONS = setOf("epub", "pdf", "cbz", "cbr", "mobi", "azw3", "azw", "kfx", "txt")

    data class RepairResult(
        val removedCorruptThumbs: List<String>,
        val collectionEntriesScanned: Int,
        val prunedMissingBooks: Int
    )

    fun getScreenResolutionForModel(modelId: String?): Pair<Int, Int> {
        val key = modelId?.trim()?.uppercase().orEmpty()
        return KINDLE_RESOLUTIONS[key] ?: (1072 to 1448)
    }

    fun convertImageToGrayscalePngBytes(inputStream: InputStream, width: Int, height: Int): ByteArray {
        val original = BitmapFactory.decodeStream(inputStream)
            ?: throw IllegalArgumentException("Could not decode image file.")
        val output = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        canvas.drawColor(Color.WHITE)

        val scale = maxOf(width.toFloat() / original.width, height.toFloat() / original.height)
        val drawW = original.width * scale
        val drawH = original.height * scale
        val left = (width - drawW) / 2f
        val top = (height - drawH) / 2f

        val grayMatrix = ColorMatrix().apply { setSaturation(0f) }
        val paint = Paint(Paint.FILTER_BITMAP_FLAG).apply {
            colorFilter = ColorMatrixColorFilter(grayMatrix)
        }
        canvas.drawBitmap(original, null, RectF(left, top, left + drawW, top + drawH), paint)
        original.recycle()

        return ByteArrayOutputStream().use { baos ->
            output.compress(Bitmap.CompressFormat.PNG, 100, baos)
            output.recycle()
            baos.toByteArray()
        }
    }

    fun sanitizeScreensaverName(fileName: String): String {
        val base = fileName.substringBeforeLast('.').replace(Regex("[^a-zA-Z0-9_-]+"), "_").ifBlank { "screensaver" }
        return "$base.png"
    }

    suspend fun installScreensaverPng(
        storage: KindleStorage,
        fileName: String,
        pngBytes: ByteArray,
        installToKoreader: Boolean = true
    ): String {
        val safeName = sanitizeScreensaverName(fileName)
        storage.writeBytes("linkss/screensavers/$safeName", pngBytes)
        if (installToKoreader && storage.exists("koreader")) {
            storage.writeBytes("koreader/screensavers/$safeName", pngBytes)
        }
        return safeName
    }

    suspend fun installCustomFonts(
        storage: KindleStorage,
        fontFiles: List<Pair<String, File>>
    ): List<String> {
        val valid = fontFiles.filter { (name, file) ->
            (name.endsWith(".ttf", true) || name.endsWith(".otf", true)) && file.exists()
        }
        if (valid.isEmpty()) {
            throw IllegalArgumentException("Select at least one .ttf or .otf font file.")
        }
        storage.writeBytes("USE_ALT_FONTS", ByteArray(0))
        val hasKoreader = storage.exists("koreader")
        val installed = mutableListOf<String>()
        for ((name, file) in valid) {
            storage.writeFile(file, "fonts/$name")
            if (hasKoreader) {
                storage.writeFile(file, "koreader/fonts/$name")
            }
            installed.add(name)
        }
        return installed
    }

    suspend fun sideloadBooks(
        storage: KindleStorage,
        books: List<Pair<String, File>>,
        targetSubdir: String = "documents"
    ): List<String> {
        val valid = books.filter { (name, file) ->
            val ext = name.substringAfterLast('.', "").lowercase()
            ext in SUPPORTED_BOOK_EXTENSIONS && file.exists()
        }
        if (valid.isEmpty()) {
            throw IllegalArgumentException("No supported book files selected (.epub, .pdf, .cbz, .mobi, .azw3, .kfx).")
        }
        val copied = mutableListOf<String>()
        for ((name, file) in valid) {
            storage.writeFile(file, "$targetSubdir/$name")
            copied.add(name)
        }
        return copied
    }

    /**
     * Safely prune missing book entry blocks from KOReader's collection.lua.
     * Removes complete `{ ... ["file"] = "..." ... },` table blocks instead of single lines
     * so Lua syntax always remains valid.
     */
    fun pruneCollectionLua(
        rawLua: String,
        existsRelative: (String) -> Boolean
    ): Triple<String, Int, Int> {
        val fileFieldRegex = Regex("\\[\"file\"\\]\\s*=\\s*\"([^\"]+)\"")
        val out = StringBuilder(rawLua.length)
        var scanned = 0
        var pruned = 0
        var i = 0
        val n = rawLua.length

        // Walk each top-level entry table inside a collection block (depth 3 `{ ... }` inside `return { ["Name"] = { { ["file"] = ... }, }, }`)
        // Using brace depth tracking so we never corrupt single-line OR multi-line Lua tables.
        var depth = 0
        while (i < n) {
            val ch = rawLua[i]
            if (ch == '"') {
                // Copy string literal verbatim (handling escapes)
                val start = i
                i++
                while (i < n) {
                    if (rawLua[i] == '\\' && i + 1 < n) {
                        i += 2
                    } else if (rawLua[i] == '"') {
                        i++
                        break
                    } else {
                        i++
                    }
                }
                out.append(rawLua, start, i)
                continue
            }

            if (ch == '{') {
                if (depth >= 2) {
                    // Capture candidate entry block `{ ... }`
                    val blockStart = i
                    var innerDepth = 0
                    var j = i
                    while (j < n) {
                        val c = rawLua[j]
                        if (c == '"') {
                            j++
                            while (j < n) {
                                if (rawLua[j] == '\\' && j + 1 < n) j += 2
                                else if (rawLua[j] == '"') { j++; break }
                                else j++
                            }
                            continue
                        }
                        if (c == '{') innerDepth++
                        else if (c == '}') {
                            innerDepth--
                            if (innerDepth == 0) {
                                j++
                                break
                            }
                        }
                        j++
                    }
                    val block = rawLua.substring(blockStart, j)
                    val match = fileFieldRegex.find(block)
                    if (match != null) {
                        scanned += 1
                        val rel = match.groupValues[1].replace(Regex("^/mnt/us/?", RegexOption.IGNORE_CASE), "")
                        if (rel.isNotEmpty() && !existsRelative(rel)) {
                            pruned += 1
                            // Skip trailing comma and whitespace/newline right after the removed block
                            while (j < n && (rawLua[j] == ',' || rawLua[j] == ' ' || rawLua[j] == '\t')) j++
                            if (j < n && rawLua[j] == '\r') j++
                            if (j < n && rawLua[j] == '\n') j++
                            i = j
                            continue
                        }
                    }
                    out.append(block)
                    i = j
                    continue
                }
                depth++
                out.append(ch)
                i++
            } else if (ch == '}') {
                depth = (depth - 1).coerceAtLeast(0)
                out.append(ch)
                i++
            } else {
                out.append(ch)
                i++
            }
        }

        return Triple(out.toString(), scanned, pruned)
    }

    suspend fun repairBookCoversAndCollections(storage: KindleStorage): RepairResult {
        val removedThumbs = mutableListOf<String>()
        if (storage.exists("system/thumbnails") && storage.isDirectory("system/thumbnails")) {
            val thumbs = storage.listDir("system/thumbnails")
            for (entry in thumbs) {
                if (entry.isDirectory) continue
                if (entry.size == 0L || (entry.size < 32L && entry.name.endsWith(".jpg", true))) {
                    if (storage.delete("system/thumbnails/${entry.name}")) {
                        removedThumbs.add(entry.name)
                    }
                }
            }
        }

        var scanned = 0
        var pruned = 0
        val colPath = "koreader/settings/collection.lua"
        val rawBytes = storage.readBytes(colPath)
        if (rawBytes != null) {
            val raw = rawBytes.toString(Charsets.UTF_8)
            val cache = mutableMapOf<String, Boolean>()
            // Pre-check referenced paths asynchronously
            val fileFieldRegex = Regex("\\[\"file\"\\]\\s*=\\s*\"([^\"]+)\"")
            for (m in fileFieldRegex.findAll(raw)) {
                val rel = m.groupValues[1].replace(Regex("^/mnt/us/?", RegexOption.IGNORE_CASE), "")
                if (rel.isNotEmpty() && rel !in cache) {
                    cache[rel] = storage.exists(rel)
                }
            }
            val (updated, s, p) = pruneCollectionLua(raw) { rel -> cache[rel] ?: true }
            scanned = s
            pruned = p
            if (pruned > 0) {
                storage.writeBytes(colPath, updated.toByteArray(Charsets.UTF_8))
            }
        }

        return RepairResult(
            removedCorruptThumbs = removedThumbs,
            collectionEntriesScanned = scanned,
            prunedMissingBooks = pruned
        )
    }
}
