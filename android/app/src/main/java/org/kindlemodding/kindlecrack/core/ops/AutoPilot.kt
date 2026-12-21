package org.kindlemodding.kindlecrack.core.ops

import org.kindlemodding.kindlecrack.core.catalog.JailbreakCatalog
import org.kindlemodding.kindlecrack.core.model.JailbreakMethod
import org.kindlemodding.kindlecrack.core.transport.KindleStorage
import org.kindlemodding.kindlecrack.core.vault.DeviceVault
import java.io.File

object AutoPilot {
    data class ExpressPreProfile(
        val serial: String?,
        val modelId: String?,
        val firmware: String?,
        val isRegistered: Boolean = true,
        val hasAds: Boolean = false,
        val overrideMethodId: String? = null,
        val skipFiller: Boolean = false
    )

    data class ExpressPreResult(
        val method: JailbreakMethod,
        val minimalSteps: List<String>
    )

    data class ExpressPostOptions(
        val serial: String?,
        val firmware: String?,
        val methodId: String?,
        val installKoreader: Boolean = true
    )

    data class ExpressPostResult(
        val isModernStack: Boolean,
        val nextManualSteps: List<String>
    )

    fun buildMinimalManualActions(method: JailbreakMethod?): List<String> {
        if (method == null) return emptyList()
        return when (method.id) {
            "vera" -> listOf(
                "Open Kindle Web Browser (Three Dots -> Web Browser) and go to: https://kindlemodding.org/vera",
                "Pick your Model + Firmware and tap the exploit button. (Véra handles Hotfix & OTA blocking automatically.)"
            )
            "nosebleed" -> listOf(
                "Connect Kindle to Wi-Fi, open Web Browser, and go to: https://kindlemodding.org/nosb",
                "Tap the L on Jeff Bezos' forehead (ignore Application Errors). Reconnect USB-OTG when back on home screen."
            )
            "winterbreak" -> listOf(
                "Tap the Kindle Store (cart) icon -> tap Yes to turn off Airplane Mode -> connect Wi-Fi.",
                "In Mesquito, tap WinterBreak and wait ~30s for GUI restart. Turn Airplane Mode ON and reconnect USB-OTG."
            )
            "winterbreak2" -> listOf(
                "Connect Wi-Fi, open Experimental Web Browser, and go to: https://penguins184.xyz/wb2",
                "Trigger the exploit, wait for restart, then reconnect USB-OTG."
            )
            "adbreak" -> listOf(
                "On Kindle, open \"View all ads\" and tap any modified lockscreen ad to trigger AdBreak.",
                "Wait for restart, then reconnect USB-OTG for Post-Jailbreak."
            )
            "sanctuary" -> listOf(
                "Connect Wi-Fi, open Web Browser -> http://sanctuary.skyvincent.com/scroll (HTTP), then http://sanctuary.skyvincent.com/",
                "Enter the generated ID when prompted."
            )
            "springbreak" -> listOf(
                "SpringBreak requires the desktop PC helper (springbreak-windows.exe). Use KindleCrack Desktop on PC to stage it.",
                "After GUI restart, reconnect USB-OTG here to clean up filler files."
            )
            "shadow" -> listOf(
                "Shadow requires the desktop PC helper (shadow-windows.exe). Run it on PC as Admin with your 10-digit build number.",
                "After jailbreaking, reconnect USB-OTG here for books, screensavers, and SSH."
            )
            else -> method.manualSteps
        }
    }

    suspend fun runExpressPreJailbreak(
        storage: KindleStorage?,
        profile: ExpressPreProfile,
        workDir: File,
        backupDir: File,
        stateFile: File,
        onProgress: ((percent: Int, currentFile: String) -> Unit)? = null,
        onLog: (String) -> Unit = {}
    ): ExpressPreResult {
        val method = profile.overrideMethodId
            ?.takeIf { it.isNotBlank() }
            ?.let { JailbreakCatalog.getMethodById(it) }
            ?: JailbreakCatalog.findMatchingJailbreaks(
                modelId = profile.modelId,
                firmware = profile.firmware,
                isRegistered = profile.isRegistered,
                hasAds = profile.hasAds
            ).recommended
            ?: throw IllegalStateException("Could not match a compatible jailbreak. Confirm Model & Firmware first.")

        onLog("[Auto-Pilot] Selected method: ${method.name}")

        if (storage != null) {
            onLog("[Auto-Pilot] Cleaning any stray Amazon update files...")
            val stray = StorageOps.cleanStrayUpdates(storage)
            if (stray.isNotEmpty()) {
                onLog("[Auto-Pilot] Removed stray update file(s): ${stray.joinToString(", ")}")
            }

            val needsFiller = !profile.skipFiller && method.id !in setOf("shadow", "springbreak")
            if (needsFiller) {
                val (free, _) = storage.getFreeAndTotalBytes()
                if (free > 0L) {
                    onLog("[Auto-Pilot] Filling storage (leaving 60 MB free) to block Amazon OTAs...")
                    StorageOps.fillKindleStorage(storage, reserveMb = 60, workDir = workDir) { pct, file, _, _ ->
                        onProgress?.invoke(pct, file)
                    }
                    DeviceVault.updateDeviceState(stateFile, profile.serial) {
                        it.copy(fillerActive = true, lastMethodId = method.id, lastFirmware = profile.firmware)
                    }
                } else {
                    onLog("[Auto-Pilot] Skipping auto-filler because this transport did not report free space.")
                    DeviceVault.updateDeviceState(stateFile, profile.serial) {
                        it.copy(lastMethodId = method.id, lastFirmware = profile.firmware)
                    }
                }
            } else {
                DeviceVault.updateDeviceState(stateFile, profile.serial) {
                    it.copy(lastMethodId = method.id, lastFirmware = profile.firmware)
                }
            }

            when (method.automationType) {
                "usb-adbreak" -> AdBreakHelper.runAutomatedAdBreak(
                    storage = storage,
                    workDir = workDir,
                    backupDir = backupDir,
                    serial = profile.serial,
                    onLog = onLog
                )
                "usb-payload" -> PostJailbreak.installUsbJailbreakPayload(
                    method = method,
                    storage = storage,
                    workDir = workDir,
                    onLog = onLog
                )
                "external-helper" -> onLog("[Auto-Pilot] ${method.name} uses a PC helper binary — follow the minimal steps shown.")
            }
        } else {
            DeviceVault.updateDeviceState(stateFile, profile.serial) {
                it.copy(lastMethodId = method.id, lastFirmware = profile.firmware)
            }
            if (method.automationType == "usb-payload" || method.automationType == "usb-adbreak") {
                onLog("[Auto-Pilot] No USB-OTG Kindle connected yet. Showing minimal steps — connect USB-OTG to copy payload files.")
            }
        }

        return ExpressPreResult(
            method = method,
            minimalSteps = buildMinimalManualActions(method)
        )
    }

    suspend fun runExpressPostJailbreak(
        storage: KindleStorage,
        options: ExpressPostOptions,
        workDir: File,
        backupDir: File,
        stateFile: File,
        onLog: (String) -> Unit = {}
    ): ExpressPostResult {
        val method = JailbreakCatalog.getMethodById(options.methodId)
        val isModernStack = method?.usesModernStack ?: true

        if (!options.serial.isNullOrBlank()) {
            val (_, devState) = DeviceVault.getDeviceState(stateFile, options.serial)
            if (devState.renameOtaRenamed && !isModernStack) {
                onLog("[Auto-Pilot] Reminder: renameotabin was previously enabled — run KUAL -> Rename OTA Binaries -> Restore before applying Hotfix.")
            }
        }

        onLog("[Auto-Pilot] Cleaning filler files & stray update bins...")
        StorageOps.cleanFillers(storage)
        StorageOps.cleanStrayUpdates(storage)
        DeviceVault.updateDeviceState(stateFile, options.serial) { it.copy(fillerActive = false) }

        val nextSteps = mutableListOf<String>()
        if (method?.id == "shadow") {
            HomebrewExtras.installShadowCleanupScriptlet(storage, workDir, onLog)
            nextSteps.add("Open \"cleanup-shadow-dirs\" from your Kindle library once to remove empty Shadow folders.")
        }

        if (!isModernStack) {
            onLog("[Auto-Pilot] Installing Universal Hotfix...")
            PostJailbreak.installUniversalHotfix(storage, workDir, backupDir, options.serial, onLog)

            onLog("[Auto-Pilot] Installing KUAL + MRPI...")
            PostJailbreak.installKualAndMrpi(storage, options.firmware, workDir, onLog)

            onLog("[Auto-Pilot] Installing OTA Blocker...")
            val ota = PostJailbreak.installOtaBlocker(storage, options.firmware, workDir, onLog)
            if (ota.method == "renameotabin") {
                DeviceVault.updateDeviceState(stateFile, options.serial) { it.copy(renameOtaInstalled = true) }
            }

            nextSteps.addAll(
                listOf(
                    "Open Settings -> Three Dots -> Update Your Kindle (installs Hotfix), then run the Hotfix booklet.",
                    "In the Kindle search bar, type: ;log mrpi",
                    "Open KUAL -> Rename OTA Binaries -> Rename (blocks future Amazon updates)."
                )
            )
        } else {
            onLog("[Auto-Pilot] Modern hdnext break detected — Hotfix, KPM, and OTA blocking are already handled automatically.")
        }

        if (options.installKoreader) {
            onLog("[Auto-Pilot] Installing KOReader...")
            PostJailbreak.installKoreaderUsb(storage, options.firmware, workDir, onLog)
            if (isModernStack) {
                nextSteps.add("You can also manage/update KOReader anytime via Wi-Fi with: ;kpm update  then  ;kpm install koreader")
            }
        }

        return ExpressPostResult(
            isModernStack = isModernStack,
            nextManualSteps = nextSteps
        )
    }
}
