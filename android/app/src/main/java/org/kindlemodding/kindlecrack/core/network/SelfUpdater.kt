package org.kindlemodding.kindlecrack.core.network

import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.kindlemodding.kindlecrack.core.catalog.VersionUtils
import org.kindlemodding.kindlecrack.core.download.Downloader
import org.kindlemodding.kindlecrack.core.model.AppUpdateInfo

object SelfUpdater {
    const val REPO_OWNER = "vyasvihaanv-cyber"
    const val REPO_NAME = "KindleCrack"

    suspend fun checkForAppUpdate(currentVersion: String): AppUpdateInfo {
        val release = Downloader.fetchLatestGithubRelease(REPO_OWNER, REPO_NAME)
        val latestVersion = (release["tag_name"]?.jsonPrimitive?.content ?: "")
            .removePrefix("v")
            .removePrefix("V")
        val cmp = VersionUtils.compareFirmware(currentVersion, latestVersion)
        val updateAvailable = cmp != null && cmp < 0
        val assets = release["assets"]?.jsonArray?.map { it.jsonObject } ?: emptyList()

        val apkUrl = assets.firstOrNull {
            it["name"]?.jsonPrimitive?.content?.endsWith(".apk", ignoreCase = true) == true
        }?.get("browser_download_url")?.jsonPrimitive?.content

        val portableUrl = assets.firstOrNull {
            val n = it["name"]?.jsonPrimitive?.content ?: ""
            n.contains("portable", ignoreCase = true) && n.endsWith(".exe", ignoreCase = true)
        }?.get("browser_download_url")?.jsonPrimitive?.content

        return AppUpdateInfo(
            updateAvailable = updateAvailable,
            currentVersion = currentVersion,
            latestVersion = latestVersion,
            releaseUrl = release["html_url"]?.jsonPrimitive?.content ?: "https://github.com/$REPO_OWNER/$REPO_NAME/releases",
            releaseNotes = release["body"]?.jsonPrimitive?.content ?: "",
            apkDownloadUrl = apkUrl,
            portableDownloadUrl = portableUrl
        )
    }
}
