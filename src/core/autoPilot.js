const { ejectKindleDrive } = require('./deviceDetector');
const { findMatchingJailbreaks, getAllMethods } = require('./jailbreakCatalog');
const {
  cleanFillersAny,
  cleanStrayUpdatesAny,
  fillStorageAny,
} = require('./kindleTransport');
const { runAutomatedAdBreak } = require('./adbreakHelper');
const {
  installKoreaderUsb,
  installKualAndMrpi,
  installOtaBlocker,
  installUniversalHotfix,
  installUsbJailbreakPayload,
} = require('./postJailbreak');
const { installShadowCleanupScriptlet } = require('./homebrewExtras');
const { getDeviceState, updateDeviceState } = require('./deviceVault');

/**
 * Compute minimal on-device steps (only physically unavoidable Kindle taps).
 */
function buildMinimalManualActions(method) {
  if (!method) return [];
  if (method.id === 'vera') {
    return [
      'Open Kindle Web Browser (Three Dots -> Web Browser) and go to: https://kindlemodding.org/vera',
      'Pick your Model + Firmware and tap the exploit button. (Wait for completion; Véra handles Hotfix & OTA blocking automatically.)',
    ];
  }
  if (method.id === 'nosebleed') {
    return [
      'Connect Kindle to Wi-Fi, open Web Browser, and go to: https://kindlemodding.org/nosb',
      'Tap the L on Jeff Bezos\' forehead (ignore Application Errors). Re-plug USB when back on home screen.',
    ];
  }
  if (method.id === 'winterbreak') {
    return [
      'Tap the Kindle Store (cart) icon -> tap Yes to turn off Airplane Mode -> connect Wi-Fi.',
      'In Mesquito, tap WinterBreak and wait ~30s for GUI restart. Turn Airplane Mode ON and re-plug USB.',
    ];
  }
  if (method.id === 'winterbreak2') {
    return [
      'Connect Wi-Fi, open Experimental Web Browser, and go to: https://penguins184.xyz/wb2',
      'Trigger the exploit, wait for restart, then re-plug USB.',
    ];
  }
  if (method.id === 'adbreak') {
    return [
      'On Kindle, open "View all ads" and tap any modified lockscreen ad to trigger AdBreak.',
      'Wait for restart, then re-plug USB for Post-Jailbreak.',
    ];
  }
  if (method.id === 'sanctuary') {
    return [
      'Connect Wi-Fi, open Web Browser -> http://sanctuary.skyvincent.com/scroll (HTTP), then http://sanctuary.skyvincent.com/',
      'Enter the generated ID when prompted.',
    ];
  }
  if (method.id === 'springbreak') {
    return [
      'In the SpringBreak helper window, select your Kindle, then tap the Kindle Store (cart) icon on-device when prompted.',
      'After GUI restart, re-plug USB to clean up filler files.',
    ];
  }
  if (method.id === 'shadow') {
    return [
      'Close any File Explorer window showing the Kindle, run shadow-windows.exe as Admin, and enter your 10-digit build number.',
      'Unplug and re-plug USB twice when prompted.',
    ];
  }
  return method.manualSteps || [];
}

/**
 * Execute One-Click Minimal Pre-Jailbreak + Jailbreak Prep.
 * Handles OTA stray cleanup, optional filler (skipped when unnecessary like Shadow/Véra offline),
 * payload injection/download, and auto-eject.
 */
async function runExpressPreJailbreak(target, profile, context) {
  const log = typeof context.onLog === 'function' ? context.onLog : () => {};
  const { serial, modelId, firmware, isRegistered = true, hasAds = false, overrideMethodId = null, skipFiller = false } = profile;

  let method = null;
  if (overrideMethodId) {
    method = getAllMethods().find((m) => m.id === overrideMethodId) || null;
  }
  if (!method) {
    const match = findMatchingJailbreaks({ serial, modelId, firmware, isRegistered, hasAds });
    method = match.recommended;
  }
  if (!method) {
    throw new Error('Could not match a compatible jailbreak. Confirm Model & Firmware first.');
  }

  log(`[Auto-Pilot] Selected method: ${method.name}`);

  // 1. Clean stray OTA update files
  if (target && (target.rootPath || target.mode === 'mtp')) {
    log('[Auto-Pilot] Cleaning any stray Amazon update files...');
    const stray = await cleanStrayUpdatesAny(target);
    if (stray.removed.length > 0) {
      log(`[Auto-Pilot] Removed stray update file(s): ${stray.removed.join(', ')}`);
    }
  }

  // 2. Fill storage only when needed (Mass Storage or explicitly requested; skip for Shadow / external SpringBreak which fills itself)
  const needsFiller = !skipFiller && !['shadow', 'springbreak'].includes(method.id) && target?.rootPath;
  if (needsFiller) {
    log('[Auto-Pilot] Filling storage (leaving 60 MB free) to block Amazon OTAs...');
    await fillStorageAny(target, {
      reserveMb: 60,
      signal: context.signal,
      onProgress: context.onProgress,
      workDir: context.workDir,
    });
    if (context.stateFilePath) {
      updateDeviceState(context.stateFilePath, serial, { fillerActive: true, lastMethodId: method.id, lastFirmware: firmware });
    }
  } else if (context.stateFilePath) {
    updateDeviceState(context.stateFilePath, serial, { lastMethodId: method.id, lastFirmware: firmware });
  }

  // 3. Stage / copy / inject jailbreak payload if applicable
  let payloadResult = null;
  if (method.automationType === 'usb-adbreak') {
    payloadResult = await runAutomatedAdBreak(target.rootPath, context);
  } else if (method.automationType === 'usb-payload' || method.automationType === 'external-helper') {
    payloadResult = await installUsbJailbreakPayload(method, target, context);
  }

  // 4. Safe eject Mass Storage drive when USB copy is complete (except external helpers like SpringBreak/Shadow which need USB!)
  let ejected = false;
  if (target?.driveLetter && method.automationType !== 'external-helper') {
    try {
      await ejectKindleDrive(target.driveLetter);
      ejected = true;
      log(`[Auto-Pilot] Safely ejected ${target.driveLetter}.`);
    } catch {
      // Non-fatal if OS holds a handle
    }
  }

  return {
    method,
    payloadResult,
    ejected,
    minimalSteps: buildMinimalManualActions(method),
  };
}

/**
 * Execute One-Click Minimal Post-Jailbreak Bundle.
 * Cleans fillers/stray bins, installs Shadow cleanup if needed, runs Hotfix + KUAL/MRPI + OTA blocker
 * for legacy breaks, and installs KOReader.
 */
async function runExpressPostJailbreak(target, options, context) {
  const log = typeof context.onLog === 'function' ? context.onLog : () => {};
  const { serial, firmware, methodId, installKoreader = true } = options;

  const methods = getAllMethods();
  const method = methods.find((m) => m.id === methodId) || null;
  const isModernStack = method ? method.usesModernStack : true;

  // Warn if renameotabin was previously flagged as active on this device
  if (context.stateFilePath && serial) {
    const { state } = getDeviceState(context.stateFilePath, serial);
    if (state.renameOtaRenamed && !isModernStack) {
      log('[Auto-Pilot] Reminder: renameotabin was previously enabled — run KUAL -> Rename OTA Binaries -> Restore before applying Hotfix.');
    }
  }

  log('[Auto-Pilot] Cleaning filler files & stray update bins...');
  await cleanFillersAny(target);
  await cleanStrayUpdatesAny(target);

  if (context.stateFilePath) {
    updateDeviceState(context.stateFilePath, serial, { fillerActive: false });
  }

  const nextManualSteps = [];

  if (method?.id === 'shadow') {
    await installShadowCleanupScriptlet(target, context);
    nextManualSteps.push('Open "cleanup-shadow-dirs" from your Kindle library once to remove empty Shadow folders.');
  }

  if (!isModernStack) {
    log('[Auto-Pilot] Installing Universal Hotfix...');
    await installUniversalHotfix(target, context);

    log('[Auto-Pilot] Installing KUAL + MRPI...');
    await installKualAndMrpi(target, { firmware, ...context });

    log('[Auto-Pilot] Installing OTA Blocker...');
    const ota = await installOtaBlocker(target, { firmware, ...context });
    if (context.stateFilePath && ota.method === 'renameotabin') {
      updateDeviceState(context.stateFilePath, serial, { renameOtaInstalled: true });
    }

    nextManualSteps.push(
      'Open Settings -> Three Dots -> Update Your Kindle (installs Hotfix), then run the Hotfix booklet.',
      'In the Kindle search bar, type: ;log mrpi',
      'Open KUAL -> Rename OTA Binaries -> Rename (blocks future Amazon updates).'
    );
  } else {
    log('[Auto-Pilot] Modern hdnext break detected — Hotfix, KPM, and OTA blocking are already handled automatically.');
  }

  if (installKoreader) {
    if (!isModernStack || target.rootPath) {
      log('[Auto-Pilot] Installing KOReader...');
      await installKoreaderUsb(target, { firmware, ...context });
      if (isModernStack) {
        nextManualSteps.push('You can also manage/update KOReader anytime via Wi-Fi with: ;kpm update  then  ;kpm install koreader');
      }
    } else {
      nextManualSteps.push('Connect Wi-Fi and enter in Kindle search bar: ;kpm update  then  ;kpm install koreader');
    }
  }

  if (target?.driveLetter) {
    try {
      await ejectKindleDrive(target.driveLetter);
      log(`[Auto-Pilot] Safely ejected ${target.driveLetter}.`);
    } catch {
      // Non-fatal
    }
  }

  return {
    isModernStack,
    nextManualSteps,
  };
}

module.exports = {
  buildMinimalManualActions,
  runExpressPostJailbreak,
  runExpressPreJailbreak,
};
