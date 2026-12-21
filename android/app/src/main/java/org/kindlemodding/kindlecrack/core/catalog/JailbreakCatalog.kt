package org.kindlemodding.kindlecrack.core.catalog

import org.kindlemodding.kindlecrack.core.model.JailbreakMatchResult
import org.kindlemodding.kindlecrack.core.model.JailbreakMethod
import org.kindlemodding.kindlecrack.core.model.PayloadSource
import org.kindlemodding.kindlecrack.core.model.RawJailbreakEntry
import org.kindlemodding.kindlecrack.core.model.SyncedGuide
import java.text.Normalizer
import java.util.concurrent.ConcurrentHashMap

object JailbreakCatalog {
    private data class MethodOverride(
        val summary: String,
        val automationType: String,
        val usesModernStack: Boolean,
        val desktopOnlyHelper: Boolean = false,
        val payloadSource: PayloadSource? = null,
        val manualSteps: List<String> = emptyList()
    )

    private val AUTOMATION_OVERRIDES: Map<String, MethodOverride> = mapOf(
        "vera" to MethodOverride(
            summary = "Modern on-device browser jailbreak; handles hotfix and OTA blocking automatically.",
            automationType = "on-device-browser",
            usesModernStack = true,
            manualSteps = listOf(
                "Ensure Wi-Fi is connected and your Kindle firmware is within the supported Véra range.",
                "Open the Kindle Web Browser (Three Dots -> Web Browser).",
                "Navigate to https://kindlemodding.org/vera",
                "Select your exact Kindle model and firmware version in the Véra dropdown, then run the exploit."
            )
        ),
        "winterbreak" to MethodOverride(
            summary = "Mesquito / Kindle Store jailbreak for firmwares up to 5.18.0.2 (registered Kindles).",
            automationType = "usb-payload",
            usesModernStack = false,
            payloadSource = PayloadSource.GithubRelease(
                owner = "KindleModding",
                repo = "WinterBreak",
                assetPattern = Regex("WinterBreak.*\\.tar\\.gz$", RegexOption.IGNORE_CASE)
            ),
            manualSteps = listOf(
                "Turn ON Airplane Mode on your Kindle, then reboot it.",
                "Tap \"Download & Copy WinterBreak to Kindle\" in KindleCrack while connected over USB-OTG.",
                "Safely unplug the USB-OTG cable from your Kindle.",
                "Tap the Shopping Cart (Kindle Store) icon on the Kindle home screen.",
                "When prompted to turn off Airplane Mode, tap Yes and connect to Wi-Fi.",
                "Wait for Mesquito to load, then tap the WinterBreak icon and wait ~30 seconds for the GUI restart."
            )
        ),
        "winterbreak2" to MethodOverride(
            summary = "Mesquito-less browser variant of WinterBreak for firmwares up to 5.16.3 (and 5.16.5).",
            automationType = "usb-payload",
            usesModernStack = false,
            payloadSource = PayloadSource.GithubRelease(
                owner = "KindleModding",
                repo = "Winterbreak2",
                assetPattern = Regex("\\.(zip|tar\\.gz)$", RegexOption.IGNORE_CASE)
            ),
            manualSteps = listOf(
                "Tap \"Download & Copy WinterBreak2 to Kindle\" in KindleCrack.",
                "Safely unplug the USB-OTG cable.",
                "Connect to Wi-Fi and open the Experimental Web Browser.",
                "Navigate to https://penguins184.xyz/wb2 and trigger the exploit."
            )
        ),
        "nosebleed" to MethodOverride(
            summary = "Browser + USB payload jailbreak (2026) using https://kindlemodding.org/nosb.",
            automationType = "usb-payload",
            usesModernStack = true,
            payloadSource = PayloadSource.DirectArchive(
                url = "https://kindlemodding.org/jailbreaking/Nosebleed/nosebleed.zip",
                archiveName = "nosebleed.zip"
            ),
            manualSteps = listOf(
                "Fill storage in Prep & OTA (if applicable) and copy the Nosebleed payload files to Kindle root.",
                "Safely unplug and connect your Kindle to Wi-Fi.",
                "Open the top-right menu and launch the Web Browser.",
                "Navigate to https://kindlemodding.org/nosb",
                "Press the L on Jeff Bezos' forehead to trigger the jailbreak (Application Errors are expected and can be ignored)."
            )
        ),
        "adbreak" to MethodOverride(
            summary = "Lockscreen-ad exploit for registered ad-supported Kindles (excludes Colorsoft).",
            automationType = "usb-adbreak",
            usesModernStack = false,
            payloadSource = PayloadSource.GithubRelease(
                owner = "KindleModding",
                repo = "AdBreak",
                assetPattern = Regex("\\.zip$", RegexOption.IGNORE_CASE)
            ),
            manualSteps = listOf(
                "Ensure Special Offers (lockscreen ads) are enabled and downloaded, then tap \"View all ads\" once.",
                "Turn ON Airplane Mode and connect the Kindle to your Android phone via USB-OTG.",
                "Tap \"Run Automated AdBreak Injection\" — KindleCrack backs up .assets, downloads AdBreak, replaces all details.html files with adbreak.html, and writes jb.sh & patchedUks.sqsh back.",
                "Safely unplug, open \"View all ads\", and tap a lockscreen ad to trigger the jailbreak."
            )
        ),
        "springbreak" to MethodOverride(
            summary = "Modern Kindle Store jailbreak for PW4/KT4/PW5/KT5 using SpringBreak (PC helper required).",
            automationType = "external-helper",
            usesModernStack = true,
            desktopOnlyHelper = true,
            payloadSource = PayloadSource.DirectArchive(
                url = "https://github.com/KindleModding/SpringBreak/releases/latest/download/springbreak.zip",
                archiveName = "springbreak.zip",
                executablePattern = Regex("springbreak-windows\\.exe$", RegexOption.IGNORE_CASE)
            ),
            manualSteps = listOf(
                "Note: SpringBreak ships a desktop helper binary (Windows/macOS/Linux). Use KindleCrack Desktop on PC to run springbreak-windows.exe.",
                "Select your mounted Kindle in the SpringBreak prompt to fill storage and stage the payload.",
                "Unplug the Kindle, tap the Kindle Store (cart) icon, and turn off Airplane Mode when prompted.",
                "Wait for SpringBreak to finish, then reconnect via USB-OTG to clean filler files."
            )
        ),
        "shadow" to MethodOverride(
            summary = "USB MTP exploit (2026) for 11th/12th gen devices (5.19.4 – 5.19.6); PC helper required.",
            automationType = "external-helper",
            usesModernStack = true,
            desktopOnlyHelper = true,
            payloadSource = PayloadSource.DirectArchive(
                url = "https://github.com/KindleModding/Shadow/releases/latest/download/shadow.zip",
                archiveName = "shadow.zip",
                executablePattern = Regex("shadow-windows\\.exe$", RegexOption.IGNORE_CASE)
            ),
            manualSteps = listOf(
                "Note: Shadow requires the desktop executable (shadow-windows.exe). Use KindleCrack Desktop on PC to run it.",
                "Enable Airplane Mode on your Kindle and note your 10-digit build number (Settings -> Device Options -> Device Info).",
                "Run shadow-windows.exe as Administrator, enter your 10-digit build number, and unplug/re-plug twice when prompted.",
                "After jailbreaking, you can use KindleCrack Android for cleanup, books, screensavers, and SSH."
            )
        ),
        "sanctuary" to MethodOverride(
            summary = "Browser port-scan exploit using http://sanctuary.skyvincent.com/ (HTTP only).",
            automationType = "on-device-browser",
            usesModernStack = true,
            manualSteps = listOf(
                "Connect your Kindle to Wi-Fi and open the Experimental Web Browser.",
                "Navigate to http://sanctuary.skyvincent.com/scroll (HTTP only) to confirm scroll compatibility.",
                "Navigate to http://sanctuary.skyvincent.com/ and let the port scan finish, then enter the ID."
            )
        ),
        "spidercat" to MethodOverride(
            summary = "Exploit book sideloaded or downloaded via the Kindle browser.",
            automationType = "on-device-browser",
            usesModernStack = true,
            manualSteps = listOf(
                "Open https://kindlemodding.org/spidercat in the Kindle browser.",
                "Keep Wi-Fi enabled and open the SpiderCat book in your library.",
                "Wait for the blank screen to finish executing."
            )
        )
    )

    @Volatile
    private var activeOfficialList: List<RawJailbreakEntry> = emptyList()
    private val dynamicGuidesCache = ConcurrentHashMap<String, SyncedGuide>()

    fun loadFromJsonString(jsonText: String) {
        val clean = jsonText.removePrefix("\uFEFF")
        val parsed = ModelsCatalog.catalogJson.decodeFromString<List<RawJailbreakEntry>>(clean)
        setJailbreaksCatalog(parsed)
    }

    fun setJailbreaksCatalog(list: List<RawJailbreakEntry>) {
        if (list.isNotEmpty()) {
            activeOfficialList = list
        }
    }

    fun applySyncedMethodGuide(methodId: String, guideData: SyncedGuide) {
        if (methodId.isNotBlank()) {
            dynamicGuidesCache[methodId] = guideData
        }
    }

    fun clearSyncedGuides() {
        dynamicGuidesCache.clear()
    }

    fun normalizeMethodId(name: String): String {
        val decomposed = Normalizer.normalize(name, Normalizer.Form.NFD)
        return decomposed
            .replace(Regex("[\\u0300-\\u036f]"), "")
            .lowercase()
            .replace(Regex("[^a-z0-9]+"), "-")
            .trim('-')
    }

    private fun buildMethodRecord(entry: RawJailbreakEntry): JailbreakMethod {
        val id = normalizeMethodId(entry.name)
        val override = AUTOMATION_OVERRIDES[id]
        val syncedGuide = dynamicGuidesCache[id]
        val rawUrl = entry.url
        val guideUrl = if (rawUrl.startsWith("http://", ignoreCase = true) ||
            rawUrl.startsWith("https://", ignoreCase = true)
        ) {
            rawUrl
        } else {
            val sep = if (rawUrl.startsWith("/")) "" else "/"
            "https://kindlemodding.org$sep$rawUrl"
        }

        var payloadSource = override?.payloadSource
        var automationType = override?.automationType ?: "on-device-browser"

        if (payloadSource == null && !syncedGuide?.downloadUrls.isNullOrEmpty()) {
            val dl = syncedGuide!!.downloadUrls.first()
            if (Regex("\\.(zip|tar\\.gz)(\\?|$)", RegexOption.IGNORE_CASE).containsMatchIn(dl)) {
                val archiveName = dl.substringAfterLast('/').substringBefore('?').ifBlank { "$id.zip" }
                payloadSource = PayloadSource.DirectArchive(url = dl, archiveName = archiveName)
                automationType = "usb-payload"
            }
        }

        val steps = when {
            !syncedGuide?.steps.isNullOrEmpty() -> syncedGuide!!.steps
            !override?.manualSteps.isNullOrEmpty() -> override!!.manualSteps
            else -> listOf("Open the official guide at $guideUrl and follow the steps for ${entry.name}.")
        }

        return JailbreakMethod(
            id = id,
            name = entry.name,
            rawUrl = rawUrl,
            guideUrl = guideUrl,
            summary = override?.summary
                ?: "Official kindlemodding.org method (${entry.models.joinToString(", ").ifBlank { "multiple models" }}).",
            automationType = automationType,
            desktopOnlyHelper = override?.desktopOnlyHelper ?: false,
            requiresRegistration = entry.registration,
            requiresAds = entry.ads,
            usesModernStack = override?.usesModernStack ?: true,
            models = entry.models,
            firmwares = entry.firmwares,
            payloadSource = payloadSource,
            manualSteps = steps,
            stepMedia = syncedGuide?.stepMedia ?: emptyList(),
            syncedFromGuide = syncedGuide != null
        )
    }

    fun getAllMethods(): List<JailbreakMethod> = activeOfficialList.map { buildMethodRecord(it) }

    fun getMethodById(methodId: String?): JailbreakMethod? {
        if (methodId.isNullOrBlank()) return null
        return getAllMethods().find { it.id == methodId }
    }

    fun isOfficialEntryCompatible(
        entry: RawJailbreakEntry,
        modelId: String?,
        firmware: String?,
        isRegistered: Boolean = true,
        hasAds: Boolean = false
    ): Boolean {
        if (!modelId.isNullOrBlank() && entry.models.isNotEmpty() && modelId !in entry.models) {
            return false
        }
        if (entry.registration && !isRegistered) return false
        if (entry.ads && !hasAds) return false
        if (firmware.isNullOrBlank() || VersionUtils.parseFirmwareVersion(firmware) == null) {
            return false
        }

        return entry.firmwares.any { rule ->
            val ruleModels = rule.models.ifEmpty { listOf("all") }
            if (!modelId.isNullOrBlank() && "all" !in ruleModels && modelId !in ruleModels) {
                return@any false
            }
            val denied = rule.outliers?.denied ?: emptyList()
            val accepted = rule.outliers?.accepted ?: emptyList()
            if (firmware in denied) return@any false
            if (firmware in accepted) return@any true

            val minOk = (VersionUtils.compareFirmware(firmware, rule.min) ?: -1) >= 0
            val maxOk = (VersionUtils.compareFirmware(firmware, rule.max) ?: 1) <= 0
            minOk && maxOk
        }
    }

    fun findMatchingJailbreaks(
        modelId: String?,
        firmware: String?,
        isRegistered: Boolean = true,
        hasAds: Boolean = false
    ): JailbreakMatchResult {
        val warnings = mutableListOf<String>()
        val cleanFw = firmware?.trim().orEmpty()
        if (cleanFw.isEmpty() || VersionUtils.parseFirmwareVersion(cleanFw) == null) {
            return JailbreakMatchResult(
                recommended = null,
                alternatives = emptyList(),
                warnings = listOf("Enter your exact Kindle Firmware Version (Settings -> Device Options -> Device Info).")
            )
        }

        val cleanModel = modelId?.trim()?.uppercase()?.ifBlank { null }
        val matches = activeOfficialList
            .filter { isOfficialEntryCompatible(it, cleanModel, cleanFw, isRegistered, hasAds) }
            .map { buildMethodRecord(it) }

        if (!hasAds) {
            val adOnly = activeOfficialList.any {
                it.ads && isOfficialEntryCompatible(it, cleanModel, cleanFw, isRegistered, hasAds = true)
            }
            if (adOnly) {
                warnings.add("AdBreak is also compatible if lockscreen ads (Special Offers) are enabled on this Kindle.")
            }
        }
        if (!isRegistered) {
            val regOnly = activeOfficialList.any {
                it.registration && isOfficialEntryCompatible(it, cleanModel, cleanFw, isRegistered = true, hasAds = hasAds)
            }
            if (regOnly) {
                warnings.add("Additional methods (such as WinterBreak or SpringBreak) are available if your Kindle can be registered to an Amazon account.")
            }
        }

        if (matches.isEmpty()) {
            val modelPart = if (cleanModel != null) " ($cleanModel)" else ""
            warnings.add("No official jailbreak matched firmware $cleanFw$modelPart. Try tapping \"Sync Breaks\" or check https://kindlemodding.org.")
        }

        return JailbreakMatchResult(
            recommended = matches.firstOrNull(),
            alternatives = if (matches.size > 1) matches.drop(1) else emptyList(),
            warnings = warnings
        )
    }
}
