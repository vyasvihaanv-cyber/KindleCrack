package org.kindlemodding.kindlecrack.core.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class DeviceCodeInfo(
    @SerialName("kindletool_name") val kindletoolName: String? = null,
    @SerialName("amazon_model_id") val amazonModelId: String? = null
)

@Serializable
data class RawKindleEntry(
    @SerialName("release_year") val releaseYear: Int? = null,
    @SerialName("release_firmware") val releaseFirmware: String? = null,
    @SerialName("amazon_name") val amazonName: String? = null,
    @SerialName("last_firmware") val lastFirmware: String? = null,
    val platform: String? = null,
    val board: String? = null,
    @SerialName("generation_nickname") val generationNickname: String? = null,
    val nicknames: List<String> = emptyList(),
    @SerialName("serial_version") val serialVersion: Int = 0,
    @SerialName("device_codes") val deviceCodes: Map<String, DeviceCodeInfo> = emptyMap()
)

@Serializable
data class FirmwareOutliers(
    val accepted: List<String> = emptyList(),
    val denied: List<String> = emptyList()
)

@Serializable
data class FirmwareRule(
    val models: List<String> = listOf("all"),
    val min: String? = null,
    val max: String? = null,
    val outliers: FirmwareOutliers? = null
)

@Serializable
data class RawJailbreakEntry(
    val name: String,
    val url: String = "",
    val registration: Boolean = false,
    val ads: Boolean = false,
    val models: List<String> = emptyList(),
    val firmwares: List<FirmwareRule> = emptyList()
)

data class SerialInfo(
    val serialVersion: Int,
    val deviceCode: String
)

data class KindleModel(
    val id: String,
    val name: String,
    val deviceCode: String? = null,
    val kindletoolName: String? = null,
    val platform: String? = null,
    val board: String? = null,
    val releaseFirmware: String? = null,
    val lastFirmware: String? = null,
    val usesMtp: Boolean = false,
    val supportsAds: Boolean = true,
    val arch: String = "armel"
)

sealed class PayloadSource {
    data class GithubRelease(
        val owner: String,
        val repo: String,
        val assetPattern: Regex,
        val targetSubdir: String = ""
    ) : PayloadSource()

    data class DirectArchive(
        val url: String,
        val archiveName: String,
        val targetSubdir: String = "",
        val executablePattern: Regex? = null
    ) : PayloadSource()
}

data class StepMedia(
    val heading: String,
    val text: String,
    val images: List<String>
)

data class SyncedGuide(
    val sourceUrl: String,
    val guideUrl: String,
    val steps: List<String>,
    val stepMedia: List<StepMedia>,
    val downloadUrls: List<String>
)

data class JailbreakMethod(
    val id: String,
    val name: String,
    val rawUrl: String,
    val guideUrl: String,
    val summary: String,
    val automationType: String, // on-device-browser | usb-payload | usb-adbreak | external-helper
    val desktopOnlyHelper: Boolean = false,
    val requiresRegistration: Boolean = false,
    val requiresAds: Boolean = false,
    val usesModernStack: Boolean = true,
    val models: List<String> = emptyList(),
    val firmwares: List<FirmwareRule> = emptyList(),
    val payloadSource: PayloadSource? = null,
    val manualSteps: List<String> = emptyList(),
    val stepMedia: List<StepMedia> = emptyList(),
    val syncedFromGuide: Boolean = false
)

data class JailbreakMatchResult(
    val recommended: JailbreakMethod? = null,
    val alternatives: List<JailbreakMethod> = emptyList(),
    val warnings: List<String> = emptyList()
)

@Serializable
data class FillerFileEntry(
    val name: String,
    val size: Long = 0L
)

@Serializable
data class KindleFsInfo(
    val hasAssets: Boolean = false,
    val hasSandbox: Boolean = false,
    val hasExtensions: Boolean = false,
    val hasMrpackages: Boolean = false,
    val hasHotfixBin: Boolean = false,
    val hasKoreader: Boolean = false,
    val strayUpdateFiles: List<String> = emptyList(),
    val fillerFiles: List<FillerFileEntry> = emptyList(),
    val fillerBytes: Long = 0L
)

enum class ConnectionMode {
    DISCONNECTED,
    MASS_STORAGE_SAF,
    MTP,
    LOCAL_DIR
}

data class DetectedKindle(
    val mode: ConnectionMode = ConnectionMode.DISCONNECTED,
    val displayName: String = "",
    val serial: String? = null,
    val model: KindleModel? = null,
    val firmware: String? = null,
    val rawVersionText: String? = null,
    val totalBytes: Long = 0L,
    val freeBytes: Long = 0L,
    val fsInfo: KindleFsInfo? = null,
    val hasUsbDevice: Boolean = false,
    val hasUsbPermission: Boolean = false,
    val usbVendorId: Int? = null,
    val usbProductId: Int? = null,
    val isMtpInterface: Boolean = false
)

data class StorageEntry(
    val name: String,
    val isDirectory: Boolean,
    val size: Long = 0L
)

data class CopyStats(
    val filesCopied: Int,
    val dirsCreated: Int
)

@Serializable
data class DeviceVaultState(
    val fillerActive: Boolean = false,
    val lastMethodId: String? = null,
    val lastFirmware: String? = null,
    val lastBackupPath: String? = null,
    val renameOtaInstalled: Boolean = false,
    val renameOtaRenamed: Boolean = false,
    val updatedAt: String? = null
)

@Serializable
data class KindleProfile(
    val serial: String,
    val nickname: String,
    val modelId: String? = null,
    val firmware: String? = null,
    val firmwareHistory: List<String> = emptyList(),
    val installedPackages: List<String> = emptyList(),
    val notes: String = "",
    val updatedAt: String? = null
)

data class BackupEntry(
    val name: String,
    val path: String,
    val mtimeMs: Long,
    val isAutoSnapshot: Boolean = false
)

data class BinInspectResult(
    val fileName: String,
    val filePath: String,
    val sizeBytes: Long,
    val magic: String,
    val magicDescription: String? = null,
    val isValidHeader: Boolean = false,
    val sourceRevision: Long? = null,
    val targetRevision: Long? = null,
    val deviceIdHex: String? = null,
    val md5Sum: String? = null,
    val hasEmbeddedGzip: Boolean = false,
    val gzipOffset: Int = -1
)

data class BinVerifyResult(
    val fileName: String,
    val sizeBytes: Long,
    val magic: String,
    val magicDescription: String? = null,
    val isValidHeader: Boolean = false,
    val warnings: List<String> = emptyList()
)

data class FirmwareEvaluationResult(
    val model: KindleModel,
    val currentRecommended: String? = null,
    val targetRecommended: String? = null,
    val safetyVerdict: String
)

data class HomebrewItem(
    val id: String,
    val name: String,
    val category: String,
    val description: String,
    val type: String, // github-release | info-or-mrpi | scriptlet-template | shadow-cleanup | koplugin
    val owner: String? = null,
    val repo: String? = null,
    val assetPattern: Regex? = null,
    val targetSubdir: String? = null,
    val guideUrl: String? = null,
    val scriptBody: String? = null
)

data class KoreaderPreset(
    val id: String,
    val name: String,
    val settings: Map<String, String>
)

data class RecoveryGuide(
    val id: String,
    val title: String,
    val symptoms: String,
    val steps: List<String>,
    val canAutomateTrigger: Boolean = false
)

data class SshConfig(
    val host: String = "192.168.15.244",
    val port: Int = 22,
    val username: String = "root",
    val password: String = "",
    val privateKeyPath: String? = null
)

data class SshExecResult(
    val code: Int,
    val stdout: String,
    val stderr: String
)

@Serializable
enum class LogLevel {
    INFO,
    SUCCESS,
    WARN,
    ERROR
}

@Serializable
data class LogEntry(
    val ts: String,
    val level: LogLevel,
    val message: String
)

data class ProgressState(
    val visible: Boolean = false,
    val percent: Int = 0,
    val label: String = "",
    val done: Boolean = false
)

data class AppUpdateInfo(
    val updateAvailable: Boolean,
    val currentVersion: String,
    val latestVersion: String,
    val releaseUrl: String,
    val releaseNotes: String,
    val apkDownloadUrl: String? = null,
    val portableDownloadUrl: String? = null
)

data class HelperServerInfo(
    val running: Boolean = false,
    val port: Int = 0,
    val url: String = ""
)

data class SyncCatalogMeta(
    val syncedAt: String,
    val jailbreaksUrl: String,
    val kindlesUrl: String
)

data class SyncedCatalogResult(
    val syncedAt: String,
    val jailbreaksUrl: String,
    val kindlesUrl: String,
    val jailbreaks: List<RawJailbreakEntry>,
    val kindles: List<RawKindleEntry>
)

data class ReleaseAssetInfo(
    val tag: String,
    val name: String,
    val size: Long,
    val downloadUrl: String,
    val htmlUrl: String
)
