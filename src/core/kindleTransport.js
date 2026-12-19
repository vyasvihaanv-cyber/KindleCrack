const fs = require('fs');
const path = require('path');
const {
  assertSafeKindleRoot,
  cleanFillerFiles,
  cleanStrayUpdateFiles,
  copyRecursiveSync,
  createLegacyOtaBlocker,
  fillKindleStorage,
} = require('./usbOperations');
const { copyLocalToMtp, deleteFromMtp, inspectMtpStorage } = require('./mtpOperations');

/**
 * Resolve a unified target descriptor from either a Mass Storage rootPath or MTP mode.
 * @param {object} target { rootPath, mode, workDir }
 */
function resolveTarget(target) {
  if (typeof target === 'string') {
    return { mode: 'mass-storage', rootPath: target };
  }
  if (target && target.rootPath) {
    return { mode: 'mass-storage', rootPath: target.rootPath, workDir: target.workDir };
  }
  if (target && target.mode === 'mtp') {
    return { mode: 'mtp', rootPath: null, workDir: target.workDir };
  }
  throw new Error('No Kindle drive or MTP device connected.');
}

async function cleanStrayUpdatesAny(target) {
  const t = resolveTarget(target);
  if (t.mode === 'mass-storage') {
    return cleanStrayUpdateFiles(t.rootPath);
  }
  const info = await inspectMtpStorage();
  return deleteFromMtp(info.fsInfo.strayUpdateFiles);
}

async function cleanFillersAny(target) {
  const t = resolveTarget(target);
  if (t.mode === 'mass-storage') {
    return cleanFillerFiles(t.rootPath);
  }
  const info = await inspectMtpStorage();
  const names = info.fsInfo.fillerFiles.map((f) => f.name);
  const res = await deleteFromMtp(names);
  return {
    removed: res.removed,
    freedBytes: info.fsInfo.fillerBytes,
  };
}

async function copyPayloadToKindle(target, localSourcePath, subdir = '') {
  const t = resolveTarget(target);
  const isDir = fs.statSync(localSourcePath).isDirectory();
  if (t.mode === 'mass-storage') {
    const safeRoot = assertSafeKindleRoot(t.rootPath);
    const dest = subdir ? path.join(safeRoot, subdir) : safeRoot;
    if (isDir) {
      return copyRecursiveSync(localSourcePath, dest);
    }
    fs.mkdirSync(dest, { recursive: true });
    fs.copyFileSync(localSourcePath, path.join(dest, path.basename(localSourcePath)));
    return { filesCopied: 1, dirsCreated: 0 };
  }
  await copyLocalToMtp(localSourcePath, subdir);
  return { filesCopied: 1, dirsCreated: 0, mtp: true };
}

async function fillStorageAny(target, options = {}) {
  const t = resolveTarget(target);
  if (t.mode === 'mass-storage') {
    return fillKindleStorage(t.rootPath, options);
  }
  const info = await inspectMtpStorage();
  if (!info.freeBytes) {
    throw new Error(
      'MTP device did not report free space over Windows Shell. Use Mass Storage or run SpringBreak / on-device Véra/Shadow directly.'
    );
  }
  const reserveMb = Math.max(20, Math.min(250, Number(options.reserveMb ?? 60)));
  const reserveBytes = reserveMb * 1024 * 1024;
  const toWrite = Math.max(0, info.freeBytes - reserveBytes);
  if (toWrite <= 0) {
    return {
      writtenBytes: 0,
      filesCreated: [],
      remainingFreeBytes: info.freeBytes,
      message: `MTP free space is already <= ${reserveMb} MB.`,
    };
  }

  const stageDir = path.join(options.workDir || path.dirname(process.execPath), 'mtp-filler');
  fs.mkdirSync(stageDir, { recursive: true });
  const chunkMax = 512 * 1024 * 1024;
  let remaining = toWrite;
  let idx = 0;
  const created = [];
  while (remaining > 0) {
    if (options.signal?.aborted) throw new Error('Storage fill cancelled by user.');
    const size = Math.min(remaining, chunkMax);
    const name = `kindlecrack_filler_${idx}.bin`;
    const localFile = path.join(stageDir, name);
    const fd = fs.openSync(localFile, 'w');
    try {
      const buf = Buffer.alloc(4 * 1024 * 1024, 0);
      let written = 0;
      while (written < size) {
        const len = Math.min(buf.length, size - written);
        fs.writeSync(fd, len === buf.length ? buf : buf.subarray(0, len));
        written += len;
      }
    } finally {
      fs.closeSync(fd);
    }
    await copyLocalToMtp(localFile, '');
    fs.rmSync(localFile, { force: true });
    created.push({ name, size });
    remaining -= size;
    idx += 1;
    if (typeof options.onProgress === 'function') {
      const doneBytes = toWrite - remaining;
      options.onProgress({
        writtenBytes: doneBytes,
        totalTargetBytes: toWrite,
        percent: Math.min(100, Math.round((doneBytes / toWrite) * 100)),
        currentFile: name,
      });
    }
  }
  return {
    writtenBytes: toWrite,
    filesCreated: created,
    remainingFreeBytes: reserveBytes,
    message: `Copied ${created.length} filler file(s) over MTP.`,
  };
}

async function createLegacyOtaBlockerAny(target) {
  const t = resolveTarget(target);
  if (t.mode === 'mass-storage') {
    return createLegacyOtaBlocker(t.rootPath);
  }
  throw new Error('Legacy <=5.10.x Kindles use Mass Storage mode, not MTP.');
}

module.exports = {
  cleanFillersAny,
  cleanStrayUpdatesAny,
  copyPayloadToKindle,
  createLegacyOtaBlockerAny,
  fillStorageAny,
  resolveTarget,
};
