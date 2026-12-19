const fs = require('fs');
const path = require('path');
const { hasKindleMarkers, inspectKindleFilesystem } = require('./deviceDetector');

const FILLER_PREFIX = 'kindlemodder_filler_';
const FILLER_EXT = '.bin';

/**
 * Ensure we never write filler files or destructive operations to a Windows system drive.
 * @param {string} targetRoot
 */
function assertSafeKindleRoot(targetRoot) {
  if (!targetRoot || typeof targetRoot !== 'string') {
    throw new Error('Target Kindle root path is required.');
  }
  const resolved = path.resolve(targetRoot);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Target Kindle path does not exist: ${resolved}`);
  }
  const parsed = path.parse(resolved);
  const sysDrive = (process.env.SystemDrive || 'C:').toUpperCase();
  if (parsed.root.toUpperCase().startsWith(sysDrive) && resolved.toUpperCase() === `${sysDrive}\\`) {
    throw new Error(`Refusing to operate on system drive root (${resolved}).`);
  }
  if (!hasKindleMarkers(resolved)) {
    throw new Error(
      `Target path "${resolved}" does not look like a mounted Kindle root (missing documents/ and system/ or .assets/.active_content_sandbox).`
    );
  }
  return resolved;
}

/**
 * Return free and total bytes on `targetPath` using Node's native statfsSync.
 * @param {string} targetPath
 * @returns {{ totalBytes: number, freeBytes: number }}
 */
function getDiskSpace(targetPath) {
  const stats = fs.statfsSync(targetPath);
  const bsize = Number(stats.bsize);
  return {
    totalBytes: Number(stats.blocks) * bsize,
    freeBytes: Number(stats.bavail) * bsize,
  };
}

/**
 * Recursively copy all files and directories (including hidden dotfiles like .assets
 * and .active_content_sandbox) from `srcDir` into `destDir`.
 * @param {string} srcDir
 * @param {string} destDir
 * @returns {{ filesCopied: number, dirsCreated: number }}
 */
function copyRecursiveSync(srcDir, destDir) {
  let filesCopied = 0;
  let dirsCreated = 0;

  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
    dirsCreated += 1;
  }

  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      const sub = copyRecursiveSync(srcPath, destPath);
      filesCopied += sub.filesCopied;
      dirsCreated += sub.dirsCreated;
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      filesCopied += 1;
    }
  }

  return { filesCopied, dirsCreated };
}

/**
 * Create a timestamped backup of a Kindle folder (e.g., .assets) before modifying it.
 * @param {string} srcDir
 * @param {string} backupBaseDir
 * @param {string} label
 * @returns {string | null} Backup directory path or null if source does not exist
 */
function backupDirectory(srcDir, backupBaseDir, label = 'backup') {
  if (!fs.existsSync(srcDir)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const destDir = path.join(backupBaseDir, `${label}_${stamp}`);
  copyRecursiveSync(srcDir, destDir);
  return destDir;
}

/**
 * Fill Kindle USB storage leaving `reserveMb` (recommended 50–90 MB by kindlemodding.org)
 * to block automatic Amazon OTA firmware downloads.
 * Writes in 4 MB zeroed chunks into 512 MB files so FAT32 4 GB limits are never hit.
 * @param {string} targetRoot
 * @param {object} options
 */
async function fillKindleStorage(targetRoot, options = {}) {
  const safeRoot = assertSafeKindleRoot(targetRoot);
  const reserveMb = Math.max(20, Math.min(250, Number(options.reserveMb ?? 60)));
  const maxChunkFileBytes = (options.maxFileMb || 512) * 1024 * 1024;
  const reserveBytes = reserveMb * 1024 * 1024;
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
  const signal = options.signal || null;

  const { freeBytes } = getDiskSpace(safeRoot);
  const bytesToWriteTotal = Math.max(0, freeBytes - reserveBytes);

  if (bytesToWriteTotal <= 0) {
    return {
      writtenBytes: 0,
      filesCreated: [],
      remainingFreeBytes: freeBytes,
      message: `Free space is already ${Math.round(freeBytes / (1024 * 1024))} MB (<= ${reserveMb} MB target).`,
    };
  }

  const blockSize = 4 * 1024 * 1024;
  const zeroBuf = Buffer.alloc(blockSize, 0);
  let remainingToWrite = bytesToWriteTotal;
  let writtenTotal = 0;
  let index = 0;

  while (fs.existsSync(path.join(safeRoot, `${FILLER_PREFIX}${index}${FILLER_EXT}`))) {
    index += 1;
  }

  const filesCreated = [];

  while (remainingToWrite > 0) {
    if (signal && signal.aborted) {
      throw new Error('Storage fill cancelled by user.');
    }

    const fileName = `${FILLER_PREFIX}${index}${FILLER_EXT}`;
    const filePath = path.join(safeRoot, fileName);
    const targetFileBytes = Math.min(remainingToWrite, maxChunkFileBytes);
    let fileWritten = 0;

    const fd = fs.openSync(filePath, 'w');
    try {
      while (fileWritten < targetFileBytes) {
        if (signal && signal.aborted) {
          throw new Error('Storage fill cancelled by user.');
        }
        const sliceLen = Math.min(blockSize, targetFileBytes - fileWritten);
        const buf = sliceLen === blockSize ? zeroBuf : zeroBuf.subarray(0, sliceLen);
        fs.writeSync(fd, buf);
        fileWritten += sliceLen;
        writtenTotal += sliceLen;
        remainingToWrite -= sliceLen;

        onProgress({
          writtenBytes: writtenTotal,
          totalTargetBytes: bytesToWriteTotal,
          percent: Math.min(100, Math.round((writtenTotal / bytesToWriteTotal) * 100)),
          currentFile: fileName,
        });

        await new Promise((r) => setImmediate(r));
      }
    } finally {
      fs.closeSync(fd);
    }

    filesCreated.push({ name: fileName, size: fileWritten });
    index += 1;
  }

  const after = getDiskSpace(safeRoot);
  return {
    writtenBytes: writtenTotal,
    filesCreated,
    remainingFreeBytes: after.freeBytes,
    message: `Created ${filesCreated.length} filler file(s); free space remaining: ${Math.round(
      after.freeBytes / (1024 * 1024)
    )} MB.`,
  };
}

/**
 * Remove all filler files created by KindleModder from the Kindle root.
 * @param {string} targetRoot
 */
function cleanFillerFiles(targetRoot) {
  const safeRoot = assertSafeKindleRoot(targetRoot);
  const info = inspectKindleFilesystem(safeRoot);
  let freedBytes = 0;
  const removed = [];

  for (const f of info.fillerFiles) {
    const fullPath = path.join(safeRoot, f.name);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      freedBytes += f.size;
      removed.push(f.name);
    }
  }

  return { removed, freedBytes };
}

/**
 * Remove stray partial/complete Amazon OTA update files (preserving hotfix bins).
 * @param {string} targetRoot
 */
function cleanStrayUpdateFiles(targetRoot) {
  const safeRoot = assertSafeKindleRoot(targetRoot);
  const info = inspectKindleFilesystem(safeRoot);
  const removed = [];

  for (const name of info.strayUpdateFiles) {
    const fullPath = path.join(safeRoot, name);
    if (fs.existsSync(fullPath)) {
      fs.rmSync(fullPath, { recursive: true, force: true });
      removed.push(name);
    }
  }

  return { removed };
}

/**
 * Create the legacy <= 5.10.x dummy folder/blocker `update.bin.tmp.partial`.
 * @param {string} targetRoot
 */
function createLegacyOtaBlocker(targetRoot) {
  const safeRoot = assertSafeKindleRoot(targetRoot);
  const blockerPath = path.join(safeRoot, 'update.bin.tmp.partial');
  if (fs.existsSync(blockerPath)) {
    return { path: blockerPath, created: false, message: 'update.bin.tmp.partial already exists.' };
  }
  fs.mkdirSync(blockerPath, { recursive: false });
  return { path: blockerPath, created: true, message: 'Created update.bin.tmp.partial directory blocker.' };
}

module.exports = {
  assertSafeKindleRoot,
  backupDirectory,
  cleanFillerFiles,
  cleanStrayUpdateFiles,
  copyRecursiveSync,
  createLegacyOtaBlocker,
  fillKindleStorage,
  getDiskSpace,
};
