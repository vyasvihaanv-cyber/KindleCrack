const { isFirmwareInRange, compareFirmware } = require('./versionUtils');

/**
 * Complete catalog of jailbreak methods documented on kindlemodding.org,
 * ordered by priority / preference when multiple methods apply.
 */
const JAILBREAK_METHODS = [
  {
    id: 'vera',
    name: 'Véra',
    guideUrl: 'https://kindlemodding.org/vera',
    summary: 'Modern on-device browser jailbreak for 11th/12th gen Kindles; handles hotfix and OTA blocking automatically.',
    automationType: 'on-device-browser',
    requiresRegistration: false,
    requiresAds: false,
    requiresWifi: true,
    usesModernStack: true,
    payloadSource: null,
    isCompatible({ modelId, firmware }) {
      const limits = {
        KT5: ['5.17.1', '5.19.2'],
        PW5: ['5.17.1', '5.19.2'],
        KT6: ['5.17.1', '5.19.6'],
        PW6: ['5.17.1', '5.19.6'],
        CS: ['5.18.1', '5.19.6'],
        KS: ['5.17.1', '5.19.6'],
        KS2: ['5.17.3', '5.19.6'],
      };
      if (!modelId || !limits[modelId]) return false;
      const [minV, maxV] = limits[modelId];
      return isFirmwareInRange(firmware, minV, maxV);
    },
    manualSteps: [
      'Ensure Wi-Fi is connected and your Kindle firmware is within the supported Véra range.',
      'Open the Kindle Experimental Web Browser (Three Dots -> Web Browser).',
      'Navigate to https://kindlemodding.org/vera',
      'Select your exact Kindle model and firmware version in the Véra dropdown, then run the exploit.',
      'Wait for the exploit to finish (Véra automatically applies the hotfix and blocks OTAs).',
    ],
  },
  {
    id: 'winterbreak',
    name: 'WinterBreak',
    guideUrl: 'https://kindlemodding.org/jailbreaking/WinterBreak/',
    summary: 'Mesquito / Kindle Store jailbreak for firmwares below 5.18.1 (supports 5th–12th gen registered Kindles).',
    automationType: 'usb-payload',
    requiresRegistration: true,
    requiresAds: false,
    requiresWifi: true,
    usesModernStack: false,
    payloadSource: {
      type: 'github-release',
      owner: 'KindleModding',
      repo: 'WinterBreak',
      assetPattern: /WinterBreak.*\.tar\.gz$/i,
      extractFormat: 'tar.gz',
      targetSubdir: '',
      preserveHidden: true,
    },
    isCompatible({ firmware, isRegistered }) {
      if (isRegistered === false) return false;
      const cmp = compareFirmware(firmware, '5.18.1');
      return cmp !== null && cmp < 0;
    },
    manualSteps: [
      'Turn ON Airplane Mode on your Kindle, then reboot it.',
      'Click "Prepare & Copy WinterBreak" in KindleModder while connected over USB.',
      'Safely eject the Kindle and unplug the USB cable.',
      'Tap the Shopping Cart (Kindle Store) icon on the Kindle home screen.',
      'When prompted to turn off Airplane Mode, tap Yes and connect to Wi-Fi.',
      'Wait for Mesquito to load, then tap the WinterBreak icon and wait ~30 seconds for the GUI restart.',
      'Immediately turn Airplane Mode back ON and proceed to Post-Jailbreak (Hotfix + KUAL/MRPI + Disable OTA).',
    ],
  },
  {
    id: 'adbreak',
    name: 'AdBreak',
    guideUrl: 'https://kindlemodding.org/jailbreaking/AdBreak/',
    summary: 'Lockscreen-ad exploit for registered ad-supported Kindles on firmware 5.18.1 – 5.18.5.0.1 (not Scribe/Colorsoft).',
    automationType: 'usb-adbreak',
    requiresRegistration: true,
    requiresAds: true,
    requiresWifi: false,
    usesModernStack: false,
    payloadSource: {
      type: 'github-release',
      owner: 'KindleModding',
      repo: 'AdBreak',
      assetPattern: /\.zip$/i,
      extractFormat: 'zip',
    },
    isCompatible({ modelId, firmware, isRegistered, hasAds }) {
      if (isRegistered === false || hasAds === false) return false;
      if (modelId === 'KS' || modelId === 'KS2' || modelId === 'CS') return false;
      return isFirmwareInRange(firmware, '5.18.1', '5.18.5.0.1');
    },
    manualSteps: [
      'Ensure Special Offers (lockscreen ads) are enabled and downloaded, then tap "View all ads" once.',
      'Turn ON Airplane Mode and connect the Kindle to this PC via USB.',
      'Click "Run Automated AdBreak Injection" — KindleModder backs up .assets, downloads AdBreak, replaces all details.html files with adbreak.html, and copies jb.sh & patchedUks.sqsh back.',
      'Safely eject and unplug the Kindle.',
      'Open "View all ads" on the Kindle and tap one of the modified lockscreen ads to trigger the jailbreak.',
      'Proceed to Post-Jailbreak (Hotfix + KUAL/MRPI + Disable OTA).',
    ],
  },
  {
    id: 'sanctuary',
    name: 'Sanctuary',
    guideUrl: 'https://kindlemodding.org/jailbreaking/Sanctuary/',
    summary: 'Browser port-scan exploit using http://sanctuary.skyvincent.com/ (HTTP only).',
    automationType: 'on-device-browser',
    requiresRegistration: false,
    requiresAds: false,
    requiresWifi: true,
    usesModernStack: true,
    payloadSource: null,
    isCompatible({ firmware }) {
      return isFirmwareInRange(firmware, '5.16.4', '5.19.6');
    },
    manualSteps: [
      'Connect your Kindle to Wi-Fi and open the Experimental Web Browser.',
      'Navigate to http://sanctuary.skyvincent.com/scroll (use http://, NOT https://) to confirm scroll compatibility.',
      'Navigate to http://sanctuary.skyvincent.com/ and let the port scan finish.',
      'Enter the generated ID as prompted on-screen to run the exploit.',
      'Enable Airplane Mode once done and verify post-jailbreak / KPM tools.',
    ],
  },
  {
    id: 'winterbreak2',
    name: 'WinterBreak2',
    guideUrl: 'https://kindlemodding.org/jailbreaking/WinterBreak2/',
    summary: 'Mesquito-less browser variant of WinterBreak for firmwares below 5.16.4 (does not require Kindle Store).',
    automationType: 'usb-payload',
    requiresRegistration: false,
    requiresAds: false,
    requiresWifi: true,
    usesModernStack: false,
    payloadSource: {
      type: 'github-release',
      owner: 'KindleModding',
      repo: 'Winterbreak2',
      assetPattern: /\.(zip|tar\.gz)$/i,
      extractFormat: 'auto',
      targetSubdir: '',
      preserveHidden: true,
    },
    isCompatible({ firmware }) {
      const cmp = compareFirmware(firmware, '5.16.4');
      return cmp !== null && cmp < 0;
    },
    manualSteps: [
      'Click "Prepare & Copy WinterBreak2" to stage and copy the winterbreak2 files onto your Kindle root.',
      'Safely eject and unplug the Kindle.',
      'Connect to Wi-Fi and open the Experimental Web Browser.',
      'Navigate to https://penguins184.xyz/wb2 and trigger the exploit.',
      'Proceed to Post-Jailbreak (Hotfix + KUAL/MRPI + Disable OTA).',
    ],
  },
  {
    id: 'languagebreak',
    name: 'LanguageBreak',
    guideUrl: 'https://kindlemodding.org/jailbreaking/LanguageBreak/',
    summary: 'Legacy langpicker-nativebridge exploit for firmwares 5.14.3 – 5.16.2.1.1 (uses custom LanguageBreak hotfix).',
    automationType: 'usb-payload',
    requiresRegistration: false,
    requiresAds: false,
    requiresWifi: false,
    usesModernStack: false,
    payloadSource: {
      type: 'github-release',
      owner: 'notmarek',
      repo: 'LanguageBreak',
      assetPattern: /\.zip$/i,
      extractFormat: 'zip',
      targetSubdir: '',
      preserveHidden: true,
    },
    isCompatible({ firmware }) {
      return isFirmwareInRange(firmware, '5.14.3', '5.16.2.1.1');
    },
    manualSteps: [
      'Download & copy LanguageBreak files to Kindle root using KindleModder.',
      'Follow the exact language-picker sequence in the LanguageBreak guide on your Kindle.',
      'Install update_hotfix_languagebreak.bin via Settings -> Update Your Kindle.',
    ],
  },
  {
    id: 'watchthis',
    name: 'WatchThis',
    guideUrl: 'https://kindlemodding.org/jailbreaking/WatchThis/',
    summary: 'Legacy demo-mode exploit (;enter_demo) for firmwares 5.12.2.2 and 5.13.4 – 5.14.2.',
    automationType: 'manual-usb-guide',
    requiresRegistration: false,
    requiresAds: false,
    requiresWifi: false,
    usesModernStack: false,
    payloadSource: null,
    isCompatible({ firmware }) {
      return (
        compareFirmware(firmware, '5.12.2.2') === 0 ||
        isFirmwareInRange(firmware, '5.13.4', '5.14.2')
      );
    },
    manualSteps: [
      'Factory reset your Kindle and skip initial Wi-Fi setup.',
      'Enter ;enter_demo in the search bar to enter demo mode, then reboot.',
      'Copy WatchThis payload files onto the Kindle root via USB and trigger the demo exploit.',
      'Install update_hotfix_watchthis_custom.bin via Settings -> Update Your Kindle.',
    ],
  },
  {
    id: 'spidercat',
    name: 'SpiderCat',
    guideUrl: 'https://kindlemodding.org/spidercat',
    summary: 'Exploit book sideloaded into documents/ or downloaded in Kindle browser.',
    automationType: 'on-device-book',
    requiresRegistration: false,
    requiresAds: false,
    requiresWifi: true,
    usesModernStack: false,
    payloadSource: null,
    isCompatible({ firmware }) {
      return isFirmwareInRange(firmware, '5.15.0', '5.18.0');
    },
    manualSteps: [
      'Open https://kindlemodding.org/spidercat in the Kindle browser (or sideload the SpiderCat file into documents/ via USB).',
      'Keep Wi-Fi enabled and open the SpiderCat book in your library.',
      'Wait for the blank screen to finish executing.',
    ],
  },
];

/**
 * Evaluate which jailbreak methods match the user's device configuration.
 * Returns { recommended, alternatives, warnings }.
 */
function findMatchingJailbreaks(profile) {
  const { serial, modelId, firmware, isRegistered = true, hasAds = false } = profile;
  const warnings = [];

  if (!firmware) {
    return {
      recommended: null,
      alternatives: [],
      warnings: ['Enter your exact Kindle Firmware Version (Settings -> Device Options -> Device Info).'],
    };
  }

  const matches = JAILBREAK_METHODS.filter((method) =>
    method.isCompatible({ serial, modelId, firmware, isRegistered, hasAds })
  );

  // Give helpful hints when a method *almost* matches (e.g., AdBreak when ads disabled, or WinterBreak when unregistered)
  if (isFirmwareInRange(firmware, '5.18.1', '5.18.5.0.1') && !hasAds && modelId !== 'KS' && modelId !== 'KS2' && modelId !== 'CS') {
    warnings.push(
      'Firmware 5.18.1–5.18.5.0.1 supports AdBreak if you temporarily enable Special Offers (lockscreen ads) on your Amazon account.'
    );
  }
  const cmp18 = compareFirmware(firmware, '5.18.1');
  if (cmp18 !== null && cmp18 < 0 && isRegistered === false) {
    warnings.push(
      'WinterBreak requires a registered Kindle; if unregistered, try WinterBreak2 (for < 5.16.4) or register first with storage filled to block OTAs.'
    );
  }

  if (matches.length === 0) {
    warnings.push(
      `No automated match found for firmware ${firmware}${modelId ? ` (${modelId})` : ''}. Double-check your firmware string and check https://kindlemodding.org for newly added exploits.`
    );
  }

  return {
    recommended: matches[0] || null,
    alternatives: matches.slice(1),
    warnings,
  };
}

module.exports = {
  JAILBREAK_METHODS,
  findMatchingJailbreaks,
};
