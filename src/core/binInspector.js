const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const tar = require('tar');
const { getModelsList } = require('./modelsCatalog');
const { findMatchingJailbreaks } = require('./jailbreakCatalog');
const { compareFirmware } = require('./versionUtils');
const { VALID_BIN_MAGICS } = require('./deviceVault');

/**
 * Parse Kindle update .bin header (magic + OTAUpdateHeader fields) and inspect payload stream.
 * @param {string} binFilePath
 */
function inspectUpdateBinFull(binFilePath) {
  if (!binFilePath || !fs.existsSync(binFilePath)) {
    throw new Error(`Update file does not exist: ${binFilePath}`);
  }
  const stat = fs.statSync(binFilePath);
  if (stat.size < 64) {
    throw new Error('File is too small to be a valid Kindle .bin package.');
  }

  const readLen = Math.min(stat.size, 4096);
  const fd = fs.openSync(binFilePath, 'r');
  const buf = Buffer.alloc(readLen);
  try {
    fs.readSync(fd, buf, 0, readLen, 0);
  } finally {
    fs.closeSync(fd);
  }

  const magic = buf.subarray(0, 4).toString('ascii');
  const magicDescription = VALID_BIN_MAGICS[magic] || null;
  const isOta = ['FC02', 'FC04', 'FD03', 'FD04', 'FL01'].includes(magic);

  let sourceRevision = null;
  let targetRevision = null;
  let deviceIdHex = null;
  let md5Sum = null;

  if (isOta) {
    // Magic (4 bytes) + OTAUpdateHeader (source_rev:4, target_rev:4, device:2, optional:1, unused:1, md5:32)
    sourceRevision = buf.readUInt32LE(4);
    targetRevision = buf.readUInt32LE(8);
    const devCode = buf.readUInt16LE(12);
    deviceIdHex = `0x${devCode.toString(16).toUpperCase().padStart(2, '0')}`;
    const rawMd5 = buf.subarray(16, 48).toString('ascii').replace(/\0/g, '').trim();
    if (/^[a-f0-9]{32}$/i.test(rawMd5)) {
      md5Sum = rawMd5.toLowerCase();
    }
  }

  // Scan for embedded gzip header (0x1F 0x8B 0x08) to detect unpackable tar.gz payload
  let gzipOffset = -1;
  for (let i = 4; i < Math.min(readLen - 3, 1024); i++) {
    if (buf[i] === 0x1f && buf[i + 1] === 0x8b && buf[i + 2] === 0x08) {
      gzipOffset = i;
      break;
    }
  }

  return {
    fileName: path.basename(binFilePath),
    filePath: binFilePath,
    sizeBytes: stat.size,
    magic,
    magicDescription,
    isValidHeader: Boolean(magicDescription),
    sourceRevision,
    targetRevision,
    deviceIdHex,
    md5Sum,
    hasEmbeddedGzip: gzipOffset >= 0,
    gzipOffset,
  };
}

/**
 * Unpack a Kindle .bin package using `kindletool extract` if installed, or by extracting
 * an unencrypted embedded gzip/tar payload into `outDir`.
 */
async function unpackUpdateBin(binFilePath, outDir) {
  const info = inspectUpdateBinFull(binFilePath);
  fs.mkdirSync(outDir, { recursive: true });

  // Try KindleTool first if installed on PATH
  const ktResult = await new Promise((resolve) => {
    execFile('kindletool', ['extract', binFilePath, outDir], { windowsHide: true, timeout: 60000 }, (err) => {
      resolve(!err);
    });
  });

  if (ktResult) {
    return { method: 'kindletool', outDir, files: fs.readdirSync(outDir) };
  }

  if (info.hasEmbeddedGzip && info.gzipOffset > 0) {
    const gzStream = fs.createReadStream(binFilePath, { start: info.gzipOffset });
    await new Promise((resolve, reject) => {
      gzStream
        .pipe(zlib.createGunzip())
        .pipe(tar.x({ cwd: outDir }))
        .on('finish', resolve)
        .on('error', reject);
    });
    return { method: 'embedded-gzip', outDir, files: fs.readdirSync(outDir) };
  }

  throw new Error(
    'Package payload is Amazon-obfuscated/encrypted and `kindletool` was not found on PATH. Install KindleTool to unpack official encrypted OTAs.'
  );
}

/**
 * Lookup official firmware metadata for a Kindle model and evaluate whether moving from
 * `currentFirmware` to `targetFirmware` preserves, gains, or loses jailbreak compatibility.
 */
function evaluateFirmwareTransition(modelId, currentFirmware, targetFirmware) {
  const model = getModelsList().find((m) => m.id === String(modelId || '').toUpperCase());
  if (!model) {
    throw new Error(`Model "${modelId}" not found in official kindles.json.`);
  }

  const currentMatch = currentFirmware
    ? findMatchingJailbreaks({ modelId: model.id, firmware: currentFirmware, isRegistered: true, hasAds: false })
    : null;
  const targetMatch = targetFirmware
    ? findMatchingJailbreaks({ modelId: model.id, firmware: targetFirmware, isRegistered: true, hasAds: false })
    : null;

  let safetyVerdict = 'Select a target firmware version to compare jailbreak compatibility.';
  if (currentFirmware && targetFirmware) {
    const cmp = compareFirmware(targetFirmware, currentFirmware);
    const isDowngrade = cmp !== null && cmp < 0;
    const hasTargetJb = Boolean(targetMatch?.recommended);

    if (isDowngrade) {
      safetyVerdict =
        'Caution: Amazon blocks standard firmware downgrades via Update Your Kindle unless using specialized recovery methods.';
    } else if (hasTargetJb) {
      safetyVerdict = `Safe for jailbreak: ${targetFirmware} supports ${targetMatch.recommended.name}.`;
    } else {
      safetyVerdict = `WARNING: Upgrading to ${targetFirmware} currently has NO listed jailbreak for ${model.id}!`;
    }
  }

  return {
    model: {
      id: model.id,
      name: model.name,
      platform: model.platform,
      board: model.board,
      releaseFirmware: model.raw?.release_firmware || null,
      lastFirmware: model.lastFirmware,
    },
    currentRecommended: currentMatch?.recommended?.name || null,
    targetRecommended: targetMatch?.recommended?.name || null,
    safetyVerdict,
  };
}

module.exports = {
  evaluateFirmwareTransition,
  inspectUpdateBinFull,
  unpackUpdateBin,
};
