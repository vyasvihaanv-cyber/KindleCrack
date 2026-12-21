package org.kindlemodding.kindlecrack.core.download

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.archivers.zip.ZipArchiveInputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorInputStream
import org.apache.commons.compress.compressors.xz.XZCompressorInputStream
import org.kindlemodding.kindlecrack.core.catalog.ModelsCatalog
import org.kindlemodding.kindlecrack.core.catalog.OfficialSync
import org.kindlemodding.kindlecrack.core.model.ReleaseAssetInfo
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.util.concurrent.TimeUnit
import kotlin.coroutines.coroutineContext

object Downloader {
    private val KINDLE_TOP_FOLDERS = setOf(
        ".assets",
        ".active_content_sandbox",
        "extensions",
        "mrpackages",
        "documents",
        "koreader",
        "winterbreak2"
    )

    val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .followRedirects(true)
        .build()

    suspend fun fetchLatestGithubRelease(owner: String, repo: String): JsonObject =
        withContext(Dispatchers.IO) {
            val url = "https://api.github.com/repos/$owner/$repo/releases/latest"
            val req = Request.Builder()
                .url(url)
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", OfficialSync.USER_AGENT)
                .build()
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    throw IllegalStateException("GitHub API error (${resp.code}) fetching $owner/$repo: ${resp.message}")
                }
                val body = resp.body?.string() ?: throw IllegalStateException("Empty GitHub release response")
                ModelsCatalog.catalogJson.parseToJsonElement(body).jsonObject
            }
        }

    suspend fun resolveGithubReleaseAsset(
        owner: String,
        repo: String,
        assetPattern: Regex
    ): ReleaseAssetInfo {
        val release = fetchLatestGithubRelease(owner, repo)
        val tag = release["tag_name"]?.jsonPrimitive?.content ?: "latest"
        val htmlUrl = release["html_url"]?.jsonPrimitive?.content ?: ""
        val assets: JsonArray = release["assets"]?.jsonArray ?: JsonArray(emptyList())

        val matched = assets.map { it.jsonObject }.firstOrNull { obj ->
            val name = obj["name"]?.jsonPrimitive?.content ?: ""
            assetPattern.containsMatchIn(name)
        } ?: run {
            val names = assets.mapNotNull { it.jsonObject["name"]?.jsonPrimitive?.content }.joinToString(", ")
                .ifBlank { "none" }
            throw IllegalStateException(
                "No asset matching ${assetPattern.pattern} in $owner/$repo release $tag. Available: $names"
            )
        }

        return ReleaseAssetInfo(
            tag = tag,
            name = matched["name"]?.jsonPrimitive?.content ?: "",
            size = matched["size"]?.jsonPrimitive?.longOrNull ?: 0L,
            downloadUrl = matched["browser_download_url"]?.jsonPrimitive?.content ?: "",
            htmlUrl = htmlUrl
        )
    }

    suspend fun downloadFile(
        url: String,
        destFile: File,
        force: Boolean = false,
        onProgress: ((downloadedBytes: Long, totalBytes: Long, percent: Int?) -> Unit)? = null
    ): File = withContext(Dispatchers.IO) {
        destFile.parentFile?.mkdirs()
        if (!force && destFile.exists() && destFile.length() > 0L) {
            return@withContext destFile
        }

        val tempFile = File(destFile.parentFile, "${destFile.name}.downloading")
        val req = Request.Builder()
            .url(url)
            .header("User-Agent", OfficialSync.USER_AGENT)
            .build()

        try {
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    throw IllegalStateException("Download failed (${resp.code}) for $url: ${resp.message}")
                }
                val body = resp.body ?: throw IllegalStateException("Empty download body for $url")
                val totalBytes = body.contentLength().coerceAtLeast(0L)
                var downloadedBytes = 0L
                val buffer = ByteArray(64 * 1024)

                body.byteStream().use { input ->
                    tempFile.outputStream().use { output ->
                        while (true) {
                            coroutineContext.ensureActive()
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            downloadedBytes += read
                            val pct = if (totalBytes > 0L) {
                                ((downloadedBytes * 100L) / totalBytes).toInt().coerceIn(0, 100)
                            } else {
                                null
                            }
                            onProgress?.invoke(downloadedBytes, totalBytes, pct)
                        }
                        output.flush()
                    }
                }
            }
            if (destFile.exists()) destFile.delete()
            if (!tempFile.renameTo(destFile)) {
                tempFile.copyTo(destFile, overwrite = true)
                tempFile.delete()
            }
            destFile
        } catch (err: Throwable) {
            if (tempFile.exists()) tempFile.delete()
            throw err
        }
    }

    /**
     * Resolve an archive entry path while strictly defending against Zip-Slip path traversal.
     */
    fun safeExtractFile(extractDir: File, entryName: String): File {
        val baseCanonical = extractDir.canonicalFile
        val cleanEntry = entryName.replace('\\', '/')
        val outFile = File(baseCanonical, cleanEntry).canonicalFile
        if (outFile != baseCanonical && !outFile.path.startsWith(baseCanonical.path + File.separator)) {
            throw SecurityException("Blocked unsafe archive entry (path traversal): $entryName")
        }
        return outFile
    }

    suspend fun extractArchive(archiveFile: File, extractDir: File): File = withContext(Dispatchers.IO) {
        if (extractDir.exists()) extractDir.deleteRecursively()
        extractDir.mkdirs()

        val lower = archiveFile.name.lowercase()
        when {
            lower.endsWith(".zip") -> {
                ZipArchiveInputStream(BufferedInputStream(FileInputStream(archiveFile))).use { zis ->
                    var entry = zis.nextEntry
                    while (entry != null) {
                        coroutineContext.ensureActive()
                        val target = safeExtractFile(extractDir, entry.name)
                        if (entry.isDirectory) {
                            target.mkdirs()
                        } else {
                            target.parentFile?.mkdirs()
                            target.outputStream().use { out -> zis.copyTo(out) }
                        }
                        entry = zis.nextEntry
                    }
                }
                extractDir
            }

            lower.endsWith(".tar.gz") || lower.endsWith(".tgz") -> {
                TarArchiveInputStream(GzipCompressorInputStream(BufferedInputStream(FileInputStream(archiveFile)))).use { tis ->
                    extractTarStream(tis, extractDir)
                }
                extractDir
            }

            lower.endsWith(".tar.xz") || lower.endsWith(".txz") -> {
                TarArchiveInputStream(XZCompressorInputStream(BufferedInputStream(FileInputStream(archiveFile)))).use { tis ->
                    extractTarStream(tis, extractDir)
                }
                extractDir
            }

            lower.endsWith(".tar") -> {
                TarArchiveInputStream(BufferedInputStream(FileInputStream(archiveFile))).use { tis ->
                    extractTarStream(tis, extractDir)
                }
                extractDir
            }

            else -> throw IllegalArgumentException("Unsupported archive format: ${archiveFile.name}")
        }
    }

    suspend fun extractTarStream(tis: TarArchiveInputStream, extractDir: File) {
        var entry = tis.nextEntry
        while (entry != null) {
            coroutineContext.ensureActive()
            val target = safeExtractFile(extractDir, entry.name)
            if (entry.isDirectory) {
                target.mkdirs()
            } else if (entry.isFile) {
                target.parentFile?.mkdirs()
                target.outputStream().use { out -> tis.copyTo(out) }
            }
            entry = tis.nextEntry
        }
    }

    fun unwrapSingleRootFolder(extractDir: File): File {
        val entries = extractDir.listFiles() ?: return extractDir
        if (entries.size == 1 && entries[0].isDirectory && entries[0].name !in KINDLE_TOP_FOLDERS) {
            return entries[0]
        }
        return extractDir
    }
}
