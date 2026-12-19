const { compareFirmware } = require('./versionUtils');

const REPO_OWNER = 'vyasvihaanv-cyber';
const REPO_NAME = 'KindleCrack';
const USER_AGENT = 'KindleCrack/1.1 (https://github.com/vyasvihaanv-cyber/KindleCrack)';

/**
 * Check GitHub Releases for a newer version of KindleCrack.
 * @param {string} currentVersion
 */
async function checkForAppUpdate(currentVersion) {
  const url = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': USER_AGENT,
    },
  });
  if (!res.ok) {
    throw new Error(`Update check failed (${res.status}): ${res.statusText}`);
  }
  const release = await res.json();
  const latestVersion = String(release.tag_name || '').replace(/^v/i, '');
  const cmp = compareFirmware(currentVersion, latestVersion);
  const updateAvailable = cmp !== null ? cmp < 0 : false;
  const assets = Array.isArray(release.assets) ? release.assets : [];

  return {
    updateAvailable,
    currentVersion,
    latestVersion,
    releaseUrl: release.html_url,
    releaseNotes: release.body || '',
    portableDownloadUrl:
      assets.find((a) => /portable.*\.exe$/i.test(a.name))?.browser_download_url || null,
    setupDownloadUrl:
      assets.find((a) => /setup.*\.exe$/i.test(a.name))?.browser_download_url || null,
  };
}

module.exports = {
  checkForAppUpdate,
};
