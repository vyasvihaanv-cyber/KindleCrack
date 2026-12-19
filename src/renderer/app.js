const state = {
  detection: null,
  customRootPath: null,
  catalog: { models: [], methods: [], lastSyncedAt: null },
  match: null,
  selectedMethodId: null,
  busy: false,
};

const els = {
  connectionPill: document.getElementById('connectionPill'),
  connectionText: document.getElementById('connectionText'),
  deviceMeta: document.getElementById('deviceMeta'),
  storageWrap: document.getElementById('storageWrap'),
  storageFillBar: document.getElementById('storageFillBar'),
  storageLabel: document.getElementById('storageLabel'),
  btnSyncOfficial: document.getElementById('btnSyncOfficial'),
  syncStatusBadge: document.getElementById('syncStatusBadge'),
  btnRefreshUsb: document.getElementById('btnRefreshUsb'),
  btnPickFolder: document.getElementById('btnPickFolder'),
  btnEject: document.getElementById('btnEject'),
  btnEjectStep3: document.getElementById('btnEjectStep3'),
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
  logStream: document.getElementById('logStream'),
  btnClearLog: document.getElementById('btnClearLog'),
};

function appendLog(level, message) {
  const line = document.createElement('div');
  line.className = `log-line ${level}`;
  const ts = new Date().toLocaleTimeString();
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
  els.selectMethodOverride.innerHTML = '';
  for (const method of state.catalog.methods) {
    const opt = document.createElement('option');
    opt.value = method.id;
    opt.textContent = method.name;
    els.selectMethodOverride.appendChild(opt);
  }

  if (prevMethod && state.catalog.methods.some((m) => m.id === prevMethod)) {
    state.selectedMethodId = prevMethod;
    els.selectMethodOverride.value = prevMethod;
  } else if (state.catalog.methods[0]) {
    state.selectedMethodId = state.catalog.methods[0].id;
    els.selectMethodOverride.value = state.selectedMethodId;
  }

  const count = state.catalog.methods.length;
  if (state.catalog.lastSyncedAt) {
    const when = new Date(state.catalog.lastSyncedAt).toLocaleTimeString();
    els.syncStatusBadge.textContent = `Synced (${count} breaks • ${when})`;
    els.syncStatusBadge.className = 'badge good';
  } else {
    els.syncStatusBadge.textContent = `Bundled (${count} breaks)`;
    els.syncStatusBadge.className = 'badge';
  }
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

function updateUsbButtons() {
  const rootPath = getActiveRootPath();
  const hasRoot = Boolean(rootPath) && !state.busy;
  const hasDrive = Boolean(getActiveDriveLetter()) && !state.busy;

  els.btnEject.disabled = !hasDrive;
  els.btnEjectStep3.disabled = !hasDrive;
  els.btnCleanStray.disabled = !hasRoot;
  els.btnFillStorage.disabled = !hasRoot;
  els.btnCleanFillers2.disabled = !hasRoot;
  els.btnCleanFillers4.disabled = !hasRoot;
  els.btnInstallHotfix.disabled = !hasRoot;
  els.btnInstallKualMrpi.disabled = !hasRoot;
  els.btnInstallOtaBlocker.disabled = !hasRoot;
  els.btnInstallKoreader.disabled = !hasRoot;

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
        await handleSerialChanged();
      }
      if (p.firmware && !els.inputFirmware.value.trim()) {
        els.inputFirmware.value = p.firmware;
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
      } (MTP has no drive letter — browser or Shadow MTP exploits work directly)`;
      els.storageWrap.classList.add('hidden');
      if (p.serial && !els.inputSerial.value.trim()) {
        els.inputSerial.value = p.serial;
        await handleSerialChanged();
      }
    } else {
      els.connectionPill.className = 'status-pill disconnected';
      els.connectionText.textContent = 'No Kindle Detected';
      els.deviceMeta.textContent = 'Connect your Kindle over USB (or click Pick Folder to test/stage).';
      els.storageWrap.classList.add('hidden');
      els.strayFilesStatus.textContent = 'Connect a Mass Storage Kindle to scan.';
    }
  } catch (err) {
    appendLog('error', `USB detection failed: ${err.message}`);
  }
  updateUsbButtons();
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
      ? 'PC Helper + Automated Download'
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
  const canRun =
    !state.busy &&
    (isExternalHelper || (isUsbCopy && Boolean(getActiveRootPath())));

  els.btnRunJailbreak.disabled = !canRun;

  if (method.automationType === 'usb-adbreak') {
    els.btnRunJailbreak.textContent = 'Run Automated AdBreak Injection';
    els.jbAutomationBox.innerHTML =
      '<strong>Automated USB Flow:</strong> Backs up <code>.assets</code>, downloads latest <code>KindleModding/AdBreak</code>, recursively replaces every <code>details.html</code> with <code>adbreak.html</code>, and writes <code>jb.sh</code> + <code>patchedUks.sqsh</code> back to your Kindle.';
  } else if (method.automationType === 'usb-payload') {
    els.btnRunJailbreak.textContent = `Download & Copy ${method.name} to Kindle`;
    els.jbAutomationBox.innerHTML =
      `<strong>Automated USB Flow:</strong> Downloads the latest official <code>${method.name}</code> archive, extracts safely on PC, and copies all files (including hidden dotfiles) to your Kindle root.`;
  } else if (isExternalHelper) {
    els.btnRunJailbreak.textContent = `Download & Open ${method.name} Helper`;
    els.jbAutomationBox.innerHTML =
      `<strong>PC Helper Flow:</strong> Downloads and extracts the latest official <code>${method.name}</code> Windows package and opens the folder so you can run it directly.`;
  } else {
    els.btnRunJailbreak.textContent = 'On-Device Method (No USB Copy Needed)';
    els.jbAutomationBox.innerHTML =
      '<strong>On-Device Exploit:</strong> This method runs directly in the Kindle browser/library. Use Step 2 to clean/block OTAs if needed, then follow the checklist on the right.';
  }

  els.jbChecklist.innerHTML = '';
  for (const stepText of method.manualSteps) {
    const li = document.createElement('li');
    li.textContent = stepText;
    els.jbChecklist.appendChild(li);
  }
}

async function withBusy(fn) {
  state.busy = true;
  updateUsbButtons();
  try {
    await fn();
  } catch (err) {
    appendLog('error', err.message || String(err));
  } finally {
    state.busy = false;
    updateUsbButtons();
    await refreshDevice();
  }
}

async function init() {
  state.catalog = await window.kindleApi.getCatalog();
  populateCatalogDropdowns();

  window.kindleApi.onLog((entry) => appendLog(entry.level, entry.message));
  window.kindleApi.onProgress((p) => {
    if (p.kind === 'fill') {
      els.fillProgressWrap.classList.remove('hidden');
      els.fillProgressBar.style.width = `${p.percent}%`;
      els.fillProgressText.textContent = p.done ? '100% Complete' : `${p.percent}% (${p.currentFile || ''})`;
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

  const ejectHandler = () => withBusy(async () => {
    const drive = getActiveDriveLetter();
    if (drive) await window.kindleApi.ejectDrive(drive);
  });
  els.btnEject.addEventListener('click', ejectHandler);
  els.btnEjectStep3.addEventListener('click', ejectHandler);

  els.inputSerial.addEventListener('input', handleSerialChanged);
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

  els.btnCleanStray.addEventListener('click', () =>
    withBusy(() => window.kindleApi.cleanStrayUpdates(getActiveRootPath()))
  );

  els.btnFillStorage.addEventListener('click', () =>
    withBusy(async () => {
      els.btnCancelFill.classList.remove('hidden');
      try {
        await window.kindleApi.fillStorage(getActiveRootPath(), Number(els.inputReserveMb.value) || 60);
      } finally {
        els.btnCancelFill.classList.add('hidden');
      }
    })
  );

  els.btnCancelFill.addEventListener('click', () => window.kindleApi.cancelFillStorage());

  const cleanFillersHandler = () =>
    withBusy(() => window.kindleApi.cleanFillers(getActiveRootPath()));
  els.btnCleanFillers2.addEventListener('click', cleanFillersHandler);
  els.btnCleanFillers4.addEventListener('click', cleanFillersHandler);

  els.btnRunJailbreak.addEventListener('click', () =>
    withBusy(() => window.kindleApi.runJailbreakUsb(state.selectedMethodId, getActiveRootPath()))
  );

  els.btnInstallHotfix.addEventListener('click', () =>
    withBusy(() => window.kindleApi.installHotfix(getActiveRootPath()))
  );
  els.btnInstallKualMrpi.addEventListener('click', () =>
    withBusy(() => window.kindleApi.installKualMrpi(getActiveRootPath(), els.inputFirmware.value.trim()))
  );
  els.btnInstallOtaBlocker.addEventListener('click', () =>
    withBusy(() => window.kindleApi.installOtaBlocker(getActiveRootPath(), els.inputFirmware.value.trim()))
  );
  els.btnInstallKoreader.addEventListener('click', () =>
    withBusy(() => window.kindleApi.installKoreader(getActiveRootPath(), els.inputFirmware.value.trim()))
  );

  document.querySelectorAll('.chip[data-copy]').forEach((chip) => {
    chip.addEventListener('click', async () => {
      await navigator.clipboard.writeText(chip.dataset.copy);
      appendLog('info', `Copied command to clipboard: ${chip.dataset.copy}`);
    });
  });

  els.btnClearLog.addEventListener('click', () => {
    els.logStream.innerHTML = '';
  });

  await refreshDevice();
  syncOfficialCatalogFromRepo(true);
  setInterval(() => {
    if (!state.busy && !state.customRootPath) refreshDevice();
  }, 5000);
}

init();
