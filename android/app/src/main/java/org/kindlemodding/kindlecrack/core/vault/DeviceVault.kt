package org.kindlemodding.kindlecrack.core.vault

import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.kindlemodding.kindlecrack.core.model.BackupEntry
import org.kindlemodding.kindlecrack.core.model.DetectedKindle
import org.kindlemodding.kindlecrack.core.model.DeviceVaultState
import org.kindlemodding.kindlecrack.core.model.KindleProfile
import org.kindlemodding.kindlecrack.core.model.LogEntry
import org.kindlemodding.kindlecrack.core.transport.KindleStorage
import java.io.File
import java.io.FileOutputStream
import java.time.Instant
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

object DeviceVault {
    private val json = Json {
        prettyPrint = true
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private fun normalizeKey(serial: String?): String {
        val k = serial?.trim()?.uppercase().orEmpty()
        return k.ifEmpty { "default" }
    }

    private fun loadStateMap(stateFile: File): MutableMap<String, DeviceVaultState> {
        return runCatching {
            if (!stateFile.exists()) return mutableMapOf()
            json.decodeFromString<Map<String, DeviceVaultState>>(stateFile.readText()).toMutableMap()
        }.getOrElse { mutableMapOf() }
    }

    fun getDeviceState(stateFile: File, serial: String?): Pair<String, DeviceVaultState> {
        val key = normalizeKey(serial)
        val map = loadStateMap(stateFile)
        return key to (map[key] ?: DeviceVaultState())
    }

    fun updateDeviceState(
        stateFile: File,
        serial: String?,
        transform: (DeviceVaultState) -> DeviceVaultState
    ): DeviceVaultState {
        val key = normalizeKey(serial)
        val map = loadStateMap(stateFile)
        val next = transform(map[key] ?: DeviceVaultState()).copy(updatedAt = Instant.now().toString())
        map[key] = next
        stateFile.parentFile?.mkdirs()
        stateFile.writeText(json.encodeToString<Map<String, DeviceVaultState>>(map))
        return next
    }

    private fun loadProfilesMap(profilesFile: File): MutableMap<String, KindleProfile> {
        return runCatching {
            if (!profilesFile.exists()) return mutableMapOf()
            json.decodeFromString<Map<String, KindleProfile>>(profilesFile.readText()).toMutableMap()
        }.getOrElse { mutableMapOf() }
    }

    fun listProfiles(profilesFile: File): List<KindleProfile> {
        return loadProfilesMap(profilesFile).values.sortedByDescending { it.updatedAt ?: "" }
    }

    fun saveProfile(
        profilesFile: File,
        serial: String,
        nickname: String,
        modelId: String? = null,
        firmware: String? = null,
        notes: String? = null,
        addPackages: List<String> = emptyList()
    ): KindleProfile {
        val cleanSerial = serial.trim().uppercase()
        require(cleanSerial.isNotEmpty()) { "Profile requires a serial number (or identifier)." }

        val map = loadProfilesMap(profilesFile)
        val existing = map[cleanSerial]
        val history = (existing?.firmwareHistory ?: emptyList()).toMutableList()
        if (!firmware.isNullOrBlank() && firmware !in history) {
            history.add(firmware)
        }
        val pkgs = (existing?.installedPackages ?: emptyList()).toMutableList()
        for (p in addPackages) {
            if (p.isNotBlank() && p !in pkgs) pkgs.add(p)
        }

        val saved = KindleProfile(
            serial = cleanSerial,
            nickname = nickname.trim().ifBlank { existing?.nickname ?: cleanSerial },
            modelId = modelId ?: existing?.modelId,
            firmware = firmware?.trim()?.ifBlank { null } ?: existing?.firmware,
            firmwareHistory = history,
            installedPackages = pkgs,
            notes = notes ?: existing?.notes ?: "",
            updatedAt = Instant.now().toString()
        )
        map[cleanSerial] = saved
        profilesFile.parentFile?.mkdirs()
        profilesFile.writeText(json.encodeToString<Map<String, KindleProfile>>(map))
        return saved
    }

    fun deleteProfile(profilesFile: File, serial: String) {
        val key = serial.trim().uppercase()
        val map = loadProfilesMap(profilesFile)
        map.remove(key)
        profilesFile.parentFile?.mkdirs()
        profilesFile.writeText(json.encodeToString<Map<String, KindleProfile>>(map))
    }

    suspend fun createKindleBackup(
        storage: KindleStorage,
        backupBaseDir: File,
        serial: String? = null,
        labelPrefix: String? = null
    ): Pair<File, List<String>> {
        val tagParts = buildList {
            add((serial ?: "kindle").replace(Regex("[^A-Za-z0-9_-]"), "").ifBlank { "kindle" })
            if (!labelPrefix.isNullOrBlank()) {
                add(labelPrefix.replace(Regex("[^A-Za-z0-9_-]"), ""))
            }
        }.joinToString("_")
        val stamp = Instant.now().toString().replace(':', '-').replace('.', '-')
        val targetDir = File(backupBaseDir, "${tagParts}_$stamp").apply { mkdirs() }
        val backedUp = mutableListOf<String>()

        for (rel in listOf(".assets", "extensions", "koreader/settings")) {
            if (storage.exists(rel) && storage.isDirectory(rel)) {
                storage.copyDirectoryFromKindle(rel, File(targetDir, rel))
                backedUp.add(rel)
            }
        }

        val settingsLua = storage.readBytes("koreader/settings.reader.lua")
        if (settingsLua != null) {
            val dest = File(targetDir, "koreader/settings.reader.lua")
            dest.parentFile?.mkdirs()
            dest.writeBytes(settingsLua)
            backedUp.add("koreader/settings.reader.lua")
        }

        val docEntries = storage.listDir("documents").filter { !it.isDirectory && it.name.lowercase().endsWith(".sh") }
        if (docEntries.isNotEmpty()) {
            val docsDest = File(targetDir, "documents").apply { mkdirs() }
            for (sh in docEntries) {
                val bytes = storage.readBytes("documents/${sh.name}") ?: continue
                File(docsDest, sh.name).writeBytes(bytes)
            }
            backedUp.add("documents/*.sh (${docEntries.size})")
        }

        return targetDir to backedUp
    }

    fun listBackups(backupBaseDir: File, isAutoSnapshot: Boolean = false): List<BackupEntry> {
        if (!backupBaseDir.exists()) return emptyList()
        return backupBaseDir.listFiles()
            ?.filter { it.isDirectory && it.name != "auto-snapshots" }
            ?.map {
                BackupEntry(
                    name = it.name,
                    path = it.absolutePath,
                    mtimeMs = it.lastModified(),
                    isAutoSnapshot = isAutoSnapshot
                )
            }
            ?.sortedByDescending { it.mtimeMs }
            ?: emptyList()
    }

    suspend fun autoSnapshotBeforeRiskyWrite(
        storage: KindleStorage,
        backupBaseDir: File,
        serial: String?,
        label: String = "auto",
        maxKeep: Int = 10
    ): File? {
        val autoDir = File(backupBaseDir, "auto-snapshots")
        val (snapDir, _) = createKindleBackup(storage, autoDir, serial, label)
        runCatching {
            val all = listBackups(autoDir, isAutoSnapshot = true)
            for (stale in all.drop(maxKeep)) {
                File(stale.path).deleteRecursively()
            }
        }
        return snapDir
    }

    suspend fun restoreKindleBackup(backupDir: File, storage: KindleStorage): Int {
        require(backupDir.exists() && backupDir.isDirectory) {
            "Selected backup directory does not exist."
        }
        val stats = storage.copyDirectoryToKindle(backupDir, "")
        return stats.filesCopied
    }

    fun exportDiagnosticsBundle(
        destZip: File,
        appVersion: String,
        detection: DetectedKindle?,
        deviceState: DeviceVaultState,
        lastSyncedAt: String?,
        logs: List<LogEntry>
    ): File {
        destZip.parentFile?.mkdirs()
        val maskedSerial = detection?.serial?.let {
            if (it.length > 6) "${it.take(6)}**********" else it
        }
        val report = buildString {
            appendLine("{")
            appendLine("  \"exportedAt\": \"${Instant.now()}\",")
            appendLine("  \"appVersion\": \"$appVersion\",")
            appendLine("  \"platform\": \"android\",")
            appendLine("  \"mode\": \"${detection?.mode?.name ?: "DISCONNECTED"}\",")
            appendLine("  \"modelId\": \"${detection?.model?.id ?: ""}\",")
            appendLine("  \"firmware\": \"${detection?.firmware ?: ""}\",")
            appendLine("  \"serialPrefix\": \"${maskedSerial ?: ""}\",")
            appendLine("  \"lastSyncedAt\": \"${lastSyncedAt ?: ""}\",")
            appendLine("  \"deviceState\": ${json.encodeToString(deviceState)},")
            appendLine("  \"logCount\": ${logs.size}")
            appendLine("}")
        }
        val logText = logs.joinToString("\n") { "[${it.ts}] [${it.level.name.lowercase()}] ${it.message}" }

        ZipOutputStream(FileOutputStream(destZip)).use { zos ->
            zos.putNextEntry(ZipEntry("diagnostics.json"))
            zos.write(report.toByteArray(Charsets.UTF_8))
            zos.closeEntry()

            zos.putNextEntry(ZipEntry("activity-log.txt"))
            zos.write(logText.toByteArray(Charsets.UTF_8))
            zos.closeEntry()
        }
        return destZip
    }
}
