const state = {
  detection: null,
  customRootPath: null,
  catalog: { models: [], methods: [], lastSyncedAt: null, appVersion: '1.1.0' },
  match: null,
  selectedMethodId: null,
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
  btnSyncOfficial: document.getElementById('btnSyncOfficial'),
  syncStatusBadge: document.getElementById('syncStatusBadge'),
  expressSyncBadge: document.getElementById('expressSyncBadge'),
  btnRefreshUsb: document.getElementById('btnRefreshUsb'),
  btnPickFolder: document.getElementById('btnPickFolder'),
  btnEject: document.getElementById('btnEject'),
  btnEjectStep3: document.getElementById('btnEjectStep3'),

  // Express 1-Click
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
  expressMinimalList: document.getElementById('expressMinimalList'),

  // Step 1-4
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

  // Step 5 Extras & Vault
  btnCreateBackup: document.getElementById('btnCreateBackup'),
  selectBackupToRestore: document.getElementById('selectBackupToRestore'),
  btnRestoreBackup: document.getElementById('btnRestoreBackup'),
  chkOtaRenamed: document.getElementById('chkOtaRenamed'),
  btnVerifyBin: document.getElementById('btnVerifyBin'),
  binVerifyResult: document.getElementById('binVerifyResult'),
  btnShadowCleanup: document.getElementById('btnShadowCleanup'),
  selectKoPlugin: document.getElementById('selectKoPlugin'),
  btnInstallKoPlugin: document.getElementById('btnInstallKoPlugin'),
  scriptletName: document.getElementById('scriptletName'),
  scriptletBody: document.getElementById('scriptletBody'),
  scriptletFbink: document.getElementById('scriptletFbink'),
  btnCreateScriptlet: document.getElementById('btnCreateScriptlet'),
  btnExportDiagnostics: document.getElementById('btnExportDiagnostics'),
  btnCheckAppUpdate: document.getElementById('btnCheckAppUpdate'),
  appUpdateStatus: document.getElementById('appUpdateStatus'),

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
  for (const model of state.catalog.models) {
    const opt = document.createElement('option');
    opt.value = model.id;
    opt.textContent = `${model.id} — ${model.name}`;
    els.selectModel.appendChild(opt);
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

    const opt2 = opt.cloneNode(true);
    els.expressMethodSelect.appendChild(opt2);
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
    els.btnSyncOfficial.textContent = 'Sync Official Breaks';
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
  const backups = await window.kindleApi.listBackups();
  els.selectBackupToRestore.innerHTML = '';
  if (backups.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No backups saved yet';
    els.selectBackupToRestore.appendChild(opt);
  } else {
    for (const b of backups) {
      const opt = document.createElement('option');
      opt.value = b.path;
      opt.textContent = b.name;
      els.selectBackupToRestore.appendChild(opt);
    }
  }
  updateActionButtons();
}

async function loadDeviceVaultState(serial) {
  if (!serial) return;
  const res = await window.kindleApi.getDeviceState(serial);
  els.chkOtaRenamed.checked = Boolean(res?.state?.renameOtaRenamed);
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
  els.btnShadowCleanup.disabled = !hasAnyDevice;
  els.btnInstallKoPlugin.disabled = !hasAnyDevice;
  els.btnCreateScriptlet.disabled = !hasAnyDevice;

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
      } (MTP automation enabled)`;
      els.storageWrap.classList.add('hidden');
      els.strayFilesStatus.textContent = 'MTP Kindle connected — click Inspect MTP Storage or Clean Stray Update Files.';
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

    // Auto-resume Post-Jailbreak bundle once Kindle disconnects & reconnects!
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
    }
  } else {
    els.serialModelHint.textContent = 'Serial prefix not found — select Model Override if known.';
  }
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
      '<strong>Automated USB Flow:</strong> Backs up <code>.assets</code>, downloads latest <code>KindleModding/AdBreak</code>, recursively replaces every <code>details.html</code> with <code>adbreak.html</code>, and writes <code>jb.sh</code> + <code>patchedUks.sqsh</code> back to your Kindle.';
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
      '<strong>On-Device Exploit:</strong> This method runs directly in the Kindle browser/library. Use Step 2 or Express Mode to clean/block OTAs if needed, then follow the checklist on the right.';
  }

  els.jbChecklist.innerHTML = '';
  for (const stepText of method.manualSteps) {
    const li = document.createElement('li');
    li.textContent = stepText;
    els.jbChecklist.appendChild(li);
  }
}

function renderExpressResult(summaryText, stepsList, browserUrl = null) {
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
    renderExpressResult(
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
    renderExpressResult(summary, steps, null);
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
    // Offline or rate-limited; ignore quietly on startup
  }
}

async function init() {
  state.catalog = await window.kindleApi.getCatalog();
  populateCatalogDropdowns();

  const extras = await window.kindleApi.getExtrasCatalog();
  for (const p of extras.koplugins) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    els.selectKoPlugin.appendChild(opt);
  }
  await refreshBackupsList();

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

  // Express 1-Click handlers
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

  // Step 1-4 handlers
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

  els.btnInspectMtp.addEventListener('click', () =>
    withBusy(() => window.kindleApi.inspectMtp())
  );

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

  const cleanFillersHandler = () =>
    withBusy(() => window.kindleApi.cleanFillers(getActiveTarget()));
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
      await window.kindleApi.installHotfix(getActiveTarget());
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

  // Step 5 Extras & Vault handlers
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

  els.btnShadowCleanup.addEventListener('click', () =>
    withBusy(() => window.kindleApi.installShadowCleanup(getActiveTarget()))
  );

  els.btnInstallKoPlugin.addEventListener('click', () =>
    withBusy(() => window.kindleApi.installKoPlugin(getActiveTarget(), els.selectKoPlugin.value))
  );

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
