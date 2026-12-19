const fs = require('fs');
const path = require('path');
const { assertSafeKindleRoot, backupDirectory, copyRecursiveSync } = require('./usbOperations');
const {
  downloadFile,
  extractArchive,
  resolveGithubReleaseAsset,
  unwrapSingleRootFolder,
} = require('./downloader');

/**
 * Recursively find all files matching `targetFileName` (case-insensitive) inside `dir`.
 * @param {string} dir
 * @param {string} targetFileName
 * @returns {string[]}
 */
function findFilesRecursive(dir, targetFileName) {
  const matches = [];
  const lowerTarget = targetFileName.toLowerCase();
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      matches.push(...findFilesRecursive(full, targetFileName));
    } else if (entry.isFile() && entry.name.toLowerCase() === lowerTarget) {
      matches.push(full);
    }
  }
  return matches;
}

/**
 * Replace every `details.html` inside `assetsDir` with `adbreakHtmlPath`
 * (cross-platform equivalent of AdBreak's replace.bat).
 * @param {string} assetsDir
 * @param {string} adbreakHtmlPath
 * @returns {{ replacedCount: number, replacedPaths: string[] }}
 */
function replaceAdDetailsHtml(assetsDir, adbreakHtmlPath) {
  if (!fs.existsSync(adbreakHtmlPath)) {
    throw new Error(`Missing adbreak.html payload at ${adbreakHtmlPath}`);
  }
  const detailFiles = findFilesRecursive(assetsDir, 'details.html');
  for (const detailPath of detailFiles) {
    fs.copyFileSync(adbreakHtmlPath, detailPath);
  }
  return {
    replacedCount: detailFiles.length,
    replacedPaths: detailFiles,
  };
}

/**
 * Execute the full automated AdBreak USB workflow on a connected Kindle.
 * @param {string} kindleRoot
 * @param {object} context { workDir, backupDir, onLog }
 */
async function runAutomatedAdBreak(kindleRoot, context) {
  const safeRoot = assertSafeKindleRoot(kindleRoot);
  const log = typeof context.onLog === 'function' ? context.onLog : () => {};
  const kindleAssetsDir = path.join(safeRoot, '.assets');

  if (!fs.existsSync(kindleAssetsDir)) {
    throw new Error(
      'No .assets folder found on Kindle. Enable Special Offers (ads), connect briefly to Wi-Fi, tap "View all ads" on the Kindle, then turn Airplane Mode ON and reconnect USB.'
    );
  }

  log('Backing up original .assets folder...');
  const backupPath = backupDirectory(kindleAssetsDir, context.backupDir, 'adbreak_assets');
  log(`Backup saved to: ${backupPath}`);

  log('Resolving latest KindleModding/AdBreak release...');
  const asset = await resolveGithubReleaseAsset('KindleModding', 'AdBreak', /\.zip$/i);
  const archivePath = path.join(context.workDir, 'cache', `AdBreak_${asset.tag}_${asset.name}`);

  log(`Downloading ${asset.name} (${asset.tag})...`);
  await downloadFile(asset.downloadUrl, archivePath);

  const extractBase = path.join(context.workDir, 'staging', 'adbreak_extract');
  await extractArchive(archivePath, extractBase);
  const payloadDir = unwrapSingleRootFolder(extractBase);

  const stagedAssets = path.join(context.workDir, 'staging', 'adbreak_assets');
  if (fs.existsSync(stagedAssets)) {
    fs.rmSync(stagedAssets, { recursive: true, force: true });
  }
  log('Copying .assets to local staging directory...');
  copyRecursiveSync(kindleAssetsDir, stagedAssets);

  log('Merging AdBreak payload into staged .assets...');
  copyRecursiveSync(payloadDir, stagedAssets);

  const adbreakHtmlCandidates = findFilesRecursive(stagedAssets, 'adbreak.html');
  if (adbreakHtmlCandidates.length === 0) {
    throw new Error('Could not find adbreak.html inside the extracted AdBreak release.');
  }

  const { replacedCount } = replaceAdDetailsHtml(stagedAssets, adbreakHtmlCandidates[0]);
  if (replacedCount === 0) {
    throw new Error(
      'No details.html files were found inside .assets. Tap "View all ads" on your Kindle while briefly online so ad assets download first.'
    );
  }
  log(`Replaced ${replacedCount} details.html file(s) with adbreak.html.`);

  log('Writing patched .assets back to Kindle...');
  copyRecursiveSync(stagedAssets, kindleAssetsDir);
  log('AdBreak injection complete! Eject Kindle and tap a lockscreen ad via "View all ads".');

  return {
    tag: asset.tag,
    backupPath,
    replacedCount,
  };
}

module.exports = {
  findFilesRecursive,
  replaceAdDetailsHtml,
  runAutomatedAdBreak,
};
