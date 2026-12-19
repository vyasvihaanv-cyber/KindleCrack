const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const AdmZip = require('adm-zip');
const tar = require('tar');

const USER_AGENT = 'KindleModder/1.0 (https://kindlemodding.org companion)';

/**
 * Fetch JSON metadata from GitHub Releases API for a given repo.
 * @param {string} owner
 * @param {string} repo
 */
async function fetchLatestGithubRelease(owner, repo) {
  const url = `https://api.github.com/repos/${owner}/${repo}/releases/latest`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': USER_AGENT,
    },
  });
  if (!res.ok) {
    throw new Error(`GitHub API error (${res.status}) fetching ${owner}/${repo}: ${res.statusText}`);
  }
  return res.json();
}

/**
 * Resolve the matching asset URL and metadata from a GitHub release.
 * @param {string} owner
 * @param {string} repo
 * @param {RegExp} assetPattern
 */
async function resolveGithubReleaseAsset(owner, repo, assetPattern) {
  const release = await fetchLatestGithubRelease(owner, repo);
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const matched = assets.find((a) => assetPattern.test(a.name));
  if (!matched) {
    const names = assets.map((a) => a.name).join(', ') || 'none';
    throw new Error(
      `No asset matching ${assetPattern} in ${owner}/${repo} release ${release.tag_name}. Available: ${names}`
    );
  }
  return {
    tag: release.tag_name,
    name: matched.name,
    size: matched.size,
    downloadUrl: matched.browser_download_url,
    htmlUrl: release.html_url,
  };
}

/**
 * Download a file over HTTPS to `destPath` with progress callbacks.
 * @param {string} url
 * @param {string} destPath
 * @param {object} options
 */
async function downloadFile(url, destPath, options = {}) {
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
  const force = Boolean(options.force);

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  if (!force && fs.existsSync(destPath) && fs.statSync(destPath).size > 0) {
    return { path: destPath, cached: true, bytes: fs.statSync(destPath).size };
  }

  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`Download failed (${res.status}) for ${url}: ${res.statusText}`);
  }

  const totalBytes = Number(res.headers.get('content-length')) || 0;
  const tempPath = `${destPath}.downloading`;
  const writer = fs.createWriteStream(tempPath);

  let downloadedBytes = 0;
  try {
    const reader = res.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      downloadedBytes += value.byteLength;
      await new Promise((resolve, reject) => {
        writer.write(Buffer.from(value), (err) => (err ? reject(err) : resolve()));
      });
      onProgress({
        downloadedBytes,
        totalBytes,
        percent: totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : null,
      });
    }
    await new Promise((resolve, reject) => {
      writer.end((err) => (err ? reject(err) : resolve()));
    });
    fs.renameSync(tempPath, destPath);
    return { path: destPath, cached: false, bytes: downloadedBytes };
  } catch (err) {
    writer.destroy();
    if (fs.existsSync(tempPath)) {
      fs.rmSync(tempPath, { force: true });
    }
    throw err;
  }
}

/**
 * Extract `.zip`, `.tar.gz`/`.tgz`, or `.tar.xz` cleanly to `extractDir`.
 * Uses adm-zip for zip, node-tar for tar.gz/tgz, and Windows built-in tar.exe for tar.xz.
 * @param {string} archivePath
 * @param {string} extractDir
 */
async function extractArchive(archivePath, extractDir) {
  if (fs.existsSync(extractDir)) {
    fs.rmSync(extractDir, { recursive: true, force: true });
  }
  fs.mkdirSync(extractDir, { recursive: true });

  const lower = archivePath.toLowerCase();
  if (lower.endsWith('.zip')) {
    const zip = new AdmZip(archivePath);
    zip.extractAllTo(extractDir, true);
    return extractDir;
  }

  if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) {
    await tar.x({ file: archivePath, cwd: extractDir });
    return extractDir;
  }

  if (lower.endsWith('.tar.xz') || lower.endsWith('.txz') || lower.endsWith('.tar')) {
    await new Promise((resolve, reject) => {
      execFile('tar.exe', ['-xf', archivePath, '-C', extractDir], { windowsHide: true }, (err, _out, stderr) => {
        if (err) {
          reject(new Error(`Archive extraction failed: ${stderr || err.message}`));
          return;
        }
        resolve();
      });
    });
    return extractDir;
  }

  throw new Error(`Unsupported archive format: ${path.basename(archivePath)}`);
}

/**
 * If an archive extracts into a single wrapper directory (that isn't a Kindle root folder),
 * return that inner directory so copying places contents cleanly at the Kindle root.
 * @param {string} extractDir
 * @returns {string}
 */
function unwrapSingleRootFolder(extractDir) {
  const kindleTopFolders = new Set([
    '.assets',
    '.active_content_sandbox',
    'extensions',
    'mrpackages',
    'documents',
    'koreader',
    'winterbreak2',
  ]);
  const entries = fs.readdirSync(extractDir, { withFileTypes: true });
  if (entries.length === 1 && entries[0].isDirectory() && !kindleTopFolders.has(entries[0].name)) {
    return path.join(extractDir, entries[0].name);
  }
  return extractDir;
}

module.exports = {
  downloadFile,
  extractArchive,
  fetchLatestGithubRelease,
  resolveGithubReleaseAsset,
  unwrapSingleRootFolder,
};
