const fs = require('fs');
const path = require('path');
const { compareFirmware } = require('./versionUtils');
const { autoSnapshotBeforeRiskyWrite } = require('./deviceVault');
const {
  copyPayloadToKindle,
  createLegacyOtaBlockerAny,
  resolveTarget,
} = require('./kindleTransport');
const {
  downloadFile,
  extractArchive,
  resolveGithubReleaseAsset,
  unwrapSingleRootFolder,
} = require('./downloader');

const USER_AGENT = 'KindleCrack/1.0 (https://kindlemodding.org companion)';

/**
 * Fetch a page from kindlemodding.org and extract matching download URLs.
 * @param {string} pageUrl
 * @param {RegExp} linkPattern
 * @returns {Promise<string[]>}
 */
async function scrapeKindleModdingLinks(pageUrl, linkPattern) {
  try {
    const res = await fetch(pageUrl, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) return [];
    const html = await res.text();
    const matches = [];
    const hrefRegex = /href=["']([^"']+)["']/gi;
    let m;
    while ((m = hrefRegex.exec(html)) !== null) {
      const href = m[1];
      if (linkPattern.test(href)) {
        const resolved = href.startsWith('http') ? href : new URL(href, pageUrl).toString();
        if (!matches.includes(resolved)) matches.push(resolved);
      }
    }
    return matches;
  } catch {
    return [];
  }
}

/**
 * Download & stage a jailbreak payload (GitHub release or direct archive URL),
 * or download & extract an external helper (like Shadow / SpringBreak) on PC.
 * Supports both Mass Storage and MTP targets.
 */
async function installUsbJailbreakPayload(method, target, context) {
  const log = typeof context.onLog === 'function' ? context.onLog : () => {};
  const src = method.payloadSource;
  if (!src) {
    throw new Error(`${method.name} does not have an automated download source.`);
  }

  let downloadUrl;
  let archiveName;
  let tag = 'latest';

  if (src.type === 'github-release') {
    log(`Checking latest release for ${src.owner}/${src.repo}...`);
    const asset = await resolveGithubReleaseAsset(src.owner, src.repo, src.assetPattern);
    downloadUrl = asset.downloadUrl;
    archiveName = `${method.id}_${asset.tag}_${asset.name}`;
    tag = asset.tag;
  } else if (src.type === 'direct-archive') {
    downloadUrl = src.url;
    archiveName = `${method.id}_${src.archiveName || 'payload.zip'}`;
  } else {
    throw new Error(`Unsupported payload source type: ${src.type}`);
  }

  const cachePath = path.join(context.workDir, 'cache', archiveName);
  log(`Downloading ${archiveName}...`);
  await downloadFile(downloadUrl, cachePath);

  const stageDir = path.join(context.workDir, 'staging', `${method.id}_extract`);
  log('Extracting payload locally on PC (safe staging)...');
  await extractArchive(cachePath, stageDir);

  const payloadDir = unwrapSingleRootFolder(stageDir);

  if (method.automationType === 'external-helper') {
    let exePath = null;
    if (src.executablePattern) {
      const findExe = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            const found = findExe(full);
            if (found) return found;
          } else if (entry.isFile() && src.executablePattern.test(entry.name)) {
            return full;
          }
        }
        return null;
      };
      exePath = findExe(payloadDir);
    }
    log(`${method.name} extracted to: ${payloadDir}`);
    return {
      mode: 'external-helper',
      tag,
      assetName: archiveName,
      extractedDir: payloadDir,
      exePath,
    };
  }

  const resolvedTarget = resolveTarget(target);
  log(`Copying files (including hidden dotfiles) to Kindle (${resolvedTarget.mode})...`);
  const stats = await copyPayloadToKindle(resolvedTarget, payloadDir, src.targetSubdir || '');
  log(`Copied ${method.name} payload (${stats.filesCopied} file(s) / ${resolvedTarget.mode}).`);

  return {
    mode: 'usb-payload',
    tag,
    assetName: archiveName,
    ...stats,
  };
}

/**
 * Download and copy Update_hotfix_universal.bin from KindleModding/Hotfix to Kindle root.
 */
async function installUniversalHotfix(target, context) {
  const resolvedTarget = resolveTarget(target);
  if (resolvedTarget.rootPath && context.backupDir) {
    autoSnapshotBeforeRiskyWrite(resolvedTarget.rootPath, context.backupDir, context.serial, 'pre_hotfix');
  }
  const log = typeof context.onLog === 'function' ? context.onLog : () => {};

  log('Resolving latest KindleModding/Hotfix release...');
  const asset = await resolveGithubReleaseAsset(
    'KindleModding',
    'Hotfix',
    /Update_hotfix.*\.bin$/i
  );
  const cachePath = path.join(context.workDir, 'cache', `hotfix_${asset.tag}_${asset.name}`);

  log(`Downloading ${asset.name} (${asset.tag})...`);
  await downloadFile(asset.downloadUrl, cachePath);

  const stageHotfix = path.join(context.workDir, 'staging', 'hotfix');
  fs.mkdirSync(stageHotfix, { recursive: true });
  const stagedBin = path.join(stageHotfix, asset.name);
  fs.copyFileSync(cachePath, stagedBin);

  await copyPayloadToKindle(resolvedTarget, stagedBin, '');
  log(`Copied ${asset.name} to Kindle root. Next: Settings -> Update Your Kindle, then run the Hotfix booklet.`);

  return {
    tag: asset.tag,
    fileName: asset.name,
  };
}

/**
 * Download and install MRPI + KUAL onto the Kindle root.
 */
async function installKualAndMrpi(target, options) {
  const resolvedTarget = resolveTarget(target);
  const log = typeof options.onLog === 'function' ? options.onLog : () => {};
  const firmware = options.firmware || '5.16.0';
  const useCoplate = compareFirmware(firmware, '5.9.0') !== -1;
  const isKhf = compareFirmware(firmware, '5.16.3') >= 0;

  log('Resolving official MRPI & KUAL packages from kindlemodding.org...');
  const pages = [
    'https://kindlemodding.org/jailbreaking/Legacy/post-jailbreak/installing-kual-mrpi/',
    'https://kindlemodding.org/jailbreaking/post-jailbreak/kual-mrpi/',
  ];

  let mrpiLinks = [];
  let kualLinks = [];
  for (const page of pages) {
    if (mrpiLinks.length === 0) {
      mrpiLinks = await scrapeKindleModdingLinks(page, /(kual-mrinstaller|mrpi).*\.(tar\.xz|zip|tar\.gz)$/i);
    }
    if (kualLinks.length === 0) {
      kualLinks = await scrapeKindleModdingLinks(page, /KUAL.*\.(tar\.xz|zip|tar\.gz)$/i);
    }
    if (mrpiLinks.length > 0 && kualLinks.length > 0) break;
  }

  const mrpiUrl =
    mrpiLinks.find((u) => (isKhf ? /khf/i.test(u) : !/khf/i.test(u))) ||
    mrpiLinks[0] ||
    (isKhf
      ? 'https://kindlemodding.org/jailbreaking/Legacy/post-jailbreak/installing-kual-mrpi/kual-mrinstaller-khf.zip'
      : 'https://kindlemodding.org/jailbreaking/Legacy/post-jailbreak/installing-kual-mrpi/kual-mrinstaller-1.7.N-r19303.zip');

  const kualUrl =
    kualLinks.find((u) => (useCoplate ? /coplate|khf/i.test(u) : !/coplate/i.test(u))) ||
    kualLinks[0] ||
    'https://fw.notmarek.com/khf/KUAL-v2.7.37-g1e91d75-20250419.tar.xz';

  const mrpiArchive = path.join(options.workDir, 'cache', path.basename(new URL(mrpiUrl).pathname));
  log(`Downloading MRPI from ${mrpiUrl}...`);
  await downloadFile(mrpiUrl, mrpiArchive);

  const mrpiStage = path.join(options.workDir, 'staging', 'mrpi');
  await extractArchive(mrpiArchive, mrpiStage);
  const mrpiRoot = unwrapSingleRootFolder(mrpiStage);
  await copyPayloadToKindle(resolvedTarget, mrpiRoot, '');
  log('Copied MRPI (extensions + mrpackages) to Kindle.');

  const kualArchive = path.join(options.workDir, 'cache', path.basename(new URL(kualUrl).pathname));
  log(`Downloading KUAL from ${kualUrl}...`);
  await downloadFile(kualUrl, kualArchive);

  const kualStage = path.join(options.workDir, 'staging', 'kual');
  await extractArchive(kualArchive, kualStage);
  const kualRoot = unwrapSingleRootFolder(kualStage);

  const candidates = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && /Update_KUALBooklet.*install\.bin$/i.test(entry.name)) {
        candidates.push(full);
      }
    }
  };
  walk(kualRoot);

  const chosenBin =
    candidates.find((p) => (useCoplate ? /coplate/i.test(p) : !/coplate/i.test(p))) || candidates[0];

  if (chosenBin) {
    await copyPayloadToKindle(resolvedTarget, chosenBin, 'mrpackages');
    log(`Placed ${path.basename(chosenBin)} into mrpackages/. Eject Kindle and type ";log mrpi" in the search bar!`);
    return { installedType: 'mrpi-booklet', file: path.basename(chosenBin), mrpiUrl, kualUrl };
  }

  await copyPayloadToKindle(resolvedTarget, kualRoot, 'documents');
  log('Copied KUAL package into documents/.');
  return { installedType: 'documents-kual', mrpiUrl, kualUrl };
}

/**
 * Install OTA blocker appropriate for the Kindle's firmware version.
 */
async function installOtaBlocker(target, options) {
  const resolvedTarget = resolveTarget(target);
  const log = typeof options.onLog === 'function' ? options.onLog : () => {};
  const firmware = options.firmware || '5.16.0';

  if (compareFirmware(firmware, '5.11.0') < 0) {
    const res = await createLegacyOtaBlockerAny(resolvedTarget);
    log(res.message);
    return { method: 'legacy-dummy', ...res };
  }

  log('Fetching official renameotabin package from kindlemodding.org...');
  const pages = [
    'https://kindlemodding.org/jailbreaking/Legacy/post-jailbreak/disable-ota/',
    'https://kindlemodding.org/jailbreaking/post-jailbreak/disable-ota.html',
  ];
  let links = [];
  for (const page of pages) {
    links = await scrapeKindleModdingLinks(page, /renameotabin.*\.(zip|tar\.gz|tar\.xz)$/i);
    if (links.length > 0) break;
  }

  const downloadUrl =
    links[0] ||
    'https://kindlemodding.org/jailbreaking/Legacy/post-jailbreak/renameotabin.zip';

  const cachePath = path.join(options.workDir, 'cache', 'renameotabin.zip');
  log(`Downloading renameotabin from ${downloadUrl}...`);
  await downloadFile(downloadUrl, cachePath);

  const stageDir = path.join(options.workDir, 'staging', 'renameotabin');
  await extractArchive(cachePath, stageDir);

  const topEntries = fs.readdirSync(stageDir, { withFileTypes: true });
  const hasNamedFolder =
    topEntries.length === 1 && topEntries[0].isDirectory() && /renameotabin/i.test(topEntries[0].name);

  if (hasNamedFolder) {
    await copyPayloadToKindle(resolvedTarget, stageDir, 'extensions');
  } else {
    await copyPayloadToKindle(resolvedTarget, stageDir, 'extensions/renameotabin');
  }

  log('Installed renameotabin into extensions/. In KUAL: Rename OTA Binaries -> Rename.');
  return { method: 'renameotabin', downloadUrl };
}

/**
 * Download and install the appropriate KOReader Kindle build via USB/MTP:
 * - firmware >= 5.16.3 -> koreader-kindlehf-*.zip
 * - firmware < 5.16.3  -> koreader-kindlepw2-*.zip
 */
async function installKoreaderUsb(target, options) {
  const resolvedTarget = resolveTarget(target);
  const log = typeof options.onLog === 'function' ? options.onLog : () => {};
  const firmware = options.firmware || '5.16.3';
  const useHardFloat = compareFirmware(firmware, '5.16.3') >= 0;
  const assetPattern = useHardFloat
    ? /^koreader-kindlehf-v.*\.zip$/i
    : /^koreader-kindlepw2-v.*\.zip$/i;

  log(
    `Resolving latest KOReader release (${useHardFloat ? 'kindlehf >= 5.16.3' : 'kindlepw2 < 5.16.3'})...`
  );
  const asset = await resolveGithubReleaseAsset('koreader', 'koreader', assetPattern);
  const cachePath = path.join(options.workDir, 'cache', asset.name);

  log(`Downloading ${asset.name} (${asset.tag})...`);
  await downloadFile(asset.downloadUrl, cachePath);

  const stageDir = path.join(options.workDir, 'staging', 'koreader');
  log('Extracting KOReader archive...');
  await extractArchive(cachePath, stageDir);

  const payloadDir = unwrapSingleRootFolder(stageDir);
  log('Copying KOReader files to Kindle...');
  const stats = await copyPayloadToKindle(resolvedTarget, payloadDir, '');
  log(`KOReader ${asset.tag} installed! Launch it from KUAL or your library.`);

  return {
    tag: asset.tag,
    variant: useHardFloat ? 'kindlehf' : 'kindlepw2',
    assetName: asset.name,
    ...stats,
  };
}

module.exports = {
  installKoreaderUsb,
  installKualAndMrpi,
  installOtaBlocker,
  installUniversalHotfix,
  installUsbJailbreakPayload,
  scrapeKindleModdingLinks,
};
