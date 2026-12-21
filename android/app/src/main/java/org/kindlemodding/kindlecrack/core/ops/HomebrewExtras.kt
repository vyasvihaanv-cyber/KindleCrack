package org.kindlemodding.kindlecrack.core.ops

import org.kindlemodding.kindlecrack.core.download.Downloader
import org.kindlemodding.kindlecrack.core.model.HomebrewItem
import org.kindlemodding.kindlecrack.core.model.KoreaderPreset
import org.kindlemodding.kindlecrack.core.transport.KindleStorage
import java.io.File

object HomebrewExtras {
    const val SHADOW_CLEANUP_URL =
        "https://kindlemodding.org/jailbreaking/Shadow/cleanup-shadow-dirs.sh"

    val HOMEBREW_CATALOG: List<HomebrewItem> = listOf(
        HomebrewItem(
            id = "fbink",
            name = "FBInk (Framebuffer Text/Image Printer)",
            category = "Core Utility",
            description = "Essential CLI/library used by scriptlets and KUAL extensions to print to the Kindle e-ink screen.",
            type = "github-release",
            owner = "NiLuJe",
            repo = "FBInk",
            assetPattern = Regex("fbink.*\\.(zip|tar\\.gz|tar\\.xz)$", RegexOption.IGNORE_CASE),
            targetSubdir = "extensions/fbink"
        ),
        HomebrewItem(
            id = "usbnetwork",
            name = "USBNetwork (SSH over USB & Wi-Fi)",
            category = "Developer / SSH",
            description = "Enables SSH/SFTP over USB (192.168.15.244) and Wi-Fi for remote KindleCrack control.",
            type = "info-or-mrpi",
            guideUrl = "https://www.mobileread.com/forums/showthread.php?t=225030"
        ),
        HomebrewItem(
            id = "skipwelcome",
            name = "SkipWelcome / Demo Bypass Scriptlet",
            category = "Utility",
            description = "Creates a scriptlet to skip initial Amazon registration screen on jailbroken Kindles.",
            type = "scriptlet-template",
            scriptBody = "touch /mnt/us/SKIP_WELCOME\ntouch /var/local/SKIP_WELCOME 2>/dev/null\necho \"Welcome skip flag applied!\""
        ),
        HomebrewItem(
            id = "shadow-cleanup",
            name = "Shadow Cleanup Scriptlet",
            category = "Cleanup",
            description = "Official cleanup-shadow-dirs.sh to remove empty dummy folders left by the Shadow jailbreak.",
            type = "shadow-cleanup"
        ),
        HomebrewItem(
            id = "simpleui",
            name = "SimpleUI KOPlugin",
            category = "KOPlugin",
            description = "Clean minimal KOReader home/library UI plugin.",
            type = "koplugin",
            owner = "doctorhetfield-cmd",
            repo = "simpleui.koplugin"
        ),
        HomebrewItem(
            id = "zenui",
            name = "ZenUI KOPlugin",
            category = "KOPlugin",
            description = "Distraction-free KOReader UI theme plugin.",
            type = "koplugin",
            owner = "AnthonyGress",
            repo = "zen_ui.koplugin"
        ),
        HomebrewItem(
            id = "storefront",
            name = "Storefront KOPlugin",
            category = "KOPlugin",
            description = "On-device KOPlugin storefront browser.",
            type = "koplugin",
            owner = "ultimatejimmy",
            repo = "storefront.koplugin"
        )
    )

    val KOREADER_PRESETS: List<KoreaderPreset> = listOf(
        KoreaderPreset(
            id = "balanced",
            name = "Balanced E-Ink Defaults",
            settings = mapOf(
                "night_mode" to "false",
                "DCREREADER_CONFIG_FONT_SIZE" to "22",
                "show_bottom_menu" to "true",
                "kosync_enabled" to "false"
            )
        ),
        KoreaderPreset(
            id = "dark_night",
            name = "Night Reading (Inverted Dark Mode)",
            settings = mapOf(
                "night_mode" to "true",
                "DCREREADER_CONFIG_FONT_SIZE" to "24",
                "show_bottom_menu" to "false"
            )
        ),
        KoreaderPreset(
            id = "minimal_gestures",
            name = "Minimal Distraction-Free + Kosync Ready",
            settings = mapOf(
                "night_mode" to "false",
                "show_bottom_menu" to "false",
                "kosync_enabled" to "true"
            )
        )
    )

    val RECOMMENDED_KOPLUGINS: List<HomebrewItem> = HOMEBREW_CATALOG.filter { it.type == "koplugin" }

    suspend fun installShadowCleanupScriptlet(
        storage: KindleStorage,
        workDir: File,
        onLog: (String) -> Unit = {}
    ): String {
        val localFile = File(workDir, "staging/scriptlets/cleanup-shadow-dirs.sh")
        onLog("Downloading cleanup-shadow-dirs.sh from kindlemodding.org...")
        Downloader.downloadFile(SHADOW_CLEANUP_URL, localFile, force = true)
        storage.writeFile(localFile, "documents/cleanup-shadow-dirs.sh")
        onLog("Installed cleanup-shadow-dirs.sh into documents/. Run it from your Kindle library.")
        return "cleanup-shadow-dirs.sh"
    }

    suspend fun createCustomScriptlet(
        storage: KindleStorage,
        name: String,
        author: String = "KindleCrack",
        useFbink: Boolean = true,
        scriptBody: String
    ): String {
        val cleanName = name.trim().ifBlank { "Custom Script" }
        val cleanAuthor = author.trim().ifBlank { "KindleCrack" }
        val body = scriptBody.ifBlank { "echo \"Hello from KindleCrack!\"" }.replace("\r\n", "\n")

        val slug = cleanName.lowercase()
            .replace(Regex("[^a-z0-9_-]+"), "_")
            .trim('_')
            .ifBlank { "custom_script" }
        val fileName = "$slug.sh"

        val content = buildString {
            appendLine("#!/bin/sh")
            appendLine("# Name: $cleanName")
            appendLine("# Author: $cleanAuthor")
            if (!useFbink) appendLine("# DontUseFBInk")
            appendLine()
            appendLine(body)
        }
        storage.writeBytes("documents/$fileName", content.toByteArray(Charsets.UTF_8))
        return fileName
    }

    suspend fun installKoPluginFromRepo(
        storage: KindleStorage,
        pluginId: String,
        workDir: File,
        onLog: (String) -> Unit = {}
    ): String {
        val plugin = RECOMMENDED_KOPLUGINS.find { it.id == pluginId }
            ?: throw IllegalArgumentException("Unknown KOPlugin: $pluginId")
        val owner = plugin.owner ?: error("Missing plugin owner")
        val repo = plugin.repo ?: error("Missing plugin repo")

        onLog("Fetching ${plugin.name} ($owner/$repo)...")
        val (downloadUrl, archiveName) = try {
            val asset = Downloader.resolveGithubReleaseAsset(
                owner,
                repo,
                Regex("\\.zip$", RegexOption.IGNORE_CASE)
            )
            asset.downloadUrl to "${plugin.id}_${asset.tag}_${asset.name}"
        } catch (_: Throwable) {
            "https://github.com/$owner/$repo/archive/refs/heads/main.zip" to "${plugin.id}_main.zip"
        }

        val cacheFile = File(workDir, "cache/$archiveName")
        Downloader.downloadFile(downloadUrl, cacheFile)

        val stageDir = File(workDir, "staging/koplugin_${plugin.id}")
        Downloader.extractArchive(cacheFile, stageDir)

        val entries = stageDir.listFiles() ?: emptyArray()
        val pluginFolder = entries.firstOrNull { it.isDirectory && it.name.endsWith(".koplugin") }
        if (pluginFolder != null) {
            storage.copyDirectoryToKindle(pluginFolder, "koreader/plugins/${pluginFolder.name}")
        } else {
            val firstDir = entries.firstOrNull { it.isDirectory } ?: stageDir
            val pluginName = repo.replace(Regex("\\.koplugin$", RegexOption.IGNORE_CASE), "") + ".koplugin"
            storage.copyDirectoryToKindle(firstDir, "koreader/plugins/$pluginName")
        }

        onLog("Installed ${plugin.name} into koreader/plugins/.")
        return plugin.name
    }

    suspend fun installHomebrewItem(
        storage: KindleStorage,
        itemId: String,
        workDir: File,
        onLog: (String) -> Unit = {}
    ): String {
        val item = HOMEBREW_CATALOG.find { it.id == itemId }
            ?: throw IllegalArgumentException("Unknown homebrew item: $itemId")

        return when (item.type) {
            "koplugin" -> installKoPluginFromRepo(storage, item.id, workDir, onLog)
            "shadow-cleanup" -> installShadowCleanupScriptlet(storage, workDir, onLog)
            "scriptlet-template" -> createCustomScriptlet(
                storage = storage,
                name = item.name,
                author = "KindleCrack",
                useFbink = true,
                scriptBody = item.scriptBody.orEmpty()
            )
            "github-release" -> {
                val owner = item.owner ?: error("Missing owner")
                val repo = item.repo ?: error("Missing repo")
                val pattern = item.assetPattern ?: Regex("\\.zip$", RegexOption.IGNORE_CASE)
                val asset = Downloader.resolveGithubReleaseAsset(owner, repo, pattern)
                val cacheFile = File(workDir, "cache/${item.id}_${asset.name}")
                Downloader.downloadFile(asset.downloadUrl, cacheFile)
                val stageDir = File(workDir, "staging/hb_${item.id}")
                Downloader.extractArchive(cacheFile, stageDir)
                storage.copyDirectoryToKindle(stageDir, item.targetSubdir ?: "extensions")
                "${item.name} (${asset.tag})"
            }
            else -> throw IllegalStateException("\"${item.name}\" requires visiting: ${item.guideUrl}")
        }
    }

    /**
     * Pure Lua settings updater (also directly testable on JVM).
     */
    fun applySettingsToLua(existingLua: String?, settings: Map<String, String>): String {
        var updated = if (existingLua.isNullOrBlank()) {
            "-- KindleCrack KOReader Settings\nreturn {\n}\n"
        } else {
            existingLua
        }
        for ((k, v) in settings) {
            val escapedKey = Regex.escape(k)
            val keyRegex = Regex("(\\[\"$escapedKey\"\\]\\s*=\\s*)([^,\\n]+)")
            val safeValue = v.replace("$", "\\$")
            if (keyRegex.containsMatchIn(updated)) {
                updated = updated.replace(keyRegex, "$1$safeValue")
            } else {
                val lastBrace = updated.lastIndexOf('}')
                updated = if (lastBrace >= 0) {
                    val before = updated.substring(0, lastBrace)
                    val after = updated.substring(lastBrace)
                    val nl = if (before.endsWith("\n")) "" else "\n"
                    "$before$nl    [\"$k\"] = $v,\n$after"
                } else {
                    "$updated\n    [\"$k\"] = $v,\n"
                }
            }
        }
        return updated
    }

    suspend fun applyKoreaderPreset(
        storage: KindleStorage,
        presetId: String,
        customSyncServer: String? = null
    ): Pair<String, List<String>> {
        val preset = KOREADER_PRESETS.find { it.id == presetId }
            ?: throw IllegalArgumentException("Unknown KOReader preset: $presetId")

        val settings = preset.settings.toMutableMap()
        if (!customSyncServer.isNullOrBlank()) {
            val sanitized = customSyncServer.trim().replace("\"", "").replace("\\", "")
            settings["kosync_custom_server"] = "\"$sanitized\""
            settings["kosync_enabled"] = "true"
        }

        val existingLua = storage.readBytes("koreader/settings.reader.lua")?.toString(Charsets.UTF_8)
        val updated = applySettingsToLua(existingLua, settings)
        storage.writeBytes("koreader/settings.reader.lua", updated.toByteArray(Charsets.UTF_8))
        return preset.name to settings.keys.toList()
    }

    suspend fun installKoreaderDictionary(
        storage: KindleStorage,
        dictArchiveFile: File,
        displayName: String,
        workDir: File
    ): String {
        require(dictArchiveFile.exists()) { "Dictionary archive does not exist." }
        val baseName = displayName.substringBeforeLast('.')
            .replace(Regex("\\.tar$", RegexOption.IGNORE_CASE), "")
            .replace(Regex("[^A-Za-z0-9_-]+"), "_")
            .ifBlank { "dict" }

        val lower = displayName.lowercase()
        if (lower.endsWith(".zip") || lower.endsWith(".tar.gz") || lower.endsWith(".tgz") || lower.endsWith(".tar.xz")) {
            val stageDir = File(workDir, "staging/dict/$baseName")
            Downloader.extractArchive(dictArchiveFile, stageDir)
            storage.copyDirectoryToKindle(stageDir, "koreader/data/dict/$baseName")
        } else {
            storage.writeFile(dictArchiveFile, "koreader/data/dict/$displayName")
        }
        return baseName
    }
}
