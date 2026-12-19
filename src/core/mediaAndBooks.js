const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { copyPayloadToKindle, resolveTarget } = require('./kindleTransport');
const { assertSafeKindleRoot } = require('./usbOperations');

const KINDLE_RESOLUTIONS = {
  KT2: { width: 600, height: 800 },
  KT3: { width: 600, height: 800 },
  KT4: { width: 600, height: 800 },
  PW2: { width: 758, height: 1024 },
  PW3: { width: 1072, height: 1448 },
  KV: { width: 1072, height: 1448 },
  KOA: { width: 1072, height: 1448 },
  KOA1: { width: 1072, height: 1448 },
  PW4: { width: 1072, height: 1448 },
  KT5: { width: 1072, height: 1448 },
  KT6: { width: 1072, height: 1448 },
  KOA2: { width: 1264, height: 1680 },
  KOA3: { width: 1264, height: 1680 },
  PW5: { width: 1236, height: 1648 },
  PW6: { width: 1264, height: 1680 },
  CS: { width: 1264, height: 1680 },
  KS: { width: 1860, height: 2480 },
  KS2: { width: 1860, height: 2480 },
};

function getScreenResolutionForModel(modelId) {
  const key = String(modelId || '').toUpperCase();
  return KINDLE_RESOLUTIONS[key] || { width: 1072, height: 1448 };
}

/**
 * Save a converted PNG screensaver buffer onto Kindle (`linkss/screensavers` and `koreader/screensavers`).
 */
async function installScreensaverPng(target, { fileName, pngBase64, workDir, installToKoreader = true }) {
  const resolved = resolveTarget(target);
  const safeName = `${path.basename(fileName, path.extname(fileName)).replace(/[^a-z0-9_-]+/gi, '_')}.png`;
  const stageDir = path.join(workDir, 'staging', 'screensavers');
  fs.mkdirSync(stageDir, { recursive: true });
  const localPng = path.join(stageDir, safeName);
  fs.writeFileSync(localPng, Buffer.from(pngBase64, 'base64'));

  await copyPayloadToKindle(resolved, localPng, 'linkss/screensavers');
  if (installToKoreader) {
    if (!resolved.rootPath || fs.existsSync(path.join(resolved.rootPath, 'koreader'))) {
      await copyPayloadToKindle(resolved, localPng, 'koreader/screensavers');
    }
  }
  return { fileName: safeName };
}

/**
 * Install custom .ttf/.otf font files into Kindle `fonts/` (creating USE_ALT_FONTS) and `koreader/fonts/`.
 */
async function installCustomFonts(target, fontFilePaths, workDir) {
  const resolved = resolveTarget(target);
  const valid = (fontFilePaths || []).filter((p) => /\.(ttf|otf)$/i.test(p) && fs.existsSync(p));
  if (valid.length === 0) {
    throw new Error('Select at least one .ttf or .otf font file.');
  }

  const stageFlagDir = path.join(workDir, 'staging', 'font-flag');
  fs.mkdirSync(stageFlagDir, { recursive: true });
  const altFontsFlag = path.join(stageFlagDir, 'USE_ALT_FONTS');
  fs.writeFileSync(altFontsFlag, '');
  await copyPayloadToKindle(resolved, altFontsFlag, '');

  const installed = [];
  for (const fontPath of valid) {
    await copyPayloadToKindle(resolved, fontPath, 'fonts');
    if (!resolved.rootPath || fs.existsSync(path.join(resolved.rootPath, 'koreader'))) {
      await copyPayloadToKindle(resolved, fontPath, 'koreader/fonts');
    }
    installed.push(path.basename(fontPath));
  }
  return { installed };
}

/**
 * Detect whether Calibre's `ebook-convert` CLI is installed on the host PC.
 */
function detectCalibreConvert() {
  return new Promise((resolve) => {
    const candidates =
      process.platform === 'win32'
        ? ['ebook-convert', 'C:\\Program Files\\Calibre2\\ebook-convert.exe', 'C:\\Program Files (x86)\\Calibre2\\ebook-convert.exe']
        : ['ebook-convert', '/Applications/calibre.app/Contents/MacOS/ebook-convert'];

    const tryNext = (idx) => {
      if (idx >= candidates.length) {
        resolve({ installed: false, binary: null });
        return;
      }
      const bin = candidates[idx];
      execFile(bin, ['--version'], { windowsHide: true, timeout: 4000 }, (err, stdout) => {
        if (!err) {
          resolve({ installed: true, binary: bin, version: stdout.trim().split('\n')[0] });
        } else {
          tryNext(idx + 1);
        }
      });
    };
    tryNext(0);
  });
}

function convertBookWithCalibre(binary, inputPath, outDir, targetExt = '.azw3') {
  return new Promise((resolve, reject) => {
    const base = path.basename(inputPath, path.extname(inputPath));
    const outPath = path.join(outDir, `${base}${targetExt}`);
    execFile(binary, [inputPath, outPath], { windowsHide: true, timeout: 120000 }, (err, _out, stderr) => {
      if (err) {
        reject(new Error(stderr || err.message));
        return;
      }
      resolve(outPath);
    });
  });
}

/**
 * Sideload book files (.epub, .pdf, .cbz, .cbr, .mobi, .azw3, .kfx) onto Kindle,
 * optionally converting .epub/.cbz to .azw3 if Calibre is available.
 */
async function sideloadBooks(target, bookPaths, { convertToAzw3 = false, targetSubdir = 'documents', workDir }) {
  const resolved = resolveTarget(target);
  const valid = (bookPaths || []).filter((p) =>
    /\.(epub|pdf|cbz|cbr|mobi|azw3|azw|kfx|txt)$/i.test(p) && fs.existsSync(p)
  );
  if (valid.length === 0) {
    throw new Error('No supported book files selected (.epub, .pdf, .cbz, .mobi, .azw3, .kfx).');
  }

  let calibre = null;
  if (convertToAzw3) {
    calibre = await detectCalibreConvert();
    if (!calibre.installed) {
      throw new Error('Calibre ebook-convert not found on this PC. Uncheck "Convert to AZW3" to copy directly.');
    }
  }

  const stageDir = path.join(workDir, 'staging', 'books');
  fs.mkdirSync(stageDir, { recursive: true });

  const copied = [];
  for (const bookPath of valid) {
    let toSend = bookPath;
    if (convertToAzw3 && /\.(epub|cbz|mobi)$/i.test(bookPath)) {
      toSend = await convertBookWithCalibre(calibre.binary, bookPath, stageDir, '.azw3');
    }
    await copyPayloadToKindle(resolved, toSend, targetSubdir);
    copied.push(path.basename(toSend));
  }
  return { copied, targetSubdir };
}

/**
 * Repair corrupt/zero-byte book cover thumbnails in `system/thumbnails` and inspect/clean
 * missing entries in KOReader collections (`koreader/settings/collection.lua`).
 */
function repairBookCoversAndCollections(kindleRoot) {
  const safeRoot = assertSafeKindleRoot(kindleRoot);
  const thumbDir = path.join(safeRoot, 'system', 'thumbnails');
  const removedCorruptThumbs = [];

  if (fs.existsSync(thumbDir)) {
    for (const entry of fs.readdirSync(thumbDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const full = path.join(thumbDir, entry.name);
      const st = fs.statSync(full);
      if (st.size === 0 || (st.size < 32 && /\.jpg$/i.test(entry.name))) {
        fs.unlinkSync(full);
        removedCorruptThumbs.push(entry.name);
      }
    }
  }

  const collectionFile = path.join(safeRoot, 'koreader', 'settings', 'collection.lua');
  let collectionCount = 0;
  let prunedMissingBooks = 0;
  if (fs.existsSync(collectionFile)) {
    const raw = fs.readFileSync(collectionFile, 'utf8');
    const lines = raw.split('\n');
    const kept = [];
    for (const line of lines) {
      const m = line.match(/\["file"\]\s*=\s*"([^"]+)"/);
      if (m) {
        collectionCount += 1;
        const rel = m[1].replace(/^\/mnt\/us\/?/i, '');
        if (rel && !fs.existsSync(path.join(safeRoot, rel))) {
          prunedMissingBooks += 1;
          continue;
        }
      }
      kept.push(line);
    }
    if (prunedMissingBooks > 0) {
      fs.writeFileSync(collectionFile, kept.join('\n'), 'utf8');
    }
  }

  return {
    removedCorruptThumbs,
    collectionEntriesScanned: collectionCount,
    prunedMissingBooks,
  };
}

module.exports = {
  KINDLE_RESOLUTIONS,
  detectCalibreConvert,
  getScreenResolutionForModel,
  installCustomFonts,
  installScreensaverPng,
  repairBookCoversAndCollections,
  sideloadBooks,
};
