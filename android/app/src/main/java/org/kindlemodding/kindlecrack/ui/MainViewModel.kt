package org.kindlemodding.kindlecrack.ui

import android.app.Application
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.hardware.usb.UsbDevice
import android.net.Uri
import android.provider.OpenableColumns
import androidx.core.content.FileProvider
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.kindlemodding.kindlecrack.BuildConfig
import org.kindlemodding.kindlecrack.core.catalog.JailbreakCatalog
import org.kindlemodding.kindlecrack.core.catalog.ModelsCatalog
import org.kindlemodding.kindlecrack.core.catalog.OfficialSync
import org.kindlemodding.kindlecrack.core.model.AppUpdateInfo
import org.kindlemodding.kindlecrack.core.model.BackupEntry
import org.kindlemodding.kindlecrack.core.model.BinInspectResult
import org.kindlemodding.kindlecrack.core.model.ConnectionMode
import org.kindlemodding.kindlecrack.core.model.DetectedKindle
import org.kindlemodding.kindlecrack.core.model.FirmwareEvaluationResult
import org.kindlemodding.kindlecrack.core.model.HelperServerInfo
import org.kindlemodding.kindlecrack.core.model.HomebrewItem
import org.kindlemodding.kindlecrack.core.model.JailbreakMatchResult
import org.kindlemodding.kindlecrack.core.model.JailbreakMethod
import org.kindlemodding.kindlecrack.core.model.KindleModel
import org.kindlemodding.kindlecrack.core.model.KindleProfile
import org.kindlemodding.kindlecrack.core.model.KoreaderPreset
import org.kindlemodding.kindlecrack.core.model.LogEntry
import org.kindlemodding.kindlecrack.core.model.LogLevel
import org.kindlemodding.kindlecrack.core.model.ProgressState
import org.kindlemodding.kindlecrack.core.model.RecoveryGuide
import org.kindlemodding.kindlecrack.core.model.SshConfig
import org.kindlemodding.kindlecrack.core.network.LocalHelperServer
import org.kindlemodding.kindlecrack.core.network.SelfUpdater
import org.kindlemodding.kindlecrack.core.network.SshBridge
import org.kindlemodding.kindlecrack.core.ops.AdBreakHelper
import org.kindlemodding.kindlecrack.core.ops.AutoPilot
import org.kindlemodding.kindlecrack.core.ops.BinInspector
import org.kindlemodding.kindlecrack.core.ops.HomebrewExtras
import org.kindlemodding.kindlecrack.core.ops.MediaAndBooks
import org.kindlemodding.kindlecrack.core.ops.PostJailbreak
import org.kindlemodding.kindlecrack.core.ops.RecoveryCatalog
import org.kindlemodding.kindlecrack.core.ops.StorageOps
import org.kindlemodding.kindlecrack.core.transport.KindleStorage
import org.kindlemodding.kindlecrack.core.transport.MtpKindleStorage
import org.kindlemodding.kindlecrack.core.transport.SafKindleStorage
import org.kindlemodding.kindlecrack.core.transport.UsbKindleDetector
import org.kindlemodding.kindlecrack.core.vault.DeviceVault
import java.io.File
import java.time.LocalTime
import java.time.format.DateTimeFormatter

data class ConfirmDialogState(
    val title: String,
    val message: String,
    val confirmLabel: String,
    val onConfirm: () -> Unit
)

data class KindleCrackUiState(
    val einkTheme: Boolean = false,
    val busy: Boolean = false,
    val canCancelActiveJob: Boolean = false,
    val progress: ProgressState = ProgressState(),
    val detection: DetectedKindle = DetectedKindle(),
    val models: List<KindleModel> = emptyList(),
    val methods: List<JailbreakMethod> = emptyList(),
    val lastSyncedAt: String? = null,
    val syncingCatalog: Boolean = false,
    val serialInput: String = "",
    val serialModelHint: String = "Model: Not identified yet",
    val selectedModelId: String = "",
    val firmwareInput: String = "",
    val isRegistered: Boolean = true,
    val hasAds: Boolean = false,
    val includeKoreader: Boolean = true,
    val autoResumePostJb: Boolean = false,
    val autoResumePending: Boolean = false,
    val expressOverrideMethodId: String = "",
    val expressSummary: String = "Connect your Kindle via USB-OTG (or pick folder), enter firmware, and tap 1-Click Pre-Jailbreak & Prep.",
    val expressMinimalSteps: List<String> = listOf(
        "Connect your Kindle over USB-OTG and confirm your firmware version.",
        "Tap 1-Click Pre-Jailbreak & Prep — KindleCrack cleans stray OTAs, fills storage, stages payloads, and prepares steps.",
        "Perform the displayed Kindle taps, then reconnect USB-OTG for 1-Click Post-Jailbreak Bundle."
    ),
    val expressBrowserUrl: String? = null,
    val qrBitmap: Bitmap? = null,
    val helperServer: HelperServerInfo = HelperServerInfo(),
    val matchResult: JailbreakMatchResult? = null,
    val selectedMethodId: String = "",
    val reserveMb: Float = 60f,
    val strayStatus: String = "Connect a Kindle to scan.",
    val homebrewCatalog: List<HomebrewItem> = HomebrewExtras.HOMEBREW_CATALOG,
    val selectedHomebrewId: String = HomebrewExtras.HOMEBREW_CATALOG.first().id,
    val backups: List<BackupEntry> = emptyList(),
    val selectedBackupPath: String = "",
    val otaRenamedActive: Boolean = false,
    val quickBinVerifyText: String = "No .bin verified yet.",
    val scriptletName: String = "",
    val scriptletBody: String = "",
    val scriptletUseFbink: Boolean = true,
    val koreaderPresets: List<KoreaderPreset> = HomebrewExtras.KOREADER_PRESETS,
    val selectedKoreaderPresetId: String = HomebrewExtras.KOREADER_PRESETS.first().id,
    val kosyncUrl: String = "",
    val screensaverResolutionHint: String = "1072×1448 grayscale PNG",
    val sshHost: String = "192.168.15.244",
    val sshUser: String = "root",
    val sshPassword: String = "",
    val sshOutput: String = "Not connected yet.",
    val lastInspectedBin: BinInspectResult? = null,
    val binInspectText: String = "Select a .bin file to inspect.",
    val fwLookupModelId: String = "PW5",
    val fwLookupCurrent: String = "",
    val fwLookupTarget: String = "",
    val fwLookupResult: FirmwareEvaluationResult? = null,
    val recoveryGuides: List<RecoveryGuide> = RecoveryCatalog.RECOVERY_GUIDES,
    val selectedRecoveryId: String = RecoveryCatalog.RECOVERY_GUIDES.first().id,
    val profiles: List<KindleProfile> = emptyList(),
    val selectedProfileSerial: String = "",
    val profileNickname: String = "",
    val profileNotes: String = "",
    val appUpdateInfo: AppUpdateInfo? = null,
    val appUpdateStatus: String = "Version v${BuildConfig.VERSION_NAME} (not checked yet).",
    val logs: List<LogEntry> = emptyList(),
    val confirmDialog: ConfirmDialogState? = null,
    val shareDiagnosticsUri: Uri? = null,
    val toastMessage: String? = null
)

class MainViewModel(application: Application) : AndroidViewModel(application) {
    private val appContext = application.applicationContext
    private val prefs = appContext.getSharedPreferences("kindlecrack_prefs", Context.MODE_PRIVATE)
    private val workspaceDir = File(appContext.filesDir, "workspace").apply { mkdirs() }
    private val backupDir = File(workspaceDir, "backups").apply { mkdirs() }
    private val syncDir = File(workspaceDir, "official-sync").apply { mkdirs() }
    private val stateFile = File(workspaceDir, "device-state.json")
    private val profilesFile = File(workspaceDir, "device-profiles.json")
    private val cacheDir = File(workspaceDir, "cache").apply { mkdirs() }

    private val _uiState = MutableStateFlow(
        KindleCrackUiState(einkTheme = prefs.getBoolean("eink_theme", false))
    )
    val uiState: StateFlow<KindleCrackUiState> = _uiState.asStateFlow()

    @Volatile
    private var activeStorage: KindleStorage? = null
    private var activeJob: Job? = null
    private var autoResumeWasDisconnected = false

    private val timeFmt = DateTimeFormatter.ofPattern("HH:mm:ss")

    private val usbDetector = UsbKindleDetector(
        context = appContext,
        onUsbStateChanged = { refreshConnection() },
        onPermissionResult = { device, granted ->
            if (granted) {
                log(LogLevel.SUCCESS, "USB permission granted for ${device.productName ?: "Kindle"}.")
                openMtpIfApplicable(device)
            } else {
                log(LogLevel.WARN, "USB permission denied.")
            }
        }
    )

    init {
        loadInitialCatalogs()
        refreshBackupsList()
        refreshProfilesList()
        usbDetector.register()
        restorePersistedSafUri()
        refreshConnection()
        syncOfficialCatalog(quiet = true)
        checkAppUpdate(quiet = true)
    }

    override fun onCleared() {
        usbDetector.unregister()
        runCatching { activeStorage?.close() }
        LocalHelperServer.stop()
        super.onCleared()
    }

    private fun loadInitialCatalogs() {
        runCatching {
            val kindlesJson = appContext.assets.open("official-kindles.json").bufferedReader().use { it.readText() }
            ModelsCatalog.loadFromJsonString(kindlesJson)
            val jbJson = appContext.assets.open("official-jailbreaks.json").bufferedReader().use { it.readText() }
            JailbreakCatalog.loadFromJsonString(jbJson)
        }.onFailure { err ->
            log(LogLevel.ERROR, "Failed to load bundled catalog: ${err.message}")
        }

        val cached = OfficialSync.loadCachedOfficialCatalog(syncDir)
        if (cached != null) {
            ModelsCatalog.setKindlesCatalog(cached.kindles)
            JailbreakCatalog.setJailbreaksCatalog(cached.jailbreaks)
            _uiState.update { it.copy(lastSyncedAt = cached.syncedAt) }
        }

        val models = ModelsCatalog.getModelsList()
        val methods = JailbreakCatalog.getAllMethods()
        val defaultModel = models.find { it.id == "PW5" }?.id ?: models.firstOrNull()?.id.orEmpty()
        val defaultMethod = methods.firstOrNull()?.id.orEmpty()
        _uiState.update {
            it.copy(
                models = models,
                methods = methods,
                fwLookupModelId = defaultModel,
                selectedMethodId = defaultMethod
            )
        }
        updateScreensaverHint()
    }

    private fun restorePersistedSafUri() {
        val uriStr = prefs.getString("saf_tree_uri", null) ?: return
        runCatching {
            val uri = Uri.parse(uriStr)
            val persisted = appContext.contentResolver.persistedUriPermissions.any { it.uri == uri && it.isWritePermission }
            if (persisted) {
                val saf = SafKindleStorage(appContext, uri)
                activeStorage = saf
                log(LogLevel.INFO, "Restored Kindle folder access: ${saf.displayName}")
            }
        }
    }

    fun onSafTreeSelected(uri: Uri) {
        viewModelScope.launch(Dispatchers.IO) {
            runCatching {
                val takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                appContext.contentResolver.takePersistableUriPermission(uri, takeFlags)
                prefs.edit().putString("saf_tree_uri", uri.toString()).apply()
                activeStorage?.close()
                val saf = SafKindleStorage(appContext, uri)
                activeStorage = saf
                log(LogLevel.SUCCESS, "Selected Kindle folder: ${saf.displayName}")
                refreshConnection()
            }.onFailure { err ->
                log(LogLevel.ERROR, "Could not open folder: ${err.message}")
            }
        }
    }

    fun connectOrRequestUsb() {
        val candidate = usbDetector.findConnectedKindle()
        if (candidate == null) {
            log(LogLevel.WARN, "No Amazon Kindle (VID 0x1949) detected over USB-OTG. Check cable/OTG adapter.")
            return
        }
        if (!candidate.hasPermission) {
            log(LogLevel.INFO, "Requesting USB permission for Kindle...")
            usbDetector.requestPermission(candidate.device)
        } else {
            openMtpIfApplicable(candidate.device)
        }
    }

    private fun openMtpIfApplicable(device: UsbDevice) {
        viewModelScope.launch(Dispatchers.IO) {
            if (!usbDetector.isMtpDevice(device)) {
                log(LogLevel.INFO, "Mass Storage Kindle detected — tap \"Folder\" to select the Kindle root drive via Storage Access Framework.")
                refreshConnection()
                return@launch
            }
            runCatching {
                activeStorage?.close()
                val mtp = MtpKindleStorage(usbDetector.usbManager, device, cacheDir)
                activeStorage = mtp
                log(LogLevel.SUCCESS, "Opened native MTP session: ${mtp.displayName}")
                refreshConnection()
            }.onFailure { err ->
                log(LogLevel.ERROR, err.message ?: "Failed to open MTP Kindle.")
                refreshConnection()
            }
        }
    }

    fun refreshConnection() {
        viewModelScope.launch(Dispatchers.IO) {
            val usb = usbDetector.findConnectedKindle()
            val storage = activeStorage

            if (storage != null) {
                val (free, total) = runCatching { storage.getFreeAndTotalBytes() }.getOrDefault(0L to 0L)
                val fsInfo = runCatching { storage.inspectFilesystem() }.getOrNull()
                val (fw, rawFw) = runCatching { storage.readVersionFile() }.getOrDefault(null to null)

                val detected = DetectedKindle(
                    mode = storage.mode,
                    displayName = storage.displayName,
                    serial = usb?.serial ?: _uiState.value.serialInput.ifBlank { null },
                    model = usb?.model ?: _uiState.value.serialInput.takeIf { it.length >= 4 }?.let { ModelsCatalog.identifyModelBySerial(it) },
                    firmware = fw,
                    rawVersionText = rawFw,
                    totalBytes = total,
                    freeBytes = free,
                    fsInfo = fsInfo,
                    hasUsbDevice = usb != null,
                    hasUsbPermission = usb?.hasPermission ?: false,
                    usbVendorId = usb?.device?.vendorId,
                    usbProductId = usb?.device?.productId,
                    isMtpInterface = usb?.isMtpInterface ?: (storage.mode == ConnectionMode.MTP)
                )

                val stray = fsInfo?.strayUpdateFiles ?: emptyList()
                val strayText = if (stray.isNotEmpty()) {
                    "Found stray update file(s): ${stray.joinToString(", ")}"
                } else {
                    "No stray Amazon update files detected on Kindle root."
                }

                _uiState.update { s ->
                    val nextSerial = if (s.serialInput.isBlank() && !detected.serial.isNullOrBlank()) detected.serial else s.serialInput
                    val nextFw = if (s.firmwareInput.isBlank() && !detected.firmware.isNullOrBlank()) detected.firmware else s.firmwareInput
                    val nextModelId = if (s.selectedModelId.isBlank() && detected.model != null) detected.model.id else s.selectedModelId
                    s.copy(
                        detection = detected,
                        strayStatus = strayText,
                        serialInput = nextSerial,
                        firmwareInput = nextFw,
                        selectedModelId = nextModelId
                    )
                }
                if (_uiState.value.serialInput.isNotBlank()) {
                    updateSerialHint(_uiState.value.serialInput)
                    loadDeviceVaultState(_uiState.value.serialInput)
                }
                updateScreensaverHint()

                if (_uiState.value.autoResumePending && autoResumeWasDisconnected && !_uiState.value.busy) {
                    _uiState.update { it.copy(autoResumePending = false) }
                    autoResumeWasDisconnected = false
                    log(LogLevel.INFO, "[Auto-Pilot] Kindle reconnected! Auto-running Post-Jailbreak bundle...")
                    runExpressPost()
                }
            } else {
                val detected = DetectedKindle(
                    mode = ConnectionMode.DISCONNECTED,
                    displayName = usb?.device?.productName ?: "",
                    serial = usb?.serial,
                    model = usb?.model,
                    hasUsbDevice = usb != null,
                    hasUsbPermission = usb?.hasPermission ?: false,
                    usbVendorId = usb?.device?.vendorId,
                    usbProductId = usb?.device?.productId,
                    isMtpInterface = usb?.isMtpInterface ?: false
                )
                if (_uiState.value.autoResumePending && usb == null) {
                    autoResumeWasDisconnected = true
                }
                _uiState.update { s ->
                    val nextSerial = if (s.serialInput.isBlank() && !detected.serial.isNullOrBlank()) detected.serial else s.serialInput
                    s.copy(
                        detection = detected,
                        serialInput = nextSerial,
                        strayStatus = if (usb != null) "Grant USB access or pick Kindle folder to scan." else "Connect a Kindle to scan."
                    )
                }
                if (_uiState.value.serialInput.isNotBlank()) {
                    updateSerialHint(_uiState.value.serialInput)
                }
            }
        }
    }

    fun toggleEinkTheme() {
        val next = !_uiState.value.einkTheme
        prefs.edit().putBoolean("eink_theme", next).apply()
        _uiState.update { it.copy(einkTheme = next) }
    }

    fun log(level: LogLevel, message: String) {
        val ts = LocalTime.now().format(timeFmt)
        _uiState.update { s ->
            val updated = (s.logs + LogEntry(ts, level, message)).takeLast(500)
            s.copy(logs = updated)
        }
    }

    fun clearLogs() = _uiState.update { it.copy(logs = emptyList()) }
    fun clearToast() = _uiState.update { it.copy(toastMessage = null) }
    fun clearShareDiagnosticsUri() = _uiState.update { it.copy(shareDiagnosticsUri = null) }
    fun dismissConfirmDialog() = _uiState.update { it.copy(confirmDialog = null) }

    fun copyToClipboard(text: String) {
        val cm = appContext.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("KindleCrack", text))
        _uiState.update { it.copy(toastMessage = "Copied: $text") }
        log(LogLevel.INFO, "Copied to clipboard: $text")
    }

    private fun updateSerialHint(serial: String) {
        val clean = serial.trim()
        if (clean.length < 4) {
            _uiState.update { it.copy(serialModelHint = "Model: Enter at least 4 characters") }
            return
        }
        val model = ModelsCatalog.identifyModelBySerial(clean)
        if (model != null) {
            _uiState.update { s ->
                s.copy(
                    serialModelHint = "Detected: ${model.id} — ${model.name} (${model.arch})",
                    selectedModelId = s.selectedModelId.ifBlank { model.id },
                    fwLookupModelId = model.id
                )
            }
        } else {
            _uiState.update { it.copy(serialModelHint = "Serial prefix not found — pick Model Override if known.") }
        }
    }

    private fun getActiveModelId(): String {
        return _uiState.value.selectedModelId.ifBlank {
            _uiState.value.detection.model?.id ?: "PW4"
        }
    }

    private fun updateScreensaverHint() {
        val modelId = getActiveModelId()
        val (w, h) = MediaAndBooks.getScreenResolutionForModel(modelId)
        _uiState.update { it.copy(screensaverResolutionHint = "${w}×${h} grayscale PNG for $modelId (linkss & koreader)") }
    }

    fun onSerialChanged(value: String) {
        _uiState.update { it.copy(serialInput = value) }
        updateSerialHint(value)
        updateScreensaverHint()
        if (value.trim().length >= 6) {
            loadDeviceVaultState(value.trim())
        }
    }

    fun onModelSelected(modelId: String) {
        _uiState.update { it.copy(selectedModelId = modelId) }
        updateScreensaverHint()
    }

    fun onFirmwareChanged(value: String) = _uiState.update { it.copy(firmwareInput = value) }
    fun onRegisteredChanged(value: Boolean) = _uiState.update { it.copy(isRegistered = value) }
    fun onAdsChanged(value: Boolean) = _uiState.update { it.copy(hasAds = value) }
    fun onIncludeKoreaderChanged(value: Boolean) = _uiState.update { it.copy(includeKoreader = value) }
    fun onAutoResumeChanged(value: Boolean) = _uiState.update { it.copy(autoResumePostJb = value) }
    fun onExpressOverrideChanged(id: String) = _uiState.update { it.copy(expressOverrideMethodId = id) }
    fun onReserveMbChanged(mb: Float) = _uiState.update { it.copy(reserveMb = mb) }
    fun onHomebrewSelected(id: String) = _uiState.update { it.copy(selectedHomebrewId = id) }
    fun onBackupSelected(path: String) = _uiState.update { it.copy(selectedBackupPath = path) }
    fun onScriptletNameChanged(v: String) = _uiState.update { it.copy(scriptletName = v) }
    fun onScriptletBodyChanged(v: String) = _uiState.update { it.copy(scriptletBody = v) }
    fun onScriptletFbinkChanged(v: Boolean) = _uiState.update { it.copy(scriptletUseFbink = v) }
    fun onKoreaderPresetSelected(id: String) = _uiState.update { it.copy(selectedKoreaderPresetId = id) }
    fun onKosyncUrlChanged(v: String) = _uiState.update { it.copy(kosyncUrl = v) }
    fun onSshHostChanged(v: String) = _uiState.update { it.copy(sshHost = v) }
    fun onSshUserChanged(v: String) = _uiState.update { it.copy(sshUser = v) }
    fun onSshPasswordChanged(v: String) = _uiState.update { it.copy(sshPassword = v) }
    fun onFwLookupModelChanged(id: String) = _uiState.update { it.copy(fwLookupModelId = id) }
    fun onFwLookupCurrentChanged(v: String) = _uiState.update { it.copy(fwLookupCurrent = v) }
    fun onFwLookupTargetChanged(v: String) = _uiState.update { it.copy(fwLookupTarget = v) }
    fun onRecoverySelected(id: String) = _uiState.update { it.copy(selectedRecoveryId = id) }
    fun onProfileSelected(serial: String) = _uiState.update { it.copy(selectedProfileSerial = serial) }
    fun onProfileNicknameChanged(v: String) = _uiState.update { it.copy(profileNickname = v) }
    fun onProfileNotesChanged(v: String) = _uiState.update { it.copy(profileNotes = v) }

    fun onOtaRenamedChanged(checked: Boolean) {
        _uiState.update { it.copy(otaRenamedActive = checked) }
        val serial = _uiState.value.serialInput.trim()
        DeviceVault.updateDeviceState(stateFile, serial) { it.copy(renameOtaRenamed = checked) }
    }

    private fun loadDeviceVaultState(serial: String) {
        val (_, devState) = DeviceVault.getDeviceState(stateFile, serial)
        _uiState.update { it.copy(otaRenamedActive = devState.renameOtaRenamed) }
    }

    private fun runBusy(cancellable: Boolean = false, block: suspend () -> Unit) {
        if (_uiState.value.busy) return
        activeJob = viewModelScope.launch {
            _uiState.update { it.copy(busy = true, canCancelActiveJob = cancellable) }
            try {
                block()
            } catch (_: CancellationException) {
                log(LogLevel.WARN, "Operation cancelled.")
            } catch (err: Throwable) {
                log(LogLevel.ERROR, err.message ?: "Unexpected error.")
            } finally {
                _uiState.update { it.copy(busy = false, canCancelActiveJob = false) }
                activeJob = null
                refreshConnection()
            }
        }
    }

    fun cancelActiveJob() {
        activeJob?.cancel()
        log(LogLevel.WARN, "Cancelling current task...")
    }

    private fun requireStorage(): KindleStorage {
        return activeStorage ?: throw IllegalStateException("Connect your Kindle via USB-OTG (or pick Kindle folder) first.")
    }

    // --- Catalog Sync & Guide Fetching ---

    fun syncOfficialCatalog(quiet: Boolean = false) {
        viewModelScope.launch(Dispatchers.IO) {
            _uiState.update { it.copy(syncingCatalog = true) }
            try {
                if (!quiet) log(LogLevel.INFO, "Syncing latest breaks & models from KindleModding/kindlemodding.github.io...")
                val res = OfficialSync.syncOfficialCatalog(syncDir)
                ModelsCatalog.setKindlesCatalog(res.kindles)
                JailbreakCatalog.setJailbreaksCatalog(res.jailbreaks)
                val models = ModelsCatalog.getModelsList()
                val methods = JailbreakCatalog.getAllMethods()
                _uiState.update {
                    it.copy(
                        models = models,
                        methods = methods,
                        lastSyncedAt = res.syncedAt
                    )
                }
                if (!quiet) log(LogLevel.SUCCESS, "Synced ${methods.size} breaks and ${models.size} models.")
                if (_uiState.value.selectedMethodId.isNotBlank()) {
                    fetchGuideForMethod(_uiState.value.selectedMethodId)
                }
                if (_uiState.value.firmwareInput.isNotBlank()) {
                    runMatchWizard()
                }
            } catch (err: Throwable) {
                if (!quiet) log(LogLevel.WARN, "Could not sync official repo (using cached/bundled): ${err.message}")
            } finally {
                _uiState.update { it.copy(syncingCatalog = false) }
            }
        }
    }

    fun onMethodSelected(methodId: String) {
        _uiState.update { it.copy(selectedMethodId = methodId) }
        fetchGuideForMethod(methodId)
    }

    private fun fetchGuideForMethod(methodId: String) {
        viewModelScope.launch(Dispatchers.IO) {
            val method = JailbreakCatalog.getMethodById(methodId) ?: return@launch
            runCatching {
                val guide = OfficialSync.fetchOfficialMethodGuide(method) ?: return@runCatching
                JailbreakCatalog.applySyncedMethodGuide(methodId, guide)
                _uiState.update { it.copy(methods = JailbreakCatalog.getAllMethods()) }
                log(LogLevel.INFO, "Updated live steps & screenshots for ${method.name}.")
            }
        }
    }

    fun runMatchWizard() {
        val s = _uiState.value
        val modelId = s.selectedModelId.ifBlank {
            ModelsCatalog.identifyModelBySerial(s.serialInput)?.id
        }
        val res = JailbreakCatalog.findMatchingJailbreaks(
            modelId = modelId,
            firmware = s.firmwareInput,
            isRegistered = s.isRegistered,
            hasAds = s.hasAds
        )
        _uiState.update {
            it.copy(
                matchResult = res,
                selectedMethodId = res.recommended?.id ?: it.selectedMethodId
            )
        }
        res.recommended?.let { fetchGuideForMethod(it.id) }
    }

    // --- Express 1-Click + Helper Server ---

    private suspend fun updateExpressOutput(summary: String, steps: List<String>, browserUrl: String?) {
        val qr = browserUrl?.let { url ->
            withContext(Dispatchers.Default) {
                runCatching { LocalHelperServer.generateQrBitmap(url, 420) }.getOrNull()
            }
        }
        _uiState.update {
            it.copy(
                expressSummary = summary,
                expressMinimalSteps = steps,
                expressBrowserUrl = browserUrl,
                qrBitmap = qr ?: if (it.helperServer.running) it.qrBitmap else null
            )
        }
    }

    fun runExpressPre() = runBusy(cancellable = true) {
        val s = _uiState.value
        val modelId = s.selectedModelId.ifBlank { ModelsCatalog.identifyModelBySerial(s.serialInput)?.id }
        val res = AutoPilot.runExpressPreJailbreak(
            storage = activeStorage,
            profile = AutoPilot.ExpressPreProfile(
                serial = s.serialInput.ifBlank { null },
                modelId = modelId,
                firmware = s.firmwareInput.ifBlank { null },
                isRegistered = s.isRegistered,
                hasAds = s.hasAds,
                overrideMethodId = s.expressOverrideMethodId.ifBlank { null }
            ),
            workDir = workspaceDir,
            backupDir = backupDir,
            stateFile = stateFile,
            onProgress = { pct, file ->
                _uiState.update { it.copy(progress = ProgressState(true, pct, file, pct >= 100)) }
            },
            onLog = { log(LogLevel.INFO, it) }
        )

        _uiState.update {
            it.copy(
                selectedMethodId = res.method.id,
                autoResumePending = s.autoResumePostJb,
                progress = if (it.progress.visible) it.progress.copy(percent = 100, done = true) else it.progress
            )
        }
        if (s.autoResumePostJb) {
            autoResumeWasDisconnected = false
            log(LogLevel.INFO, "[Auto-Pilot] Auto-Resume armed — will run Post-JB when Kindle reconnects.")
        }
        val url = Regex("https?://[^\\s)]+", RegexOption.IGNORE_CASE).find(res.minimalSteps.joinToString(" "))?.value
        updateExpressOutput(
            "Ready with ${res.method.name}. Follow these minimal steps on your Kindle:",
            res.minimalSteps,
            url
        )
    }

    fun runExpressPost() = runBusy {
        val storage = requireStorage()
        val s = _uiState.value
        val res = AutoPilot.runExpressPostJailbreak(
            storage = storage,
            options = AutoPilot.ExpressPostOptions(
                serial = s.serialInput.ifBlank { null },
                firmware = s.firmwareInput.ifBlank { null },
                methodId = s.expressOverrideMethodId.ifBlank { s.selectedMethodId },
                installKoreader = s.includeKoreader
            ),
            workDir = workspaceDir,
            backupDir = backupDir,
            stateFile = stateFile,
            onLog = { log(LogLevel.INFO, it) }
        )
        val summary = if (res.isModernStack) {
            "Post-Jailbreak cleanup & setup finished!"
        } else {
            "Hotfix, KUAL/MRPI, OTA Blocker, and selected packages copied!"
        }
        val steps = res.nextManualSteps.ifEmpty { listOf("All automated steps complete — enjoy your modded Kindle!") }
        updateExpressOutput(summary, steps, null)
    }

    fun toggleHelperServer() {
        viewModelScope.launch(Dispatchers.IO) {
            if (!_uiState.value.helperServer.running) {
                val info = LocalHelperServer.start(cacheDir)
                val qr = runCatching { LocalHelperServer.generateQrBitmap(info.url, 420) }.getOrNull()
                _uiState.update {
                    it.copy(
                        helperServer = info,
                        qrBitmap = qr ?: it.qrBitmap,
                        expressBrowserUrl = info.url
                    )
                }
                log(LogLevel.SUCCESS, "Local Kindle helper server running at ${info.url}")
            } else {
                LocalHelperServer.stop()
                _uiState.update { it.copy(helperServer = HelperServerInfo(running = false)) }
                log(LogLevel.INFO, "Stopped local Kindle helper server.")
            }
        }
    }

    // --- Step 2/3/4 USB Actions ---

    fun cleanStrayUpdates() = runBusy {
        val removed = StorageOps.cleanStrayUpdates(requireStorage())
        if (removed.isNotEmpty()) {
            log(LogLevel.SUCCESS, "Removed stray update file(s): ${removed.joinToString(", ")}")
        } else {
            log(LogLevel.INFO, "No stray update files found.")
        }
    }

    fun fillStorage() = runBusy(cancellable = true) {
        val reserve = _uiState.value.reserveMb.toInt()
        log(LogLevel.INFO, "Starting OTA-blocker storage fill (leaving $reserve MB free)...")
        val res = StorageOps.fillKindleStorage(
            storage = requireStorage(),
            reserveMb = reserve,
            workDir = workspaceDir
        ) { pct, file, _, _ ->
            _uiState.update { it.copy(progress = ProgressState(true, pct, file, false)) }
        }
        _uiState.update { it.copy(progress = ProgressState(true, 100, "", true)) }
        log(LogLevel.SUCCESS, res.message)
    }

    fun cleanFillers() = runBusy {
        val res = StorageOps.cleanFillers(requireStorage())
        val mb = res.freedBytes / (1024L * 1024L)
        log(LogLevel.SUCCESS, "Removed ${res.removed.size} filler file(s), freed $mb MB.")
    }

    fun runSelectedJailbreak() = runBusy {
        val method = JailbreakCatalog.getMethodById(_uiState.value.selectedMethodId)
            ?: throw IllegalStateException("Select a jailbreak method first.")
        val storage = requireStorage()
        if (method.automationType == "usb-adbreak") {
            val res = AdBreakHelper.runAutomatedAdBreak(
                storage = storage,
                workDir = workspaceDir,
                backupDir = backupDir,
                serial = _uiState.value.serialInput.ifBlank { null },
                onLog = { log(LogLevel.INFO, it) }
            )
            log(LogLevel.SUCCESS, "AdBreak ${res.tag} ready! Replaced ${res.replacedCount} details.html file(s).")
            refreshBackupsList()
        } else {
            val res = PostJailbreak.installUsbJailbreakPayload(
                method = method,
                storage = storage,
                workDir = workspaceDir,
                onLog = { log(LogLevel.INFO, it) }
            )
            log(LogLevel.SUCCESS, "${method.name} (${res.tag}) copied to Kindle!")
        }
    }

    fun installHotfix() = runBusy {
        if (_uiState.value.otaRenamedActive) {
            log(LogLevel.WARN, "Reminder: renameotabin is active! Run KUAL -> Rename OTA Binaries -> Restore before Hotfix.")
        }
        val res = PostJailbreak.installUniversalHotfix(
            storage = requireStorage(),
            workDir = workspaceDir,
            backupDir = backupDir,
            serial = _uiState.value.serialInput.ifBlank { null },
            onLog = { log(LogLevel.INFO, it) }
        )
        log(LogLevel.SUCCESS, "Hotfix ${res.tag} ready on Kindle.")
        refreshBackupsList()
    }

    fun installKualMrpi() = runBusy {
        val res = PostJailbreak.installKualAndMrpi(
            storage = requireStorage(),
            firmware = _uiState.value.firmwareInput,
            workDir = workspaceDir,
            onLog = { log(LogLevel.INFO, it) }
        )
        log(LogLevel.SUCCESS, "KUAL + MRPI installed (${res.installedType}).")
    }

    fun installOtaBlocker() = runBusy {
        val res = PostJailbreak.installOtaBlocker(
            storage = requireStorage(),
            firmware = _uiState.value.firmwareInput,
            workDir = workspaceDir,
            onLog = { log(LogLevel.INFO, it) }
        )
        if (res.method == "renameotabin") {
            DeviceVault.updateDeviceState(stateFile, _uiState.value.serialInput) {
                it.copy(renameOtaInstalled = true)
            }
        }
        log(LogLevel.SUCCESS, "OTA blocker (${res.method}) applied.")
    }

    fun installKoreader() = runBusy {
        val res = PostJailbreak.installKoreaderUsb(
            storage = requireStorage(),
            firmware = _uiState.value.firmwareInput,
            workDir = workspaceDir,
            onLog = { log(LogLevel.INFO, it) }
        )
        log(LogLevel.SUCCESS, "KOReader ${res.tag} (${res.variant}) installed.")
    }

    // --- Homebrew, Vault & Profiles ---

    fun installSelectedHomebrew() = runBusy {
        val res = HomebrewExtras.installHomebrewItem(
            storage = requireStorage(),
            itemId = _uiState.value.selectedHomebrewId,
            workDir = workspaceDir,
            onLog = { log(LogLevel.INFO, it) }
        )
        log(LogLevel.SUCCESS, "Installed: $res")
    }

    fun createBackup() = runBusy {
        val (dir, backedUp) = DeviceVault.createKindleBackup(
            storage = requireStorage(),
            backupBaseDir = backupDir,
            serial = _uiState.value.serialInput.ifBlank { null }
        )
        DeviceVault.updateDeviceState(stateFile, _uiState.value.serialInput) {
            it.copy(lastBackupPath = dir.absolutePath)
        }
        log(LogLevel.SUCCESS, "Backup saved (${backedUp.joinToString(", ").ifBlank { "empty" }}).")
        refreshBackupsList()
    }

    fun requestRestoreBackup() {
        val path = _uiState.value.selectedBackupPath
        if (path.isBlank()) return
        val name = File(path).name
        _uiState.update {
            it.copy(
                confirmDialog = ConfirmDialogState(
                    title = "Restore Backup?",
                    message = "This will snapshot your current Kindle modding files and overwrite them with \"$name\".",
                    confirmLabel = "Restore",
                    onConfirm = {
                        dismissConfirmDialog()
                        runBusy {
                            val storage = requireStorage()
                            DeviceVault.autoSnapshotBeforeRiskyWrite(storage, backupDir, _uiState.value.serialInput.ifBlank { null }, "pre_restore")
                            val count = DeviceVault.restoreKindleBackup(File(path), storage)
                            log(LogLevel.SUCCESS, "Restored $count file(s) from $name.")
                            refreshBackupsList()
                        }
                    }
                )
            )
        }
    }

    private fun refreshBackupsList() {
        val manual = DeviceVault.listBackups(backupDir, isAutoSnapshot = false)
        val autos = DeviceVault.listBackups(File(backupDir, "auto-snapshots"), isAutoSnapshot = true)
        val combined = manual + autos
        _uiState.update { s ->
            val sel = s.selectedBackupPath.takeIf { p -> combined.any { it.path == p } }
                ?: combined.firstOrNull()?.path.orEmpty()
            s.copy(backups = combined, selectedBackupPath = sel)
        }
    }

    private fun refreshProfilesList() {
        val list = DeviceVault.listProfiles(profilesFile)
        _uiState.update { s ->
            val sel = s.selectedProfileSerial.takeIf { id -> list.any { it.serial == id } }
                ?: list.firstOrNull()?.serial.orEmpty()
            s.copy(profiles = list, selectedProfileSerial = sel)
        }
    }

    fun saveCurrentProfile() {
        val s = _uiState.value
        val serial = s.serialInput.trim()
        if (serial.isEmpty()) {
            log(LogLevel.WARN, "Enter or detect a Kindle Serial Number before saving a profile.")
            return
        }
        val saved = DeviceVault.saveProfile(
            profilesFile = profilesFile,
            serial = serial,
            nickname = s.profileNickname.ifBlank { serial },
            modelId = getActiveModelId(),
            firmware = s.firmwareInput.ifBlank { null },
            notes = s.profileNotes
        )
        log(LogLevel.SUCCESS, "Saved profile \"${saved.nickname}\" (${saved.serial}).")
        refreshProfilesList()
    }

    fun loadSelectedProfile() {
        val p = _uiState.value.profiles.find { it.serial == _uiState.value.selectedProfileSerial } ?: return
        _uiState.update {
            it.copy(
                serialInput = p.serial,
                firmwareInput = p.firmware ?: "",
                selectedModelId = p.modelId ?: "",
                profileNickname = p.nickname,
                profileNotes = p.notes
            )
        }
        updateSerialHint(p.serial)
        updateScreensaverHint()
        loadDeviceVaultState(p.serial)
        log(LogLevel.INFO, "Loaded profile \"${p.nickname}\".")
    }

    fun requestDeleteSelectedProfile() {
        val serial = _uiState.value.selectedProfileSerial
        if (serial.isBlank()) return
        val name = _uiState.value.profiles.find { it.serial == serial }?.nickname ?: serial
        _uiState.update {
            it.copy(
                confirmDialog = ConfirmDialogState(
                    title = "Delete Profile?",
                    message = "Delete saved profile \"$name\" ($serial)?",
                    confirmLabel = "Delete",
                    onConfirm = {
                        dismissConfirmDialog()
                        DeviceVault.deleteProfile(profilesFile, serial)
                        log(LogLevel.INFO, "Deleted profile \"$name\".")
                        refreshProfilesList()
                    }
                )
            )
        }
    }

    fun deployCustomScriptlet() = runBusy {
        val s = _uiState.value
        val fileName = HomebrewExtras.createCustomScriptlet(
            storage = requireStorage(),
            name = s.scriptletName,
            useFbink = s.scriptletUseFbink,
            scriptBody = s.scriptletBody
        )
        log(LogLevel.SUCCESS, "Scriptlet \"$fileName\" copied to Kindle documents/.")
    }

    fun exportDiagnostics() {
        viewModelScope.launch(Dispatchers.IO) {
            runCatching {
                val outFile = File(appContext.cacheDir, "KindleCrack-Diagnostics.zip")
                val (_, devState) = DeviceVault.getDeviceState(stateFile, _uiState.value.serialInput)
                DeviceVault.exportDiagnosticsBundle(
                    destZip = outFile,
                    appVersion = BuildConfig.VERSION_NAME,
                    detection = _uiState.value.detection,
                    deviceState = devState,
                    lastSyncedAt = _uiState.value.lastSyncedAt,
                    logs = _uiState.value.logs
                )
                val uri = FileProvider.getUriForFile(
                    appContext,
                    "${appContext.packageName}.fileprovider",
                    outFile
                )
                _uiState.update { it.copy(shareDiagnosticsUri = uri) }
                log(LogLevel.SUCCESS, "Diagnostics bundle ready to share.")
            }.onFailure { err ->
                log(LogLevel.ERROR, "Failed to export diagnostics: ${err.message}")
            }
        }
    }

    // --- Media, Fonts, Books & KOReader ---

    private fun resolveDisplayName(uri: Uri, fallback: String): String {
        appContext.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) {
                val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0) return c.getString(idx) ?: fallback
            }
        }
        return fallback
    }

    private fun copyUriToTemp(uri: Uri, displayName: String, subdir: String): File {
        val dir = File(workspaceDir, "staging/$subdir").apply { mkdirs() }
        val safeName = File(displayName).name
        val dest = File(dir, safeName)
        appContext.contentResolver.openInputStream(uri)?.use { input ->
            dest.outputStream().use { out -> input.copyTo(out) }
        } ?: throw IllegalStateException("Cannot read selected file: $displayName")
        return dest
    }

    fun installScreensavers(uris: List<Uri>) = runBusy {
        val storage = requireStorage()
        val (w, h) = MediaAndBooks.getScreenResolutionForModel(getActiveModelId())
        for (uri in uris) {
            val name = resolveDisplayName(uri, "screensaver.png")
            val pngBytes = appContext.contentResolver.openInputStream(uri)?.use { input ->
                MediaAndBooks.convertImageToGrayscalePngBytes(input, w, h)
            } ?: throw IllegalStateException("Cannot read image: $name")
            val installed = MediaAndBooks.installScreensaverPng(storage, name, pngBytes)
            log(LogLevel.SUCCESS, "Installed screensaver $installed (${w}×${h}).")
        }
    }

    fun installFonts(uris: List<Uri>) = runBusy {
        val storage = requireStorage()
        val staged = uris.map { uri ->
            val name = resolveDisplayName(uri, "font.ttf")
            name to copyUriToTemp(uri, name, "fonts")
        }
        val installed = MediaAndBooks.installCustomFonts(storage, staged)
        log(LogLevel.SUCCESS, "Installed font(s): ${installed.joinToString(", ")}")
    }

    fun sideloadBooks(uris: List<Uri>) = runBusy {
        val storage = requireStorage()
        val staged = uris.map { uri ->
            val name = resolveDisplayName(uri, "book.epub")
            name to copyUriToTemp(uri, name, "books")
        }
        val copied = MediaAndBooks.sideloadBooks(storage, staged)
        log(LogLevel.SUCCESS, "Sideloaded book(s): ${copied.joinToString(", ")}")
    }

    fun repairCovers() = runBusy {
        val res = MediaAndBooks.repairBookCoversAndCollections(requireStorage())
        log(
            LogLevel.SUCCESS,
            "Repair complete: removed ${res.removedCorruptThumbs.size} corrupt thumbnail(s), pruned ${res.prunedMissingBooks} stale collection entry(ies)."
        )
    }

    fun applyKoreaderPreset() = runBusy {
        val (presetName, keys) = HomebrewExtras.applyKoreaderPreset(
            storage = requireStorage(),
            presetId = _uiState.value.selectedKoreaderPresetId,
            customSyncServer = _uiState.value.kosyncUrl.ifBlank { null }
        )
        log(LogLevel.SUCCESS, "Applied KOReader preset \"$presetName\" (${keys.joinToString(", ")}).")
    }

    fun installDictionary(uri: Uri) = runBusy {
        val name = resolveDisplayName(uri, "dict.zip")
        val temp = copyUriToTemp(uri, name, "dict_in")
        val dictName = HomebrewExtras.installKoreaderDictionary(requireStorage(), temp, name, workspaceDir)
        log(LogLevel.SUCCESS, "Installed StarDict dictionary: $dictName")
    }

    // --- Quick & Full .bin Inspector, Firmware Lookup, SSH & Recovery ---

    fun quickVerifyBin(uri: Uri) {
        viewModelScope.launch(Dispatchers.IO) {
            runCatching {
                val name = resolveDisplayName(uri, "update.bin")
                val temp = copyUriToTemp(uri, name, "bin_check")
                val res = BinInspector.verifyUpdateBin(temp, _uiState.value.detection.model)
                val msg = if (res.warnings.isNotEmpty()) {
                    "${res.fileName}: WARNING — ${res.warnings.joinToString(" ")}"
                } else {
                    "${res.fileName}: Valid (${res.magic} — ${res.magicDescription})"
                }
                _uiState.update { it.copy(quickBinVerifyText = msg) }
                log(if (res.warnings.isNotEmpty()) LogLevel.WARN else LogLevel.SUCCESS, msg)
            }.onFailure { err ->
                _uiState.update { it.copy(quickBinVerifyText = err.message ?: "Verify failed") }
            }
        }
    }

    fun inspectBinFull(uri: Uri) {
        viewModelScope.launch(Dispatchers.IO) {
            runCatching {
                val name = resolveDisplayName(uri, "update.bin")
                val temp = copyUriToTemp(uri, name, "bin_inspect")
                val info = BinInspector.inspectUpdateBinFull(temp)
                val formatted = buildString {
                    appendLine("File: ${info.fileName} (${info.sizeBytes / 1024} KB)")
                    appendLine("Magic: ${info.magic} (${info.magicDescription ?: "Unknown"})")
                    appendLine("Valid Header: ${info.isValidHeader}")
                    info.sourceRevision?.let { appendLine("Source Rev: $it") }
                    info.targetRevision?.let { appendLine("Target Rev: $it") }
                    info.deviceIdHex?.let { appendLine("Device ID: $it") }
                    info.md5Sum?.let { appendLine("MD5: $it") }
                    appendLine("Embedded Gzip: ${if (info.hasEmbeddedGzip) "Yes (offset ${info.gzipOffset})" else "No (encrypted/obfuscated)"}")
                }.trim()
                _uiState.update { it.copy(lastInspectedBin = info, binInspectText = formatted) }
                log(LogLevel.INFO, "Inspected .bin: ${info.fileName} (${info.magic})")
            }.onFailure { err ->
                _uiState.update { it.copy(binInspectText = err.message ?: "Inspect failed") }
            }
        }
    }

    fun unpackLastBin() = runBusy {
        val info = _uiState.value.lastInspectedBin ?: throw IllegalStateException("Inspect a .bin file first.")
        val outDir = File(workspaceDir, "unpacked/${info.fileName.substringBeforeLast('.')}")
        val (method, files) = BinInspector.unpackUpdateBin(File(info.filePath), outDir)
        val msg = "Unpacked ($method) -> ${outDir.name}\nFiles: ${files.joinToString(", ")}"
        _uiState.update { it.copy(binInspectText = msg) }
        log(LogLevel.SUCCESS, "Unpacked ${info.fileName} via $method (${files.size} item(s)).")
    }

    fun evaluateFirmware() {
        runCatching {
            val s = _uiState.value
            val res = BinInspector.evaluateFirmwareTransition(
                modelId = s.fwLookupModelId,
                currentFirmware = s.fwLookupCurrent.ifBlank { null },
                targetFirmware = s.fwLookupTarget.ifBlank { null }
            )
            _uiState.update { it.copy(fwLookupResult = res) }
        }.onFailure { err ->
            log(LogLevel.ERROR, err.message ?: "Firmware lookup failed.")
        }
    }

    private fun currentSshConfig() = SshConfig(
        host = _uiState.value.sshHost,
        username = _uiState.value.sshUser,
        password = _uiState.value.sshPassword
    )

    fun testSsh() = runBusy {
        log(LogLevel.INFO, "Testing SSH connection to ${_uiState.value.sshHost}...")
        val (ok, info) = SshBridge.testSshConnection(currentSshConfig())
        _uiState.update { it.copy(sshOutput = info) }
        log(if (ok) LogLevel.SUCCESS else LogLevel.WARN, "SSH: ${info.lineSequence().firstOrNull() ?: "Connected"}")
    }

    fun runSshAction(action: String) = runBusy {
        log(LogLevel.INFO, "Triggering SSH action: $action...")
        val res = SshBridge.triggerRemotePackageAction(currentSshConfig(), action)
        _uiState.update { it.copy(sshOutput = res.stdout.ifBlank { res.stderr }.ifBlank { "Exit ${res.code}" }) }
        log(LogLevel.SUCCESS, "SSH $action finished (exit ${res.code}).")
    }

    fun fetchSshLogs() = runBusy {
        val res = SshBridge.fetchRemoteKindleLogs(currentSshConfig(), 60)
        _uiState.update { it.copy(sshOutput = res.stdout.ifBlank { res.stderr }.ifBlank { "(no output)" }) }
    }

    fun execSshCustom(cmd: String) = runBusy {
        if (cmd.isBlank()) return@runBusy
        val res = SshBridge.execSshCommand(currentSshConfig(), cmd)
        _uiState.update { it.copy(sshOutput = res.stdout.ifBlank { res.stderr }.ifBlank { "Exit ${res.code}" }) }
        log(LogLevel.INFO, "SSH [$ $cmd] -> exit ${res.code}")
    }

    fun requestFactoryRestoreTrigger() {
        _uiState.update {
            it.copy(
                confirmDialog = ConfirmDialogState(
                    title = "Write DO_FACTORY_RESTORE?",
                    message = "This creates a DO_FACTORY_RESTORE trigger on your Kindle root. Holding Power for 40+ seconds afterward will FACTORY RESET your Kindle and erase user data.",
                    confirmLabel = "Write Trigger",
                    onConfirm = {
                        dismissConfirmDialog()
                        runBusy {
                            RecoveryCatalog.createFactoryRestoreTrigger(requireStorage())
                            log(LogLevel.WARN, "Created DO_FACTORY_RESTORE on Kindle root. Unplug & hold Power 40s.")
                        }
                    }
                )
            )
        }
    }

    fun checkAppUpdate(quiet: Boolean = false) {
        viewModelScope.launch(Dispatchers.IO) {
            if (!quiet) _uiState.update { it.copy(appUpdateStatus = "Checking GitHub releases...") }
            runCatching {
                val info = SelfUpdater.checkForAppUpdate(BuildConfig.VERSION_NAME)
                val status = if (info.updateAvailable) {
                    "New version v${info.latestVersion} available (current v${info.currentVersion})."
                } else {
                    "Up to date (v${info.currentVersion})."
                }
                _uiState.update { it.copy(appUpdateInfo = info, appUpdateStatus = status) }
            }.onFailure { err ->
                if (!quiet) _uiState.update { it.copy(appUpdateStatus = "Update check failed: ${err.message}") }
            }
        }
    }
}
