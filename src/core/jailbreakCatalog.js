const officialJailbreaks = require('./official-jailbreaks.json');
const { compareFirmware, parseFirmwareVersion } = require('./versionUtils');

/**
 * Rich automation profiles for known kindlemodding.org breaks.
 * Any new break added to official jailbreaks.json also works automatically
 * via dynamic guide sync (officialSync.js).
 */
const AUTOMATION_OVERRIDES = {
  vera: {
    summary: 'Modern on-device browser jailbreak; handles hotfix and OTA blocking automatically.',
    automationType: 'on-device-browser',
    usesModernStack: true,
    manualSteps: [
      'Ensure Wi-Fi is connected and your Kindle firmware is within the supported Véra range.',
      'Open the Kindle Web Browser (Three Dots -> Web Browser).',
      'Navigate to https://kindlemodding.org/vera',
      'Select your exact Kindle model and firmware version in the Véra dropdown, then run the exploit.',
    ],
  },
  winterbreak: {
    summary: 'Mesquito / Kindle Store jailbreak for firmwares up to 5.18.0.2 (registered Kindles).',
    automationType: 'usb-payload',
    usesModernStack: false,
    payloadSource: {
      type: 'github-release',
      owner: 'KindleModding',
      repo: 'WinterBreak',
      assetPattern: /WinterBreak.*\.tar\.gz$/i,
    },
    manualSteps: [
      'Turn ON Airplane Mode on your Kindle, then reboot it.',
      'Click "Download & Copy WinterBreak to Kindle" in KindleCrack while connected over USB.',
      'Safely eject the Kindle and unplug the USB cable.',
      'Tap the Shopping Cart (Kindle Store) icon on the Kindle home screen.',
      'When prompted to turn off Airplane Mode, tap Yes and connect to Wi-Fi.',
      'Wait for Mesquito to load, then tap the WinterBreak icon and wait ~30 seconds for the GUI restart.',
    ],
  },
  winterbreak2: {
    summary: 'Mesquito-less browser variant of WinterBreak for firmwares up to 5.16.3 (and 5.16.5).',
    automationType: 'usb-payload',
    usesModernStack: false,
    payloadSource: {
      type: 'github-release',
      owner: 'KindleModding',
      repo: 'Winterbreak2',
      assetPattern: /\.(zip|tar\.gz)$/i,
    },
    manualSteps: [
      'Click "Download & Copy WinterBreak2 to Kindle" in KindleCrack.',
      'Safely eject and unplug the Kindle.',
      'Connect to Wi-Fi and open the Experimental Web Browser.',
      'Navigate to https://penguins184.xyz/wb2 and trigger the exploit.',
    ],
  },
  nosebleed: {
    summary: 'Browser + USB payload jailbreak (2026) using https://kindlemodding.org/nosb.',
    automationType: 'usb-payload',
    usesModernStack: true,
    payloadSource: {
      type: 'direct-archive',
      url: 'https://kindlemodding.org/jailbreaking/Nosebleed/nosebleed.zip',
      archiveName: 'nosebleed.zip',
    },
    manualSteps: [
      'Fill storage in Step 2 (if applicable) and click "Download & Copy Nosebleed to Kindle" to copy the payload files to Kindle root.',
      'Safely eject and connect your Kindle to Wi-Fi.',
      'Open the top-right menu and launch the Web Browser.',
      'Navigate to https://kindlemodding.org/nosb',
      'Press the L on Jeff Bezos\' forehead to trigger the jailbreak (Application Errors are expected and can be ignored).',
    ],
  },
  adbreak: {
    summary: 'Lockscreen-ad exploit for registered ad-supported Kindles (excludes Colorsoft).',
    automationType: 'usb-adbreak',
    usesModernStack: false,
    payloadSource: {
      type: 'github-release',
      owner: 'KindleModding',
      repo: 'AdBreak',
      assetPattern: /\.zip$/i,
    },
    manualSteps: [
      'Ensure Special Offers (lockscreen ads) are enabled and downloaded, then tap "View all ads" once.',
      'Turn ON Airplane Mode and connect the Kindle to this PC via USB.',
      'Click "Run Automated AdBreak Injection" — KindleCrack backs up .assets, downloads AdBreak, replaces all details.html files with adbreak.html, and writes jb.sh & patchedUks.sqsh back.',
      'Safely eject, open "View all ads", and tap a lockscreen ad to trigger the jailbreak.',
    ],
  },
  springbreak: {
    summary: 'Modern Kindle Store jailbreak for PW4/KT4/PW5/KT5 using filler files + SpringBreak.',
    automationType: 'external-helper',
    usesModernStack: true,
    payloadSource: {
      type: 'direct-archive',
      url: 'https://github.com/KindleModding/SpringBreak/releases/latest/download/springbreak.zip',
      archiveName: 'springbreak.zip',
      executablePattern: /springbreak-windows\.exe$/i,
    },
    manualSteps: [
      'Click "Download & Launch SpringBreak Helper" in KindleCrack (or run springbreak-windows.exe).',
      'Select your mounted Kindle in the SpringBreak prompt to fill storage and stage the payload.',
      'Unplug the Kindle, tap the Kindle Store (cart) icon, and turn off Airplane Mode when prompted.',
      'Wait for SpringBreak to finish, then re-plug USB and run SpringBreak cleanup (or Clean Filler Files in Step 4).',
    ],
  },
  shadow: {
    summary: 'USB MTP exploit (2026) for 11th/12th gen devices (5.19.4 – 5.19.6); no filler files needed.',
    automationType: 'external-helper',
    usesModernStack: true,
    payloadSource: {
      type: 'direct-archive',
      url: 'https://github.com/KindleModding/Shadow/releases/latest/download/shadow.zip',
      archiveName: 'shadow.zip',
      executablePattern: /shadow-windows\.exe$/i,
    },
    manualSteps: [
      'Enable Airplane Mode on your Kindle and note your 10-digit build number (Settings -> Device Options -> Device Info).',
      'Close any Windows File Explorer windows showing the Kindle.',
      'Click "Download & Extract Shadow Helper" and run shadow-windows.exe as Administrator.',
      'Enter your exact 10-digit build number and unplug/re-plug the Kindle twice when prompted.',
    ],
  },
  sanctuary: {
    summary: 'Browser port-scan exploit using http://sanctuary.skyvincent.com/ (HTTP only).',
    automationType: 'on-device-browser',
    usesModernStack: true,
    manualSteps: [
      'Connect your Kindle to Wi-Fi and open the Experimental Web Browser.',
      'Navigate to http://sanctuary.skyvincent.com/scroll (HTTP only) to confirm scroll compatibility.',
      'Navigate to http://sanctuary.skyvincent.com/ and let the port scan finish, then enter the ID.',
    ],
  },
  spidercat: {
    summary: 'Exploit book sideloaded or downloaded via the Kindle browser.',
    automationType: 'on-device-browser',
    usesModernStack: true,
    manualSteps: [
      'Open https://kindlemodding.org/spidercat in the Kindle browser.',
      'Keep Wi-Fi enabled and open the SpiderCat book in your library.',
      'Wait for the blank screen to finish executing.',
    ],
  },
};

let activeOfficialList = officialJailbreaks;
const dynamicGuidesCache = new Map();

function normalizeMethodId(entry) {
  return String(entry.name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function buildMethodRecord(entry) {
  const id = normalizeMethodId(entry);
  const override = AUTOMATION_OVERRIDES[id] || {};
  const syncedGuide = dynamicGuidesCache.get(id) || null;
  const rawUrl = entry.url || '';
  const guideUrl = /^https?:\/\//i.test(rawUrl)
    ? rawUrl
    : `https://kindlemodding.org${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;

  let payloadSource = override.payloadSource || null;
  let automationType = override.automationType || 'on-device-browser';

  // Auto-discover payload download for newly added breaks from official repo guides!
  if (!payloadSource && syncedGuide?.downloadUrls?.length) {
    const dl = syncedGuide.downloadUrls[0];
    if (/\.zip(\?|$)/i.test(dl) || /\.tar\.gz(\?|$)/i.test(dl)) {
      payloadSource = {
        type: 'direct-archive',
        url: dl,
        archiveName: dl.split('/').pop().split('?')[0] || `${id}.zip`,
      };
      automationType = 'usb-payload';
    }
  }

  return {
    id,
    name: entry.name,
    rawUrl,
    guideUrl,
    summary:
      override.summary ||
      `Official kindlemodding.org method (${entry.models?.join(', ') || 'multiple models'}).`,
    automationType,
    requiresRegistration: Boolean(entry.registration),
    requiresAds: Boolean(entry.ads),
    usesModernStack: override.usesModernStack ?? true,
    models: Array.isArray(entry.models) ? entry.models : [],
    firmwares: Array.isArray(entry.firmwares) ? entry.firmwares : [],
    payloadSource,
    manualSteps:
      (syncedGuide?.steps?.length ? syncedGuide.steps : null) ||
      override.manualSteps || [
        `Open the official guide at ${guideUrl} and follow the steps for ${entry.name}.`,
      ],
    stepMedia: syncedGuide?.stepMedia || [],
    syncedFromGuide: Boolean(syncedGuide),
  };
}

function getAllMethods() {
  return activeOfficialList.map(buildMethodRecord);
}

/**
 * Replace the active jailbreaks catalog with freshly synced official jailbreaks.json.
 * @param {Array} list
 */
function setJailbreaksCatalog(list) {
  if (Array.isArray(list) && list.length > 0) {
    activeOfficialList = list;
  }
}

/**
 * Store dynamically fetched official guide steps/downloads for a method ID.
 * @param {string} methodId
 * @param {object} guideData
 */
function applySyncedMethodGuide(methodId, guideData) {
  if (methodId && guideData) {
    dynamicGuidesCache.set(methodId, guideData);
  }
}

/**
 * Check if a firmware + model matches an official jailbreaks.json entry,
 * faithfully following kindlemodding.org's jailbreakFinder.js rules.
 */
function isOfficialEntryCompatible(entry, { modelId, firmware, isRegistered, hasAds }) {
  if (modelId && Array.isArray(entry.models) && !entry.models.includes(modelId)) {
    return false;
  }
  if (entry.registration && isRegistered === false) {
    return false;
  }
  if (entry.ads && hasAds === false) {
    return false;
  }
  if (!parseFirmwareVersion(firmware)) {
    return false;
  }

  return (entry.firmwares || []).some((rule) => {
    const ruleModels = rule.models || ['all'];
    if (modelId && !ruleModels.includes('all') && !ruleModels.includes(modelId)) {
      return false;
    }

    const denied = rule.outliers?.denied || [];
    const accepted = rule.outliers?.accepted || [];
    if (denied.includes(firmware)) return false;
    if (accepted.includes(firmware)) return true;

    const minOk = compareFirmware(firmware, rule.min) >= 0;
    const maxOk = compareFirmware(firmware, rule.max) <= 0;
    return minOk && maxOk;
  });
}

/**
 * Evaluate which jailbreak methods match the user's device configuration.
 */
function findMatchingJailbreaks(profile) {
  const { modelId, firmware, isRegistered = true, hasAds = false } = profile;
  const warnings = [];

  if (!firmware || !parseFirmwareVersion(firmware)) {
    return {
      recommended: null,
      alternatives: [],
      warnings: ['Enter your exact Kindle Firmware Version (Settings -> Device Options -> Device Info).'],
    };
  }

  const matches = activeOfficialList
    .filter((entry) => isOfficialEntryCompatible(entry, { modelId, firmware, isRegistered, hasAds }))
    .map(buildMethodRecord);

  // Check if any break would match if ads or registration were enabled
  if (!hasAds) {
    const adOnly = activeOfficialList.some(
      (e) => e.ads && isOfficialEntryCompatible(e, { modelId, firmware, isRegistered, hasAds: true })
    );
    if (adOnly) {
      warnings.push(
        'AdBreak is also compatible if lockscreen ads (Special Offers) are enabled on this Kindle.'
      );
    }
  }
  if (isRegistered === false) {
    const regOnly = activeOfficialList.some(
      (e) => e.registration && isOfficialEntryCompatible(e, { modelId, firmware, isRegistered: true, hasAds })
    );
    if (regOnly) {
      warnings.push(
        'Additional methods (such as WinterBreak or SpringBreak) are available if your Kindle can be registered to an Amazon account.'
      );
    }
  }

  if (matches.length === 0) {
    warnings.push(
      `No official jailbreak matched firmware ${firmware}${modelId ? ` (${modelId})` : ''}. Try clicking "Sync Breaks from Official Repo" or check https://kindlemodding.org.`
    );
  }

  return {
    recommended: matches[0] || null,
    alternatives: matches.slice(1),
    warnings,
  };
}

module.exports = {
  applySyncedMethodGuide,
  findMatchingJailbreaks,
  getAllMethods,
  setJailbreaksCatalog,
};
