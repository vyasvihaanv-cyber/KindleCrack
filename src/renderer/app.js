const state = {
  detection: null,
  customRootPath: null,
  catalog: { models: [], methods: [], lastSyncedAt: null, appVersion: '2.0.0' },
  extras: { homebrew: [], koreaderPresets: [], koplugins: [] },
  recoveryGuides: [],
  profiles: [],
  match: null,
  selectedMethodId: null,
  selectedBinPath: null,
  helperRunning: false,
  miniMode: false,
  einkTheme: false,
  busy: false,
  logs: [],
  autoResumePending: false,
  autoResumeWasDisconnected: false,
  latestUpdate: null,
};

const els = {
  connectionPill: document.getElementById('connectionPill'),
  connectionText: document.getElementById('connectionText'),
  deviceMeta: document.getElementById('deviceMeta'),
  storageWrap: document.getElementById('storageWrap'),
  storageFillBar: document.getElementById('storageFillBar'),
  storageLabel: document.getElementById('storageLabel'),
  updateBannerBtn: document.getElementById('updateBannerBtn'),
  btnToggleTheme: document.getElementById('btnToggleTheme'),
  btnToggleMini: document.getElementById('btnToggleMini'),
  btnSyncOfficial: document.getElementById('btnSyncOfficial'),
  syncStatusBadge: document.getElementById('syncStatusBadge'),
  expressSyncBadge: document.getElementById('expressSyncBadge'),
  btnRefreshUsb: document.getElementById('btnRefreshUsb'),
  btnPickFolder: document.getElementById('btnPickFolder'),
  btnEject: document.getElementById('btnEject'),
  btnEjectStep3: document.getElementById('btnEjectStep3'),

  // Express 1-Click + QR/Helper
  expressFirmware: document.getElementById('expressFirmware'),
  expressSerial: document.getElementById('expressSerial'),
  expressMethodSelect: document.getElementById('expressMethodSelect'),
  expressRegistered: document.getElementById('expressRegistered'),
  expressAds: document.getElementById('expressAds'),
  expressIncludeKoreader: document.getElementById('expressIncludeKoreader'),
  expressAutoResume: document.getElementById('expressAutoResume'),
  expressProgressWrap: document.getElementById('expressProgressWrap'),
  expressProgressBar: document.getElementById('expressProgressBar'),
  expressProgressText: document.getElementById('expressProgressText'),
  btnExpressPre: document.getElementById('btnExpressPre'),
  btnExpressPost: document.getElementById('btnExpressPost'),
  expressMatchedSummary: document.getElementById('expressMatchedSummary'),
  expressUrlBanner: document.getElementById('expressUrlBanner'),
  expressBrowserUrl: document.getElementById('expressBrowserUrl'),
  btnCopyExpressUrl: document.getElementById('btnCopyExpressUrl'),
  expressQrContainer: document.getElementById('expressQrContainer'),
  btnToggleHelperServer: document.getElementById('btnToggleHelperServer'),
  helperServerStatus: document.getElementById('helperServerStatus'),
  expressMinimalList: document.getElementById('expressMinimalList'),

  // Steps 1-4
  inputSerial: document.getElementById('inputSerial'),
  serialModelHint: document.getElementById('serialModelHint'),
  selectModel: document.getElementById('selectModel'),
  inputFirmware: document.getElementById('inputFirmware'),
  chkRegistered: document.getElementById('chkRegistered'),
  chkAds: document.getElementById('chkAds'),
  btnMatch: document.getElementById('btnMatch'),
  matchResultBody: document.getElementById('matchResultBody'),
  strayFilesStatus: document.getElementById('strayFilesStatus'),
  btnCleanStray: document.getElementById('btnCleanStray'),
  btnInspectMtp: document.getElementById('btnInspectMtp'),
  inputReserveMb: document.getElementById('inputReserveMb'),
  fillProgressWrap: document.getElementById('fillProgressWrap'),
  fillProgressBar: document.getElementById('fillProgressBar'),
  fillProgressText: document.getElementById('fillProgressText'),
  btnFillStorage: document.getElementById('btnFillStorage'),
  btnCancelFill: document.getElementById('btnCancelFill'),
  btnCleanFillers2: document.getElementById('btnCleanFillers2'),
  btnCleanFillers4: document.getElementById('btnCleanFillers4'),
  jbTitle: document.getElementById('jbTitle'),
  jbSummary: document.getElementById('jbSummary'),
  selectMethodOverride: document.getElementById('selectMethodOverride'),
  jbAutomationBox: document.getElementById('jbAutomationBox'),
  jbChecklist: document.getElementById('jbChecklist'),
  btnRunJailbreak: document.getElementById('btnRunJailbreak'),
  btnOpenGuide: document.getElementById('btnOpenGuide'),
  btnInstallHotfix: document.getElementById('btnInstallHotfix'),
  btnInstallKualMrpi: document.getElementById('btnInstallKualMrpi'),
  btnInstallOtaBlocker: document.getElementById('btnInstallOtaBlocker'),
  btnInstallKoreader: document.getElementById('btnInstallKoreader'),

  // Step 5 Homebrew & Vault
  selectHomebrewItem: document.getElementById('selectHomebrewItem'),
  homebrewItemDesc: document.getElementById('homebrewItemDesc'),
  btnInstallHomebrew: document.getElementById('btnInstallHomebrew'),
  btnCreateBackup: document.getElementById('btnCreateBackup'),
  selectBackupToRestore: document.getElementById('selectBackupToRestore'),
  btnRestoreBackup: document.getElementById('btnRestoreBackup'),
  chkOtaRenamed: document.getElementById('chkOtaRenamed'),
  btnVerifyBin: document.getElementById('btnVerifyBin'),
  binVerifyResult: document.getElementById('binVerifyResult'),
  scriptletName: document.getElementById('scriptletName'),
  scriptletBody: document.getElementById('scriptletBody'),
  scriptletFbink: document.getElementById('scriptletFbink'),
  btnCreateScriptlet: document.getElementById('btnCreateScriptlet'),
  btnExportDiagnostics: document.getElementById('btnExportDiagnostics'),
  btnCheckAppUpdate: document.getElementById('btnCheckAppUpdate'),
  appUpdateStatus: document.getElementById('appUpdateStatus'),

  // Step 6 Media & Books
  screensaverResHint: document.getElementById('screensaverResHint'),
  screensaverDropZone: document.getElementById('screensaverDropZone'),
  inputScreensaverFile: document.getElementById('inputScreensaverFile'),
  btnPickScreensaver: document.getElementById('btnPickScreensaver'),
  btnInstallFonts: document.getElementById('btnInstallFonts'),
  calibreStatusText: document.getElementById('calibreStatusText'),
  bookDropZone: document.getElementById('bookDropZone'),
  chkConvertAzw3: document.getElementById('chkConvertAzw3'),
  btnPickBooks: document.getElementById('btnPickBooks'),
  btnRepairCovers: document.getElementById('btnRepairCovers'),
  selectKoreaderPreset: document.getElementById('selectKoreaderPreset'),
  inputKosyncUrl: document.getElementById('inputKosyncUrl'),
  btnApplyKoreaderPreset: document.getElementById('btnApplyKoreaderPreset'),
  btnInstallDict: document.getElementById('btnInstallDict'),

  // Step 7 SSH, .bin, Firmware, Recovery & Profiles
  sshHost: document.getElementById('sshHost'),
  sshUser: document.getElementById('sshUser'),
  sshPassword: document.getElementById('sshPassword'),
  btnSshTest: document.getElementById('btnSshTest'),
  btnSshMrpi: document.getElementById('btnSshMrpi'),
  btnSshLogs: document.getElementById('btnSshLogs'),
  sshCustomCmd: document.getElementById('sshCustomCmd'),
  btnSshExec: document.getElementById('btnSshExec'),
  sshOutputBox: document.getElementById('sshOutputBox'),
  btnInspectBinFull: document.getElementById('btnInspectBinFull'),
  btnUnpackBin: document.getElementById('btnUnpackBin'),
  binInspectOutput: document.getElementById('binInspectOutput'),
  fwLookupModel: document.getElementById('fwLookupModel'),
  fwLookupCurrent: document.getElementById('fwLookupCurrent'),
  fwLookupTarget: document.getElementById('fwLookupTarget'),
  btnEvaluateFw: document.getElementById('btnEvaluateFw'),
  fwLookupOutput: document.getElementById('fwLookupOutput'),
  selectRecoveryIssue: document.getElementById('selectRecoveryIssue'),
  recoveryStepsList: document.getElementById('recoveryStepsList'),
  btnFactoryTrigger: document.getElementById('btnFactoryTrigger'),
  selectProfile: document.getElementById('selectProfile'),
  profileNickname: document.getElementById('profileNickname'),
  profileNotes: document.getElementById('profileNotes'),
  btnSaveProfile: document.getElementById('btnSaveProfile'),
  btnLoadProfile: document.getElementById('btnLoadProfile'),
  btnDeleteProfile: document.getElementById('btnDeleteProfile'),

  logStream: document.getElementById('logStream'),
  btnClearLog: document.getElementById('btnClearLog'),
};

function appendLog(level, message) {
  const ts = new Date().toLocaleTimeString();
  state.logs.push({ ts, level, message: String(message) });
  if (state.logs.length > 500) state.logs.shift();

  const line = document.createElement('div');
  line.className = `log-line ${level}`;
  line.textContent = `[${ts}] ${message}`;
  els.logStream.appendChild(line);
  els.logStream.scrollTop = els.logStream.scrollHeight;
}

function getActiveRootPath() {
  if (state.customRootPath) return state.customRootPath;
  return state.detection?.primary?.rootPath || null;
}

function getActiveDriveLetter() {
  return state.detection?.primary?.driveLetter || null;
}

function getActiveTarget() {
  const rootPath = getActiveRootPath();
  if (rootPath) return { mode: 'mass-storage', rootPath, driveLetter: getActiveDriveLetter() };
  if (state.detection?.mode === 'mtp') return { mode: 'mtp', rootPath: null, driveLetter: null };
  return null;
}

function getActiveModelId() {
  return els.selectModel.value || state.detection?.primary?.model?.id || 'PW4';
}

function switchStep(stepNum) {
  document.querySelectorAll('.step-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.step === String(stepNum));
  });
  document.querySelectorAll('.step-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `step-${stepNum}`);
  });
}

function formatGb(bytes) {
  return (bytes / (1024 * 1024 * 1024)).toFixed(2);
}

function formatMb(bytes) {
  return Math.round(bytes / (1024 * 1024));
}

function syncProfileInputs(source) {
  if (source === 'express') {
    els.inputSerial.value = els.expressSerial.value;
    els.inputFirmware.value = els.expressFirmware.value;
    els.chkRegistered.checked = els.expressRegistered.checked;
    els.chkAds.checked = els.expressAds.checked;
  } else {
    els.expressSerial.value = els.inputSerial.value;
    els.expressFirmware.value = els.inputFirmware.value;
    els.expressRegistered.checked = els.chkRegistered.checked;
    els.expressAds.checked = els.chkAds.checked;
  }
}

function populateCatalogDropdowns() {
  const prevModel = els.selectModel.value;
  els.selectModel.innerHTML = '<option value="">Auto-detect from Serial</option>';
  els.fwLookupModel.innerHTML = '';
  for (const model of state.catalog.models) {
    const opt = document.createElement('option');
    opt.value = model.id;
    opt.textContent = `${model.id} — ${model.name}`;
    els.selectModel.appendChild(opt);
    els.fwLookupModel.appendChild(opt.cloneNode(true));
  }
  if (prevModel) els.selectModel.value = prevModel;

  const prevMethod = state.selectedMethodId || els.selectMethodOverride.value;
  const prevExpress = els.expressMethodSelect.value;
  els.selectMethodOverride.innerHTML = '';
  els.expressMethodSelect.innerHTML = '<option value="">Auto-Match Best Break</option>';

  for (const method of state.catalog.methods) {
    const opt = document.createElement('option');
    opt.value = method.id;
    opt.textContent = method.name;
    els.selectMethodOverride.appendChild(opt);
    els.expressMethodSelect.appendChild(opt.cloneNode(true));
  }

  if (prevExpress) els.expressMethodSelect.value = prevExpress;
  if (prevMethod && state.catalog.methods.some((m) => m.id === prevMethod)) {
    state.selectedMethodId = prevMethod;
    els.selectMethodOverride.value = prevMethod;
  } else if (state.catalog.methods[0]) {
    state.selectedMethodId = state.catalog.methods[0].id;
    els.selectMethodOverride.value = state.selectedMethodId;
  }

  const count = state.catalog.methods.length;
  const text = state.catalog.lastSyncedAt
    ? `Synced (${count} breaks • ${new Date(state.catalog.lastSyncedAt).toLocaleTimeString()})`
    : `Bundled (${count} breaks)`;
  const cls = state.catalog.lastSyncedAt ? 'badge good' : 'badge';
  els.syncStatusBadge.textContent = text;
  els.syncStatusBadge.className = cls;
  els.expressSyncBadge.textContent = text;
  els.expressSyncBadge.className = cls;
}

async function syncOfficialCatalogFromRepo(quiet = false) {
  try {
    els.btnSyncOfficial.disabled = true;
    els.btnSyncOfficial.textContent = 'Syncing...';
    const updated = await window.kindleApi.syncOfficialRepo();
    state.catalog = updated;
    populateCatalogDropdowns();
    if (state.selectedMethodId) {
      await refreshSelectedMethodGuide(state.selectedMethodId);
    }
    if (els.inputFirmware.value.trim()) {
      await runMatchWizard();
    } else {
      renderSelectedMethod();
    }
  } catch (err) {
    if (!quiet) {
      appendLog('warn', `Could not sync official repo (using cached/bundled breaks): ${err.message}`);
    }
  } finally {
    els.btnSyncOfficial.disabled = false;
    els.btnSyncOfficial.textContent = 'Sync Breaks';
  }
}

async function refreshSelectedMethodGuide(methodId) {
  if (!methodId) return;
  const refreshed = await window.kindleApi.fetchMethodGuide(methodId);
  if (!refreshed) return;
  const idx = state.catalog.methods.findIndex((m) => m.id === methodId);
  if (idx >= 0) {
    state.catalog.methods[idx] = refreshed;
    renderSelectedMethod();
  }
}

async function refreshBackupsList() {
  const [backups, autoSnaps] = await Promise.all([
    window.kindleApi.listBackups(),
    window.kindleApi.listAutoSnapshots(),
  ]);
  els.selectBackupToRestore.innerHTML = '';
  const combined = [
    ...backups.map((b) => ({ ...b, label: `[Backup] ${b.name}` })),
    ...autoSnaps.map((b) => ({ ...b, label: `[Auto-Snapshot] ${b.name}` })),
  ];
  if (combined.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No backups or snapshots saved yet';
    els.selectBackupToRestore.appendChild(opt);
  } else {
    for (const b of combined) {
      const opt = document.createElement('option');
      opt.value = b.path;
      opt.textContent = b.label;
      els.selectBackupToRestore.appendChild(opt);
    }
  }
  updateActionButtons();
}

async function refreshProfilesList() {
  state.profiles = await window.kindleApi.listProfiles();
  els.selectProfile.innerHTML = '';
  if (state.profiles.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No saved profiles yet';
    els.selectProfile.appendChild(opt);
  } else {
    for (const p of state.profiles) {
      const opt = document.createElement('option');
      opt.value = p.serial;
      opt.textContent = `${p.nickname} (${p.modelId || '?'} • FW ${p.firmware || '?'})`;
      els.selectProfile.appendChild(opt);
    }
  }
}

async function loadDeviceVaultState(serial) {
  if (!serial) return;
  const res = await window.kindleApi.getDeviceState(serial);
  els.chkOtaRenamed.checked = Boolean(res?.state?.renameOtaRenamed);
}

async function updateScreensaverResolutionHint() {
  const res = await window.kindleApi.getResolution(getActiveModelId());
  els.screensaverResHint.textContent = `Converts JPG/PNG/WebP to ${res.width}x${res.height} grayscale PNG for ${getActiveModelId()} (linkss/screensavers & koreader/screensavers).`;
}

function updateActionButtons() {
  const target = getActiveTarget();
  const hasAnyDevice = Boolean(target) && !state.busy;
  const hasRoot = Boolean(getActiveRootPath()) && !state.busy;
  const hasDrive = Boolean(getActiveDriveLetter()) && !state.busy;
  const isMtp = state.detection?.mode === 'mtp' && !state.customRootPath;

  els.btnEject.disabled = !hasDrive;
  els.btnEjectStep3.disabled = !hasDrive;
  els.btnCleanStray.disabled = !hasAnyDevice;
  els.btnFillStorage.disabled = !hasAnyDevice;
  els.btnCleanFillers2.disabled = !hasAnyDevice;
  els.btnCleanFillers4.disabled = !hasAnyDevice;
  els.btnInstallHotfix.disabled = !hasAnyDevice;
  els.btnInstallKualMrpi.disabled = !hasAnyDevice;
  els.btnInstallOtaBlocker.disabled = !hasAnyDevice;
  els.btnInstallKoreader.disabled = !hasAnyDevice;

  els.btnExpressPre.disabled = state.busy;
  els.btnExpressPost.disabled = !hasAnyDevice;

  els.btnCreateBackup.disabled = !hasRoot;
  els.btnRestoreBackup.disabled = !hasRoot || !els.selectBackupToRestore.value;
  els.btnInstallHomebrew.disabled = !hasAnyDevice;
  els.btnCreateScriptlet.disabled = !hasAnyDevice;

  els.btnPickScreensaver.disabled = !hasAnyDevice;
  els.btnInstallFonts.disabled = !hasAnyDevice;
  els.btnPickBooks.disabled = !hasAnyDevice;
  els.btnRepairCovers.disabled = !hasRoot;
  els.btnApplyKoreaderPreset.disabled = !hasAnyDevice;
  els.btnInstallDict.disabled = !hasAnyDevice;
  els.btnFactoryTrigger.disabled = !hasRoot;

  els.btnInspectMtp.classList.toggle('hidden', !isMtp);
  renderSelectedMethod();
}

async function refreshDevice() {
  try {
    const detection = await window.kindleApi.detectDevice();
    state.detection = detection;

    if (state.customRootPath) {
      els.connectionPill.className = 'status-pill connected';
      els.connectionText.textContent = `Manual Folder (${state.customRootPath})`;
      els.deviceMeta.textContent = 'Using manually selected Kindle root path.';
      els.storageWrap.classList.add('hidden');
    } else if (detection.mode === 'mass-storage' && detection.primary) {
      const p = detection.primary;
      els.connectionPill.className = 'status-pill connected';
      els.connectionText.textContent = `Connected (${p.driveLetter})`;
      const modelLabel = p.model ? `${p.model.id} — ${p.model.name}` : 'Unknown Model';
      els.deviceMeta.textContent = `${modelLabel}${p.serial ? ` • S/N: ${p.serial}` : ''}`;

      if (p.totalBytes > 0) {
        const used = p.totalBytes - p.freeBytes;
        const pct = Math.min(100, Math.round((used / p.totalBytes) * 100));
        els.storageWrap.classList.remove('hidden');
        els.storageFillBar.style.width = `${pct}%`;
        const fillerMb = p.fsInfo ? formatMb(p.fsInfo.fillerBytes) : 0;
        els.storageLabel.textContent = `${formatGb(p.freeBytes)} GB free / ${formatGb(p.totalBytes)} GB${
          fillerMb > 0 ? ` (${fillerMb} MB filler)` : ''
        }`;
      }

      if (p.serial && !els.inputSerial.value.trim()) {
        els.inputSerial.value = p.serial;
        syncProfileInputs('step1');
        await handleSerialChanged();
        await loadDeviceVaultState(p.serial);
      }
      if (p.firmware && !els.inputFirmware.value.trim()) {
        els.inputFirmware.value = p.firmware;
        syncProfileInputs('step1');
      }

      const stray = p.fsInfo?.strayUpdateFiles || [];
      els.strayFilesStatus.textContent =
        stray.length > 0
          ? `Found stray update file(s): ${stray.join(', ')}`
          : 'No stray Amazon update files detected on Kindle root.';
    } else if (detection.mode === 'mtp' && detection.primary) {
      const p = detection.primary;
      els.connectionPill.className = 'status-pill mtp';
      els.connectionText.textContent = 'Connected (MTP Mode)';
      els.deviceMeta.textContent = `${p.model ? `${p.model.id} — ${p.model.name}` : p.volumeName}${
        p.serial ? ` • S/N: ${p.serial}` : ''
      } (MTP automation enabled — keep screen unlocked)`;
      els.storageWrap.classList.add('hidden');
      els.strayFilesStatus.textContent = 'MTP Kindle connected — unlock Kindle screen, then scan/clean.';
      if (p.serial && !els.inputSerial.value.trim()) {
        els.inputSerial.value = p.serial;
        syncProfileInputs('step1');
        await handleSerialChanged();
        await loadDeviceVaultState(p.serial);
      }
    } else {
      els.connectionPill.className = 'status-pill disconnected';
      els.connectionText.textContent = 'No Kindle Detected';
      els.deviceMeta.textContent = 'Connect your Kindle over USB (or click Pick Folder).';
      els.storageWrap.classList.add('hidden');
      els.strayFilesStatus.textContent = 'Connect a Kindle to scan.';
      if (state.autoResumePending) {
        state.autoResumeWasDisconnected = true;
      }
    }

    if (
      state.autoResumePending &&
      state.autoResumeWasDisconnected &&
      detection.connected &&
      !state.busy
    ) {
      state.autoResumePending = false;
      state.autoResumeWasDisconnected = false;
      appendLog('info', '[Auto-Pilot] Kindle reconnected! Auto-running Post-Jailbreak bundle...');
      await handleExpressPost();
    }
  } catch (err) {
    appendLog('error', `USB detection failed: ${err.message}`);
  }
  await updateScreensaverResolutionHint();
  updateActionButtons();
}

async function handleSerialChanged() {
  const serial = els.inputSerial.value.trim();
  if (serial.length < 4) {
    els.serialModelHint.textContent = 'Model: Enter at least 4 characters';
    return;
  }
  const model = await window.kindleApi.identifySerial(serial);
  if (model) {
    els.serialModelHint.textContent = `Detected: ${model.id} — ${model.name} (${model.arch})`;
    if (!els.selectModel.value) {
      els.selectModel.value = model.id;
      els.fwLookupModel.value = model.id;
    }
  } else {
    els.serialModelHint.textContent = 'Serial prefix not found — select Model Override if known.';
  }
  await updateScreensaverResolutionHint();
}

async function runMatchWizard() {
  const serial = els.inputSerial.value.trim();
  const modelId = els.selectModel.value || (await window.kindleApi.identifySerial(serial))?.id || null;
  const firmware = els.inputFirmware.value.trim();
  const isRegistered = els.chkRegistered.checked;
  const hasAds = els.chkAds.checked;

  const res = await window.kindleApi.matchJailbreaks({
    serial,
    modelId,
    firmware,
    isRegistered,
    hasAds,
  });

  state.match = res;
  if (res.recommended) {
    state.selectedMethodId = res.recommended.id;
    els.selectMethodOverride.value = res.recommended.id;
    await refreshSelectedMethodGuide(res.recommended.id);
  }

  renderMatchResult();
  renderSelectedMethod();
}

function renderMatchResult() {
  const res = state.match;
  if (!res) return;

  if (!res.recommended) {
    els.matchResultBody.innerHTML = '';
    const warnBox = document.createElement('div');
    warnBox.className = 'status-box';
    warnBox.textContent = res.warnings.join(' ') || 'No matching exploit found.';
    els.matchResultBody.appendChild(warnBox);
    return;
  }

  const m = res.recommended;
  const alts = res.alternatives.map((a) => a.name).join(', ');
  const modeBadge =
    m.automationType === 'on-device-browser'
      ? 'On-Device Browser'
      : m.automationType === 'external-helper'
      ? 'PC Helper + Auto Download'
      : 'USB Automated';

  els.matchResultBody.innerHTML = `
    <div class="badge-row">
      <span class="badge good">Recommended: ${m.name}</span>
      <span class="badge">${modeBadge}</span>
      ${m.requiresAds ? '<span class="badge warn">Requires Lockscreen Ads</span>' : ''}
      ${m.usesModernStack ? '<span class="badge good">Modern Stack (KPM)</span>' : ''}
    </div>
    <p class="muted" style="margin-top:10px">${m.summary}</p>
    ${alts ? `<p class="muted" style="margin-top:8px"><strong>Alternatives:</strong> ${alts}</p>` : ''}
    ${res.warnings.length ? `<div class="status-box" style="margin-top:10px">${res.warnings.join('<br>')}</div>` : ''}
  `;
}

function renderSelectedMethod() {
  const method = state.catalog.methods.find((m) => m.id === state.selectedMethodId);
  if (!method) {
    els.jbTitle.textContent = 'Select a Jailbreak';
    els.jbSummary.textContent = 'Match your device in Step 1 or pick a method from the dropdown.';
    els.jbAutomationBox.textContent = 'No method selected.';
    els.jbChecklist.innerHTML = '';
    els.btnRunJailbreak.disabled = true;
    return;
  }

  els.jbTitle.textContent = method.name;
  els.jbSummary.textContent = method.summary;

  const isExternalHelper = method.automationType === 'external-helper';
  const isUsbCopy =
    method.automationType === 'usb-payload' || method.automationType === 'usb-adbreak';
  const hasDevice = Boolean(getActiveTarget());
  const canRun = !state.busy && (isExternalHelper || (isUsbCopy && hasDevice));

  els.btnRunJailbreak.disabled = !canRun;

  if (method.automationType === 'usb-adbreak') {
    els.btnRunJailbreak.textContent = 'Run Automated AdBreak Injection';
    els.jbAutomationBox.innerHTML =
      '<strong>Automated USB Flow:</strong> Auto-snapshots &amp; backs up <code>.assets</code>, downloads latest <code>KindleModding/AdBreak</code>, replaces every <code>details.html</code> with <code>adbreak.html</code>, and writes <code>jb.sh</code> + <code>patchedUks.sqsh</code> back.';
  } else if (method.automationType === 'usb-payload') {
    els.btnRunJailbreak.textContent = `Download & Copy ${method.name} to Kindle`;
    els.jbAutomationBox.innerHTML =
      `<strong>Automated USB Flow:</strong> Downloads the latest official <code>${method.name}</code> archive, extracts safely on PC, and copies all files (including hidden dotfiles) to your Kindle.`;
  } else if (isExternalHelper) {
    els.btnRunJailbreak.textContent = `Download & Open ${method.name} Helper`;
    els.jbAutomationBox.innerHTML =
      `<strong>PC Helper Flow:</strong> Downloads and extracts the latest official <code>${method.name}</code> Windows package and opens the folder so you can run it directly.`;
  } else {
    els.btnRunJailbreak.textContent = 'On-Device Method (No USB Copy Needed)';
    els.jbAutomationBox.innerHTML =
      '<strong>On-Device Exploit:</strong> Runs directly in the Kindle browser/library. Use Express or Step 2 to prep OTAs, then follow the illustrated checklist on the right.';
  }

  els.jbChecklist.innerHTML = '';
  const media = Array.isArray(method.stepMedia) ? method.stepMedia : [];
  method.manualSteps.forEach((stepText, idx) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = stepText;
    li.appendChild(span);

    const imgs = media[idx]?.images || [];
    for (const imgUrl of imgs.slice(0, 1)) {
      const img = document.createElement('img');
      img.src = imgUrl;
      img.alt = `${method.name} step ${idx + 1}`;
      img.className = 'step-screenshot';
      img.loading = 'lazy';
      li.appendChild(img);
    }
    els.jbChecklist.appendChild(li);
  });
}

async function renderExpressResult(summaryText, stepsList, browserUrl = null) {
  els.expressMatchedSummary.textContent = summaryText;
  els.expressMinimalList.innerHTML = '';
  for (const s of stepsList) {
    const li = document.createElement('li');
    li.textContent = s;
    els.expressMinimalList.appendChild(li);
  }
  if (browserUrl) {
    els.expressUrlBanner.classList.remove('hidden');
    els.expressBrowserUrl.textContent = browserUrl;
    try {
      els.expressQrContainer.innerHTML = await window.kindleApi.generateQr(browserUrl);
    } catch {
      els.expressQrContainer.innerHTML = '';
    }
  } else {
    els.expressUrlBanner.classList.add('hidden');
  }
}

async function handleExpressPre() {
  await withBusy(async () => {
    syncProfileInputs('express');
    const serial = els.expressSerial.value.trim();
    const modelId =
      els.selectModel.value || (serial ? (await window.kindleApi.identifySerial(serial))?.id : null);
    const firmware = els.expressFirmware.value.trim();
    const target = getActiveTarget();

    const res = await window.kindleApi.runExpressPre({
      target,
      profile: {
        serial,
        modelId,
        firmware,
        isRegistered: els.expressRegistered.checked,
        hasAds: els.expressAds.checked,
        overrideMethodId: els.expressMethodSelect.value || null,
      },
    });

    state.selectedMethodId = res.method.id;
    els.selectMethodOverride.value = res.method.id;

    if (els.expressAutoResume.checked) {
      state.autoResumePending = true;
      state.autoResumeWasDisconnected = res.ejected;
      appendLog('info', '[Auto-Pilot] Waiting for Kindle reconnect to auto-run Post-Jailbreak bundle...');
    }

    const urlMatch = res.minimalSteps.join(' ').match(/https?:\/\/[^\s)]+/i);
    const browserUrl = urlMatch ? urlMatch[0] : null;
    await renderExpressResult(
      `Ready with ${res.method.name}${res.ejected ? ' (Kindle safely ejected!)' : ''}. Follow these minimal steps on your Kindle:`,
      res.minimalSteps,
      browserUrl
    );
  });
}

async function handleExpressPost() {
  await withBusy(async () => {
    syncProfileInputs('express');
    const target = getActiveTarget();
    if (!target) throw new Error('Connect your Kindle over USB first.');

    const res = await window.kindleApi.runExpressPost({
      target,
      options: {
        serial: els.expressSerial.value.trim(),
        firmware: els.expressFirmware.value.trim(),
        methodId: els.expressMethodSelect.value || state.selectedMethodId,
        installKoreader: els.expressIncludeKoreader.checked,
      },
    });

    const summary = res.isModernStack
      ? 'Post-Jailbreak cleanup & setup finished!'
      : 'Hotfix, KUAL/MRPI, OTA Blocker, and selected packages copied!';
    const steps = res.nextManualSteps.length
      ? res.nextManualSteps
      : ['All automated steps complete — enjoy your modded Kindle!'];
    await renderExpressResult(summary, steps, null);
  });
}

/**
 * Convert an image File (from file picker or drag-and-drop) to exact Kindle grayscale PNG base64
 * using HTML5 Canvas.
 */
function convertImageFileToKindleGrayscalePng(file, width, height) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(`Unsupported image: ${file.name}`));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);

        // Cover-crop fit centered
        const scale = Math.max(width / img.width, height / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const dx = (width - drawW) / 2;
        const dy = (height - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);

        const imgData = ctx.getImageData(0, 0, width, height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const gray = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
          d[i] = gray;
          d[i + 1] = gray;
          d[i + 2] = gray;
        }
        ctx.putImageData(imgData, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        resolve(dataUrl.replace(/^data:image\/png;base64,/, ''));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function processScreensaverFiles(fileList) {
  const target = getActiveTarget();
  if (!target) {
    appendLog('error', 'Connect your Kindle over USB before installing screensavers.');
    return;
  }
  await withBusy(async () => {
    const resSpec = await window.kindleApi.getResolution(getActiveModelId());
    for (const file of Array.from(fileList || [])) {
      const pngBase64 = await convertImageFileToKindleGrayscalePng(
        file,
        resSpec.width,
        resSpec.height
      );
      await window.kindleApi.installScreensaver({
        target,
        fileName: file.name,
        pngBase64,
      });
    }
  });
}

function wireDropZone(zoneEl, onFilesDropped) {
  zoneEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    zoneEl.classList.add('dragover');
  });
  zoneEl.addEventListener('dragleave', () => zoneEl.classList.remove('dragover'));
  zoneEl.addEventListener('drop', (e) => {
    e.preventDefault();
    zoneEl.classList.remove('dragover');
    if (e.dataTransfer?.files?.length) {
      onFilesDropped(e.dataTransfer.files);
    }
  });
}

async function withBusy(fn) {
  state.busy = true;
  updateActionButtons();
  try {
    await fn();
  } catch (err) {
    appendLog('error', err.message || String(err));
  } finally {
    state.busy = false;
    updateActionButtons();
    await refreshDevice();
  }
}

async function checkUpdatesSilently() {
  try {
    const info = await window.kindleApi.checkAppUpdate();
    state.latestUpdate = info;
    if (info.updateAvailable) {
      els.updateBannerBtn.classList.remove('hidden');
      els.updateBannerBtn.textContent = `Update v${info.latestVersion} Available`;
      els.appUpdateStatus.textContent = `New version v${info.latestVersion} available (current v${info.currentVersion}).`;
    } else {
      els.appUpdateStatus.textContent = `Up to date (v${info.currentVersion}).`;
    }
  } catch {
    // Offline or rate-limited
  }
}

function renderRecoveryGuide() {
  const g = state.recoveryGuides.find((x) => x.id === els.selectRecoveryIssue.value);
  els.recoveryStepsList.innerHTML = '';
  if (!g) return;
  for (const s of g.steps) {
    const li = document.createElement('li');
    li.textContent = s;
    els.recoveryStepsList.appendChild(li);
  }
}

async function init() {
  state.catalog = await window.kindleApi.getCatalog();
  populateCatalogDropdowns();

  state.extras = await window.kindleApi.getExtrasCatalog();
  for (const item of state.extras.homebrew) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = `[${item.category}] ${item.name}`;
    els.selectHomebrewItem.appendChild(opt);
  }
  const updateHbDesc = () => {
    const it = state.extras.homebrew.find((x) => x.id === els.selectHomebrewItem.value);
    els.homebrewItemDesc.textContent = it?.description || '';
  };
  updateHbDesc();
  els.selectHomebrewItem.addEventListener('change', updateHbDesc);

  for (const p of state.extras.koreaderPresets) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    els.selectKoreaderPreset.appendChild(opt);
  }

  state.recoveryGuides = await window.kindleApi.getRecoveryGuides();
  for (const g of state.recoveryGuides) {
    const opt = document.createElement('option');
    opt.value = g.id;
    opt.textContent = g.title;
    els.selectRecoveryIssue.appendChild(opt);
  }
  renderRecoveryGuide();
  els.selectRecoveryIssue.addEventListener('change', renderRecoveryGuide);

  const calibre = await window.kindleApi.detectCalibre();
  els.calibreStatusText.textContent = calibre.installed
    ? `Calibre detected (${calibre.version}) — AZW3 conversion ready.`
    : 'Calibre not detected — direct EPUB/PDF/CBZ/AZW3 copy active.';
  els.chkConvertAzw3.disabled = !calibre.installed;

  await refreshBackupsList();
  await refreshProfilesList();

  window.kindleApi.onLog((entry) => appendLog(entry.level, entry.message));
  window.kindleApi.onProgress((p) => {
    if (p.kind === 'fill') {
      els.fillProgressWrap.classList.remove('hidden');
      els.fillProgressBar.style.width = `${p.percent}%`;
      els.fillProgressText.textContent = p.done ? '100% Complete' : `${p.percent}% (${p.currentFile || ''})`;
      els.expressProgressWrap.classList.remove('hidden');
      els.expressProgressBar.style.width = `${p.percent}%`;
      els.expressProgressText.textContent = p.done ? '100% Complete' : `${p.percent}% (${p.currentFile || ''})`;
    }
  });

  // Theme & Mini-mode
  els.btnToggleTheme.addEventListener('click', () => {
    state.einkTheme = !state.einkTheme;
    document.documentElement.setAttribute('data-theme', state.einkTheme ? 'eink' : 'dark');
    els.btnToggleTheme.textContent = state.einkTheme ? 'Dark Theme' : 'E-Ink Theme';
  });
  els.btnToggleMini.addEventListener('click', async () => {
    state.miniMode = !state.miniMode;
    await window.kindleApi.setMiniMode(state.miniMode);
    document.body.classList.toggle('mini-mode', state.miniMode);
    els.btnToggleMini.textContent = state.miniMode ? 'Full' : 'Mini';
  });

  // Navigation
  document.querySelectorAll('.step-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchStep(tab.dataset.step));
  });
  document.getElementById('btnNextToPrep').addEventListener('click', () => switchStep(2));
  document.getElementById('btnNextToJailbreak').addEventListener('click', () => switchStep(3));
  document.getElementById('btnNextToPost').addEventListener('click', () => switchStep(4));

  els.btnSyncOfficial.addEventListener('click', () => syncOfficialCatalogFromRepo(false));
  els.btnRefreshUsb.addEventListener('click', () => {
    state.customRootPath = null;
    refreshDevice();
  });
  els.btnPickFolder.addEventListener('click', async () => {
    const picked = await window.kindleApi.pickDirectory();
    if (picked) {
      state.customRootPath = picked;
      appendLog('info', `Selected custom Kindle folder: ${picked}`);
      refreshDevice();
    }
  });

  const ejectHandler = () =>
    withBusy(async () => {
      const drive = getActiveDriveLetter();
      if (drive) await window.kindleApi.ejectDrive(drive);
    });
  els.btnEject.addEventListener('click', ejectHandler);
  els.btnEjectStep3.addEventListener('click', ejectHandler);

  // Express + QR / Local Helper Server
  els.expressSerial.addEventListener('input', () => {
    syncProfileInputs('express');
    handleSerialChanged();
  });
  els.expressFirmware.addEventListener('input', () => syncProfileInputs('express'));
  els.btnExpressPre.addEventListener('click', handleExpressPre);
  els.btnExpressPost.addEventListener('click', handleExpressPost);
  els.btnCopyExpressUrl.addEventListener('click', async () => {
    const url = els.expressBrowserUrl.textContent;
    if (url) {
      await navigator.clipboard.writeText(url);
      appendLog('info', `Copied URL to clipboard: ${url}`);
    }
  });
  els.btnToggleHelperServer.addEventListener('click', async () => {
    if (!state.helperRunning) {
      const res = await window.kindleApi.startHelperServer();
      state.helperRunning = true;
      els.btnToggleHelperServer.textContent = 'Stop Helper Server';
      els.helperServerStatus.textContent = `Open in Kindle browser: ${res.url}`;
      els.expressQrContainer.innerHTML = res.qrSvg;
    } else {
      await window.kindleApi.stopHelperServer();
      state.helperRunning = false;
      els.btnToggleHelperServer.textContent = 'Start Local Helper Server';
      els.helperServerStatus.textContent = 'Helper server stopped.';
    }
  });

  // Steps 1-4
  els.inputSerial.addEventListener('input', () => {
    syncProfileInputs('step1');
    handleSerialChanged();
  });
  els.inputFirmware.addEventListener('input', () => syncProfileInputs('step1'));
  els.btnMatch.addEventListener('click', runMatchWizard);
  els.selectMethodOverride.addEventListener('change', async (e) => {
    state.selectedMethodId = e.target.value;
    renderSelectedMethod();
    await refreshSelectedMethodGuide(state.selectedMethodId);
  });
  els.btnOpenGuide.addEventListener('click', () => {
    const method = state.catalog.methods.find((m) => m.id === state.selectedMethodId);
    window.kindleApi.openExternal(method?.guideUrl || 'https://kindlemodding.org');
  });
  els.btnInspectMtp.addEventListener('click', () => withBusy(() => window.kindleApi.inspectMtp()));
  els.btnCleanStray.addEventListener('click', () =>
    withBusy(() => window.kindleApi.cleanStrayUpdates(getActiveTarget()))
  );
  els.btnFillStorage.addEventListener('click', () =>
    withBusy(async () => {
      els.btnCancelFill.classList.remove('hidden');
      try {
        await window.kindleApi.fillStorage(getActiveTarget(), Number(els.inputReserveMb.value) || 60);
      } finally {
        els.btnCancelFill.classList.add('hidden');
      }
    })
  );
  els.btnCancelFill.addEventListener('click', () => window.kindleApi.cancelFillStorage());

  const cleanFillersHandler = () => withBusy(() => window.kindleApi.cleanFillers(getActiveTarget()));
  els.btnCleanFillers2.addEventListener('click', cleanFillersHandler);
  els.btnCleanFillers4.addEventListener('click', cleanFillersHandler);

  els.btnRunJailbreak.addEventListener('click', () =>
    withBusy(() => window.kindleApi.runJailbreakUsb(state.selectedMethodId, getActiveTarget()))
  );
  els.btnInstallHotfix.addEventListener('click', () =>
    withBusy(async () => {
      if (els.chkOtaRenamed.checked) {
        appendLog('warn', 'Reminder: renameotabin is marked active. Run KUAL -> Rename OTA Binaries -> Restore before installing Hotfix!');
      }
      await window.kindleApi.installHotfix(getActiveTarget(), els.inputSerial.value.trim());
    })
  );
  els.btnInstallKualMrpi.addEventListener('click', () =>
    withBusy(() => window.kindleApi.installKualMrpi(getActiveTarget(), els.inputFirmware.value.trim()))
  );
  els.btnInstallOtaBlocker.addEventListener('click', () =>
    withBusy(async () => {
      const res = await window.kindleApi.installOtaBlocker(getActiveTarget(), els.inputFirmware.value.trim());
      if (res.method === 'renameotabin') {
        await window.kindleApi.updateDeviceState(els.inputSerial.value.trim(), { renameOtaInstalled: true });
      }
    })
  );
  els.btnInstallKoreader.addEventListener('click', () =>
    withBusy(() => window.kindleApi.installKoreader(getActiveTarget(), els.inputFirmware.value.trim()))
  );

  // Step 5 Homebrew & Vault
  els.btnInstallHomebrew.addEventListener('click', () =>
    withBusy(() => window.kindleApi.installHomebrew(getActiveTarget(), els.selectHomebrewItem.value))
  );
  els.btnCreateBackup.addEventListener('click', () =>
    withBusy(async () => {
      await window.kindleApi.createBackup(getActiveRootPath(), els.inputSerial.value.trim());
      await refreshBackupsList();
    })
  );
  els.btnRestoreBackup.addEventListener('click', () =>
    withBusy(() => window.kindleApi.restoreBackup(els.selectBackupToRestore.value, getActiveRootPath()))
  );
  els.chkOtaRenamed.addEventListener('change', async () => {
    await window.kindleApi.updateDeviceState(els.inputSerial.value.trim(), {
      renameOtaRenamed: els.chkOtaRenamed.checked,
    });
  });
  els.btnVerifyBin.addEventListener('click', async () => {
    const file = await window.kindleApi.pickBinFile();
    if (!file) return;
    const model = state.detection?.primary?.model || null;
    try {
      const res = await window.kindleApi.verifyBinFile(file, model);
      els.binVerifyResult.textContent = res.warnings.length
        ? `${res.fileName}: WARNING — ${res.warnings.join(' ')}`
        : `${res.fileName}: Valid (${res.magic} — ${res.magicDescription})`;
    } catch (err) {
      els.binVerifyResult.textContent = err.message;
    }
  });
  els.btnCreateScriptlet.addEventListener('click', () =>
    withBusy(() =>
      window.kindleApi.createScriptlet(getActiveTarget(), {
        name: els.scriptletName.value,
        scriptBody: els.scriptletBody.value,
        useFbink: els.scriptletFbink.checked,
      })
    )
  );
  els.btnExportDiagnostics.addEventListener('click', async () => {
    const serial = els.inputSerial.value.trim();
    const devState = serial ? await window.kindleApi.getDeviceState(serial) : {};
    await window.kindleApi.exportDiagnostics({
      detection: state.detection,
      deviceState: devState,
      lastSyncedAt: state.catalog.lastSyncedAt,
      logs: state.logs,
    });
  });

  // Step 6 Media & Books
  els.btnPickScreensaver.addEventListener('click', () => els.inputScreensaverFile.click());
  els.screensaverDropZone.addEventListener('click', () => els.inputScreensaverFile.click());
  els.inputScreensaverFile.addEventListener('change', (e) => processScreensaverFiles(e.target.files));
  wireDropZone(els.screensaverDropZone, processScreensaverFiles);

  els.btnInstallFonts.addEventListener('click', async () => {
    const fontPaths = await window.kindleApi.pickFiles({
      title: 'Select .ttf / .otf Font Files',
      multi: true,
      filters: [{ name: 'Fonts', extensions: ['ttf', 'otf'] }],
    });
    if (fontPaths.length) {
      await withBusy(() => window.kindleApi.installFonts(getActiveTarget(), fontPaths));
    }
  });

  els.btnPickBooks.addEventListener('click', async () => {
    const bookPaths = await window.kindleApi.pickFiles({
      title: 'Select E-Book Files',
      multi: true,
      filters: [{ name: 'E-Books', extensions: ['epub', 'pdf', 'cbz', 'cbr', 'mobi', 'azw3', 'azw', 'kfx', 'txt'] }],
    });
    if (bookPaths.length) {
      await withBusy(() =>
        window.kindleApi.sideloadBooks({
          target: getActiveTarget(),
          bookPaths,
          convertToAzw3: els.chkConvertAzw3.checked,
        })
      );
    }
  });
  wireDropZone(els.bookDropZone, (files) => {
    const bookPaths = Array.from(files).map((f) => f.path).filter(Boolean);
    if (bookPaths.length && getActiveTarget()) {
      withBusy(() =>
        window.kindleApi.sideloadBooks({
          target: getActiveTarget(),
          bookPaths,
          convertToAzw3: els.chkConvertAzw3.checked,
        })
      );
    }
  });

  els.btnRepairCovers.addEventListener('click', () =>
    withBusy(() => window.kindleApi.repairCovers(getActiveRootPath()))
  );
  els.btnApplyKoreaderPreset.addEventListener('click', () =>
    withBusy(() =>
      window.kindleApi.applyKoreaderPreset({
        target: getActiveTarget(),
        presetId: els.selectKoreaderPreset.value,
        customSyncServer: els.inputKosyncUrl.value.trim() || null,
      })
    )
  );
  els.btnInstallDict.addEventListener('click', async () => {
    const files = await window.kindleApi.pickFiles({
      title: 'Select StarDict Dictionary Archive (.zip / .tar.gz)',
      multi: false,
      filters: [{ name: 'Dictionary Archive', extensions: ['zip', 'gz', 'xz'] }],
    });
    if (files[0]) {
      await withBusy(() => window.kindleApi.installKoreaderDict(getActiveTarget(), files[0]));
    }
  });

  // Step 7 SSH, .bin, Firmware, Recovery & Profiles
  const getSshConfig = () => ({
    host: els.sshHost.value.trim(),
    username: els.sshUser.value.trim(),
    password: els.sshPassword.value,
  });
  els.btnSshTest.addEventListener('click', async () => {
    try {
      const res = await window.kindleApi.testSsh(getSshConfig());
      els.sshOutputBox.textContent = res.info;
    } catch (err) {
      els.sshOutputBox.textContent = `SSH Error: ${err.message}`;
    }
  });
  els.btnSshMrpi.addEventListener('click', async () => {
    try {
      const res = await window.kindleApi.triggerSshAction(getSshConfig(), 'mrpi');
      els.sshOutputBox.textContent = res.stdout || res.stderr || 'Done';
    } catch (err) {
      els.sshOutputBox.textContent = `SSH Error: ${err.message}`;
    }
  });
  els.btnSshLogs.addEventListener('click', async () => {
    try {
      const res = await window.kindleApi.fetchSshLogs(getSshConfig(), 60);
      els.sshOutputBox.textContent = res.stdout || res.stderr || '(no output)';
    } catch (err) {
      els.sshOutputBox.textContent = `SSH Error: ${err.message}`;
    }
  });
  els.btnSshExec.addEventListener('click', async () => {
    const cmd = els.sshCustomCmd.value.trim();
    if (!cmd) return;
    try {
      const res = await window.kindleApi.execSsh(getSshConfig(), cmd);
      els.sshOutputBox.textContent = res.stdout || res.stderr || `Exit ${res.code}`;
    } catch (err) {
      els.sshOutputBox.textContent = `SSH Error: ${err.message}`;
    }
  });

  els.btnInspectBinFull.addEventListener('click', async () => {
    const file = await window.kindleApi.pickBinFile();
    if (!file) return;
    state.selectedBinPath = file;
    els.btnUnpackBin.disabled = false;
    try {
      const info = await window.kindleApi.inspectBinFull(file);
      els.binInspectOutput.textContent = JSON.stringify(info, null, 2);
    } catch (err) {
      els.binInspectOutput.textContent = err.message;
    }
  });
  els.btnUnpackBin.addEventListener('click', async () => {
    if (!state.selectedBinPath) return;
    try {
      const res = await window.kindleApi.unpackBin(state.selectedBinPath);
      if (res) {
        els.binInspectOutput.textContent = `Unpacked (${res.method}) -> ${res.outDir}\nFiles: ${res.files.join(', ')}`;
      }
    } catch (err) {
      els.binInspectOutput.textContent = `Unpack failed: ${err.message}`;
    }
  });

  els.btnEvaluateFw.addEventListener('click', async () => {
    try {
      const res = await window.kindleApi.evaluateFirmware({
        modelId: els.fwLookupModel.value,
        currentFirmware: els.fwLookupCurrent.value.trim(),
        targetFirmware: els.fwLookupTarget.value.trim(),
      });
      els.fwLookupOutput.innerHTML = `<strong>${res.model.id}</strong> (${res.model.platform || '?'} / ${res.model.board || '?'}) • Last FW: <code>${res.model.lastFirmware || '?'}</code><br>Current JB: <code>${res.currentRecommended || 'None'}</code> → Target JB: <code>${res.targetRecommended || 'None'}</code><br>${res.safetyVerdict}`;
    } catch (err) {
      els.fwLookupOutput.textContent = err.message;
    }
  });

  els.btnFactoryTrigger.addEventListener('click', () =>
    withBusy(() => window.kindleApi.createFactoryRestore(getActiveRootPath()))
  );

  els.btnSaveProfile.addEventListener('click', async () => {
    const serial = els.inputSerial.value.trim();
    if (!serial) {
      appendLog('warn', 'Enter or detect a Kindle Serial Number before saving a profile.');
      return;
    }
    await window.kindleApi.saveProfile({
      serial,
      nickname: els.profileNickname.value.trim() || serial,
      modelId: getActiveModelId(),
      firmware: els.inputFirmware.value.trim(),
      notes: els.profileNotes.value.trim(),
    });
    await refreshProfilesList();
  });
  els.btnLoadProfile.addEventListener('click', async () => {
    const p = state.profiles.find((x) => x.serial === els.selectProfile.value);
    if (!p) return;
    els.inputSerial.value = p.serial;
    els.inputFirmware.value = p.firmware || '';
    if (p.modelId) els.selectModel.value = p.modelId;
    els.profileNickname.value = p.nickname || '';
    els.profileNotes.value = p.notes || '';
    syncProfileInputs('step1');
    await handleSerialChanged();
    appendLog('info', `Loaded profile "${p.nickname}".`);
  });
  els.btnDeleteProfile.addEventListener('click', async () => {
    if (!els.selectProfile.value) return;
    await window.kindleApi.deleteProfile(els.selectProfile.value);
    await refreshProfilesList();
  });

  const runUpdateCheck = async () => {
    els.appUpdateStatus.textContent = 'Checking GitHub releases...';
    try {
      const info = await window.kindleApi.checkAppUpdate();
      state.latestUpdate = info;
      if (info.updateAvailable) {
        els.appUpdateStatus.textContent = `Update v${info.latestVersion} available! Opening release...`;
        window.kindleApi.openExternal(info.portableDownloadUrl || info.releaseUrl);
      } else {
        els.appUpdateStatus.textContent = `You are on the latest version (v${info.currentVersion}).`;
      }
    } catch (err) {
      els.appUpdateStatus.textContent = `Update check failed: ${err.message}`;
    }
  };
  els.btnCheckAppUpdate.addEventListener('click', runUpdateCheck);
  els.updateBannerBtn.addEventListener('click', () => {
    if (state.latestUpdate?.releaseUrl) {
      window.kindleApi.openExternal(state.latestUpdate.portableDownloadUrl || state.latestUpdate.releaseUrl);
    }
  });

  document.querySelectorAll('.chip[data-copy]').forEach((chip) => {
    chip.addEventListener('click', async () => {
      await navigator.clipboard.writeText(chip.dataset.copy);
      appendLog('info', `Copied command to clipboard: ${chip.dataset.copy}`);
    });
  });

  els.btnClearLog.addEventListener('click', () => {
    els.logStream.innerHTML = '';
    state.logs = [];
  });

  await refreshDevice();
  syncOfficialCatalogFromRepo(true);
  checkUpdatesSilently();
  setInterval(() => {
    if (!state.busy && !state.customRootPath) refreshDevice();
  }, 5000);
}

init();
