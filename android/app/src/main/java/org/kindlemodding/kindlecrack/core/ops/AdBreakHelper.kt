package org.kindlemodding.kindlecrack.core.ops

import org.kindlemodding.kindlecrack.core.download.Downloader
import org.kindlemodding.kindlecrack.core.transport.KindleStorage
import org.kindlemodding.kindlecrack.core.vault.DeviceVault
import java.io.File

object AdBreakHelper {
    data class AdBreakResult(
        val tag: String,
        val backupPath: String?,
        val replacedCount: Int
    )

    fun findFilesRecursive(dir: File, targetFileName: String): List<File> {
        val matches = mutableListOf<File>()
        val children = dir.listFiles() ?: return matches
        for (child in children) {
            if (child.isDirectory) {
                matches.addAll(findFilesRecursive(child, targetFileName))
            } else if (child.isFile && child.name.equals(targetFileName, ignoreCase = true)) {
                matches.add(child)
            }
        }
        return matches
    }

    fun replaceAdDetailsHtml(assetsDir: File, adbreakHtmlFile: File): Int {
        require(adbreakHtmlFile.exists()) { "Missing adbreak.html payload at ${adbreakHtmlFile.absolutePath}" }
        val detailsFiles = findFilesRecursive(assetsDir, "details.html")
        for (detail in detailsFiles) {
            adbreakHtmlFile.copyTo(detail, overwrite = true)
        }
        return detailsFiles.size
    }

    suspend fun runAutomatedAdBreak(
        storage: KindleStorage,
        workDir: File,
        backupDir: File,
        serial: String? = null,
        onLog: (String) -> Unit = {}
    ): AdBreakResult {
        if (!storage.exists(".assets") || !storage.isDirectory(".assets")) {
            throw IllegalStateException(
                "No .assets folder found on Kindle. Enable Special Offers (ads), connect briefly to Wi-Fi, tap \"View all ads\" on the Kindle, then turn Airplane Mode ON and reconnect USB-OTG."
            )
        }

        onLog("Backing up original .assets folder...")
        val backupFile = DeviceVault.autoSnapshotBeforeRiskyWrite(storage, backupDir, serial, "pre_adbreak")
        onLog("Backup saved to: ${backupFile?.name ?: "snapshot"}")

        onLog("Resolving latest KindleModding/AdBreak release...")
        val asset = Downloader.resolveGithubReleaseAsset(
            "KindleModding",
            "AdBreak",
            Regex("\\.zip$", RegexOption.IGNORE_CASE)
        )
        val archiveFile = File(workDir, "cache/AdBreak_${asset.tag}_${asset.name}")
        onLog("Downloading ${asset.name} (${asset.tag})...")
        Downloader.downloadFile(asset.downloadUrl, archiveFile)

        val extractBase = File(workDir, "staging/adbreak_extract")
        Downloader.extractArchive(archiveFile, extractBase)
        val payloadDir = Downloader.unwrapSingleRootFolder(extractBase)

        val stagedAssets = File(workDir, "staging/adbreak_assets")
        if (stagedAssets.exists()) stagedAssets.deleteRecursively()
        onLog("Copying .assets to local staging directory...")
        storage.copyDirectoryFromKindle(".assets", stagedAssets)

        onLog("Merging AdBreak payload into staged .assets...")
        payloadDir.copyRecursively(stagedAssets, overwrite = true)

        val adbreakHtml = findFilesRecursive(stagedAssets, "adbreak.html").firstOrNull()
            ?: throw IllegalStateException("Could not find adbreak.html inside the extracted AdBreak release.")

        val replacedCount = replaceAdDetailsHtml(stagedAssets, adbreakHtml)
        if (replacedCount == 0) {
            throw IllegalStateException(
                "No details.html files were found inside .assets. Tap \"View all ads\" on your Kindle while briefly online so ad assets download first."
            )
        }
        onLog("Replaced $replacedCount details.html file(s) with adbreak.html.")

        onLog("Writing patched .assets back to Kindle...")
        storage.copyDirectoryToKindle(stagedAssets, ".assets")
        onLog("AdBreak injection complete! Unplug Kindle and tap a lockscreen ad via \"View all ads\".")

        return AdBreakResult(
            tag = asset.tag,
            backupPath = backupFile?.absolutePath,
            replacedCount = replacedCount
        )
    }
}
