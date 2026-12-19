const fs = require('fs');
const path = require('path');
const { compareFirmware } = require('./versionUtils');
const {
  assertSafeKindleRoot,
  copyRecursiveSync,
  createLegacyOtaBlocker,
} = require('./usbOperations');
const {
  downloadFile,
  extractArchive,
  resolveGithubReleaseAsset,
  unwrapSingleRootFolder,
} = require('./downloader');

const USER_AGENT = 'KindleCrack/1.0 (https://kindlemodding.org companion)';

/**
 * Fetch a page from kindlemodding.org and extract matching download URLs.
 * Keeps mirror links resilient to upstream snapshot updates.
 * @param {string} pageUrl
 * @param {RegExp} linkPattern
 * @returns {Promise<string[]>}
 */
async function scrapeKindleModdingLinks(pageUrl, linkPattern) {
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
}

/**
 * Download & stage a jailbreak payload (GitHub release or direct archive URL),
 * or download & extract an external helper (like Shadow / SpringBreak) on PC.
 * @param {object} method Catalog method object
 * @param {string | null} kindleRoot
 * @param {object} context { workDir, onLog }
 */
async function installUsbJailbreakPayload(method, kindleRoot, context) {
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

  const safeRoot = assertSafeKindleRoot(kindleRoot);
  const targetDir = src.targetSubdir ? path.join(safeRoot, src.targetSubdir) : safeRoot;

  log(`Copying files (including hidden dotfiles) to ${targetDir}...`);
  const stats = copyRecursiveSync(payloadDir, targetDir);
  log(`Copied ${stats.filesCopied} file(s) across ${stats.dirsCreated} folder(s).`);

  return {
    mode: 'usb-payload',
    tag,
    assetName: archiveName,
    ...stats,
  };
}

/**
 * Download and copy Update_hotfix_universal.bin from KindleModding/Hotfix to Kindle root.
 * @param {string} kindleRoot
 * @param {object} context { workDir, onLog }
 */
async function installUniversalHotfix(kindleRoot, context) {
  const safeRoot = assertSafeKindleRoot(kindleRoot);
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

  const destPath = path.join(safeRoot, asset.name);
  fs.copyFileSync(cachePath, destPath);
  log(`Copied ${asset.name} to ${destPath}. Next: Settings -> Update Your Kindle, then run the Hotfix booklet.`);

  return {
    tag: asset.tag,
    fileName: asset.name,
    destPath,
  };
}

/**
 * Download and install MRPI + KUAL onto the Kindle root.
 * Resolves official links directly from kindlemodding.org/jailbreaking/post-jailbreak/.
 * @param {string} kindleRoot
 * @param {object} options { firmware, workDir, onLog }
 */
async function installKualAndMrpi(kindleRoot, options) {
  const safeRoot = assertSafeKindleRoot(kindleRoot);
  const log = typeof options.onLog === 'function' ? options.onLog : () => {};
  const firmware = options.firmware || '5.16.0';
  const useCoplate = compareFirmware(firmware, '5.9.0') !== -1;

  log('Fetching official MRPI & KUAL links from kindlemodding.org...');
  const pages = [
    'https://kindlemodding.org/jailbreaking/post-jailbreak/kual-mrpi.html',
    'https://kindlemodding.org/jailbreaking/post-jailbreak/kual-mrpi/',
    'https://kindlemodding.org/jailbreaking/post-jailbreak/',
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

  // Fallback to known Marek / NiLuJe KHF mirror URLs if scraping found nothing
  const mrpiUrl =
    mrpiLinks[0] ||
    (compareFirmware(firmware, '5.16.3') >= 0
      ? 'https://fw.notmarek.com/khf/kual-mrinstaller-khf.tar.xz'
      : 'https://storage.googleapis.com/kual/kual-mrinstaller-1.7.N.tar.xz');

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
  const mrpiCopy = copyRecursiveSync(mrpiRoot, safeRoot);
  log(`Copied MRPI (${mrpiCopy.filesCopied} files) to Kindle root.`);

  const kualArchive = path.join(options.workDir, 'cache', path.basename(new URL(kualUrl).pathname));
  log(`Downloading KUAL from ${kualUrl}...`);
  await downloadFile(kualUrl, kualArchive);

  const kualStage = path.join(options.workDir, 'staging', 'kual');
  await extractArchive(kualArchive, kualStage);
  const kualRoot = unwrapSingleRootFolder(kualStage);

  const mrpackagesDir = path.join(safeRoot, 'mrpackages');
  fs.mkdirSync(mrpackagesDir, { recursive: true });

  // Locate the matching Update_KUALBooklet_*.bin (preferring coplate for >= 5.9)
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

  let chosenBin =
    candidates.find((p) => (useCoplate ? /coplate/i.test(p) : !/coplate/i.test(p))) || candidates[0];

  if (chosenBin) {
    const destBin = path.join(mrpackagesDir, path.basename(chosenBin));
    fs.copyFileSync(chosenBin, destBin);
    log(`Placed ${path.basename(chosenBin)} into mrpackages/. Eject Kindle and type ";log mrpi" in the search bar!`);
    return { installedType: 'mrpi-booklet', file: path.basename(chosenBin), mrpiUrl, kualUrl };
  }

  // Fallback for PEKI / KUAL.sh + KUAL.jar packaging
  const docsDir = path.join(safeRoot, 'documents');
  fs.mkdirSync(docsDir, { recursive: true });
  const copyRes = copyRecursiveSync(kualRoot, docsDir);
  log(`Copied KUAL package (${copyRes.filesCopied} files) into documents/.`);
  return { installedType: 'documents-kual', filesCopied: copyRes.filesCopied, mrpiUrl, kualUrl };
}

/**
 * Install OTA blocker appropriate for the Kindle's firmware version:
 * - <= 5.10.x: creates update.bin.tmp.partial blocker
 * - >= 5.11.x: downloads renameotabin and installs into extensions/renameotabin/
 * @param {string} kindleRoot
 * @param {object} options { firmware, workDir, onLog }
 */
async function installOtaBlocker(kindleRoot, options) {
  const safeRoot = assertSafeKindleRoot(kindleRoot);
  const log = typeof options.onLog === 'function' ? options.onLog : () => {};
  const firmware = options.firmware || '5.16.0';

  if (compareFirmware(firmware, '5.11.0') < 0) {
    const res = createLegacyOtaBlocker(safeRoot);
    log(res.message);
    return { method: 'legacy-dummy', ...res };
  }

  log('Fetching official renameotabin link from kindlemodding.org...');
  const pages = [
    'https://kindlemodding.org/jailbreaking/post-jailbreak/disable-ota.html',
    'https://kindlemodding.org/jailbreaking/post-jailbreak/disable-ota/',
  ];
  let links = [];
  for (const page of pages) {
    links = await scrapeKindleModdingLinks(page, /renameotabin.*\.(zip|tar\.gz|tar\.xz)$/i);
    if (links.length > 0) break;
  }

  const downloadUrl =
    links[0] ||
    'https://github.com/KindleModding/renameotabin/releases/latest/download/renameotabin.zip';

  const cachePath = path.join(options.workDir, 'cache', 'renameotabin.zip');
  log(`Downloading renameotabin from ${downloadUrl}...`);
  await downloadFile(downloadUrl, cachePath);

  const stageDir = path.join(options.workDir, 'staging', 'renameotabin');
  await extractArchive(cachePath, stageDir);

  const extTarget = path.join(safeRoot, 'extensions');
  fs.mkdirSync(extTarget, { recursive: true });

  // Ensure the extracted folder ends up at extensions/renameotabin/
  const topEntries = fs.readdirSync(stageDir, { withFileTypes: true });
  let copied;
  if (topEntries.length === 1 && topEntries[0].isDirectory() && /renameotabin/i.test(topEntries[0].name)) {
    copied = copyRecursiveSync(stageDir, extTarget);
  } else {
    copied = copyRecursiveSync(stageDir, path.join(extTarget, 'renameotabin'));
  }

  log(
    `Installed renameotabin (${copied.filesCopied} files) into extensions/. Next: open KUAL -> Rename OTA Binaries -> Rename.`
  );
  return { method: 'renameotabin', ...copied, downloadUrl };
}

/**
 * Download and install the appropriate KOReader Kindle build via USB:
 * - firmware >= 5.16.3 -> koreader-kindlehf-*.zip
 * - firmware < 5.16.3  -> koreader-kindlepw2-*.zip
 * @param {string} kindleRoot
 * @param {object} options { firmware, workDir, onLog }
 */
async function installKoreaderUsb(kindleRoot, options) {
  const safeRoot = assertSafeKindleRoot(kindleRoot);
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
  log('Copying KOReader files to Kindle root...');
  const stats = copyRecursiveSync(payloadDir, safeRoot);
  log(`KOReader ${asset.tag} installed (${stats.filesCopied} files). Launch it from KUAL!`);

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
