package org.kindlemodding.kindlecrack.core.catalog

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import okhttp3.OkHttpClient
import okhttp3.Request
import org.kindlemodding.kindlecrack.core.model.JailbreakMethod
import org.kindlemodding.kindlecrack.core.model.RawJailbreakEntry
import org.kindlemodding.kindlecrack.core.model.RawKindleEntry
import org.kindlemodding.kindlecrack.core.model.StepMedia
import org.kindlemodding.kindlecrack.core.model.SyncCatalogMeta
import org.kindlemodding.kindlecrack.core.model.SyncedCatalogResult
import org.kindlemodding.kindlecrack.core.model.SyncedGuide
import java.io.File
import java.net.URI
import java.time.Instant
import java.util.concurrent.TimeUnit

object OfficialSync {
    const val USER_AGENT = "KindleCrack-Android/2.1.0 (https://kindlemodding.org companion)"
    const val RAW_BASE = "https://raw.githubusercontent.com/KindleModding/kindlemodding.github.io/main"
    const val SITE_BASE = "https://kindlemodding.org"

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .followRedirects(true)
        .build()

    private fun fetchText(url: String): String {
        val req = Request.Builder()
            .url(url)
            .header("User-Agent", USER_AGENT)
            .build()
        client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) {
                throw IllegalStateException("HTTP ${resp.code} from $url")
            }
            return resp.body?.string() ?: throw IllegalStateException("Empty response from $url")
        }
    }

    private fun fetchTextWithFallback(urls: List<String>): Pair<String, String> {
        var lastErr: Throwable? = null
        for (url in urls) {
            try {
                return fetchText(url) to url
            } catch (err: Throwable) {
                lastErr = err
            }
        }
        throw lastErr ?: IllegalStateException("All endpoints failed")
    }

    fun htmlToCleanText(html: String): String {
        return html
            .replace(Regex("<script[\\s\\S]*?</script>", RegexOption.IGNORE_CASE), " ")
            .replace(Regex("<style[\\s\\S]*?</style>", RegexOption.IGNORE_CASE), " ")
            .replace(Regex("<br\\s*/?>", RegexOption.IGNORE_CASE), " ")
            .replace(Regex("</(p|div|li|h\\d)>", RegexOption.IGNORE_CASE), " ")
            .replace(Regex("<[^>]+>"), "")
            .replace("&rarr;", "->")
            .replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\"")
            .replace("&#39;", "'")
            .replace(Regex("\\s+"), " ")
            .trim()
    }

    fun parseOfficialGuideContent(content: String, guideUrl: String): SyncedGuide {
        val steps = mutableListOf<String>()
        val stepMedia = mutableListOf<StepMedia>()
        val normalizedGuide = if (guideUrl.endsWith('/')) guideUrl else "$guideUrl/"
        val relPath = guideUrl.replace(Regex("^https?://[^/]+/", RegexOption.IGNORE_CASE), "").trimEnd('/')

        val pairRegex = Regex(
            "<div\\s+class=[\"']step[\"'][^>]*>\\s*<h2[^>]*>([\\s\\S]*?)</h2>\\s*<div\\s+class=[\"']stepContent[\"'][^>]*>([\\s\\S]*?)</div>\\s*</div>",
            RegexOption.IGNORE_CASE
        )
        val imgRegex = Regex("<img[^>]+src=[\"']([^\"']+)[\"']", RegexOption.IGNORE_CASE)

        for (match in pairRegex.findAll(content)) {
            val heading = htmlToCleanText(match.groupValues[1])
            val rawBody = match.groupValues[2]
            val body = htmlToCleanText(rawBody)
            val stepText = when {
                heading.isNotEmpty() && body.isNotEmpty() -> "$heading: $body"
                heading.isNotEmpty() -> heading
                else -> body
            }
            if (stepText.isNotEmpty()) {
                steps.add(stepText)
                val images = mutableListOf<String>()
                for (im in imgRegex.findAll(rawBody)) {
                    val src = im.groupValues[1].trim()
                    val rawUrl = if (src.startsWith("http", ignoreCase = true)) {
                        src
                    } else {
                        "$RAW_BASE/content/$relPath/${src.removePrefix("./")}"
                    }
                    if (rawUrl !in images) images.add(rawUrl)
                }
                stepMedia.add(StepMedia(heading = heading, text = body, images = images))
            }
        }

        val downloadUrls = mutableListOf<String>()
        val hrefRegex = Regex("href=[\"']([^\"']+)[\"']", RegexOption.IGNORE_CASE)
        val dlExtRegex = Regex("\\.(zip|tar\\.gz|tgz|tar\\.xz|exe|bin)(\\?.*)?$", RegexOption.IGNORE_CASE)
        val ghReleaseRegex = Regex("github\\.com/[^/]+/[^/]+/releases", RegexOption.IGNORE_CASE)
        val baseUri = runCatching { URI(normalizedGuide) }.getOrNull()

        for (hm in hrefRegex.findAll(content)) {
            val href = hm.groupValues[1].trim()
            if (dlExtRegex.containsMatchIn(href) || ghReleaseRegex.containsMatchIn(href)) {
                val resolved = if (href.startsWith("http", ignoreCase = true)) {
                    href
                } else {
                    baseUri?.resolve(href)?.toString() ?: continue
                }
                if (resolved !in downloadUrls) {
                    downloadUrls.add(resolved)
                }
            }
        }

        return SyncedGuide(
            sourceUrl = guideUrl,
            guideUrl = guideUrl,
            steps = steps,
            stepMedia = stepMedia,
            downloadUrls = downloadUrls
        )
    }

    suspend fun syncOfficialCatalog(syncDir: File?): SyncedCatalogResult = withContext(Dispatchers.IO) {
        val (jbText, jbUrl) = fetchTextWithFallback(
            listOf(
                "$RAW_BASE/static/jailbreaks.json",
                "$SITE_BASE/jailbreaks.json"
            )
        )
        val (kindlesText, kindlesUrl) = fetchTextWithFallback(
            listOf(
                "$RAW_BASE/static/kindles.json",
                "$SITE_BASE/kindles.json"
            )
        )

        val jbClean = jbText.removePrefix("\uFEFF")
        val kindlesClean = kindlesText.removePrefix("\uFEFF")
        val jailbreaks = ModelsCatalog.catalogJson.decodeFromString<List<RawJailbreakEntry>>(jbClean)
        val kindles = ModelsCatalog.catalogJson.decodeFromString<List<RawKindleEntry>>(kindlesClean)
        val syncedAt = Instant.now().toString()

        if (syncDir != null) {
            syncDir.mkdirs()
            File(syncDir, "jailbreaks.json").writeText(jbClean)
            File(syncDir, "kindles.json").writeText(kindlesClean)
            val meta = SyncCatalogMeta(syncedAt, jbUrl, kindlesUrl)
            File(syncDir, "meta.json").writeText(ModelsCatalog.catalogJson.encodeToString(meta))
        }

        SyncedCatalogResult(
            syncedAt = syncedAt,
            jailbreaksUrl = jbUrl,
            kindlesUrl = kindlesUrl,
            jailbreaks = jailbreaks,
            kindles = kindles
        )
    }

    fun loadCachedOfficialCatalog(syncDir: File): SyncedCatalogResult? {
        return runCatching {
            val jbFile = File(syncDir, "jailbreaks.json")
            val kindlesFile = File(syncDir, "kindles.json")
            val metaFile = File(syncDir, "meta.json")
            if (!jbFile.exists() || !kindlesFile.exists()) return null

            val jailbreaks = ModelsCatalog.catalogJson.decodeFromString<List<RawJailbreakEntry>>(jbFile.readText().removePrefix("\uFEFF"))
            val kindles = ModelsCatalog.catalogJson.decodeFromString<List<RawKindleEntry>>(kindlesFile.readText().removePrefix("\uFEFF"))
            val meta = if (metaFile.exists()) {
                ModelsCatalog.catalogJson.decodeFromString<SyncCatalogMeta>(metaFile.readText().removePrefix("\uFEFF"))
            } else {
                SyncCatalogMeta("", "", "")
            }
            SyncedCatalogResult(
                syncedAt = meta.syncedAt,
                jailbreaksUrl = meta.jailbreaksUrl,
                kindlesUrl = meta.kindlesUrl,
                jailbreaks = jailbreaks,
                kindles = kindles
            )
        }.getOrNull()
    }

    suspend fun fetchOfficialMethodGuide(method: JailbreakMethod): SyncedGuide? = withContext(Dispatchers.IO) {
        val rawUrl = method.rawUrl
        if (rawUrl.isBlank() || rawUrl.startsWith("http://", ignoreCase = true) || rawUrl.startsWith("https://", ignoreCase = true)) {
            return@withContext null
        }
        val relPath = rawUrl.trim('/')
        if (relPath.isEmpty()) return@withContext null

        val guideUrl = method.guideUrl.ifBlank { "$SITE_BASE/$relPath/" }
        val candidates = listOf(
            "$RAW_BASE/content/$relPath/__index.md",
            "$RAW_BASE/content/$relPath/index.md",
            "$RAW_BASE/content/$relPath.md",
            "$SITE_BASE/$relPath/"
        )
        val (text, sourceUrl) = fetchTextWithFallback(candidates)
        parseOfficialGuideContent(text, guideUrl).copy(sourceUrl = sourceUrl)
    }
}
