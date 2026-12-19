const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const { assertSafeKindleRoot, backupDirectory, copyRecursiveSync } = require('./usbOperations');

const VALID_BIN_MAGICS = {
  FB01: 'Recovery Package v1',
  FB02: 'Recovery Package v2',
  FC02: 'OTA Update v1 (K3 and older)',
  FC04: 'OTA Update v2 (Kindle 4 NT)',
  FD03: 'OTA Update v1 (Legacy)',
  FD04: 'OTA Update v2 (Kindle Touch / Paperwhite / Modern)',
  FL01: 'OTA Update Language / Special',
  SP01: 'Signed Package',
};

/**
 * Load per-device persistent state map keyed by serial number (or "default").
 */
function loadDeviceStates(stateFilePath) {
  try {
    if (!fs.existsSync(stateFilePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(stateFilePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getDeviceState(stateFilePath, serial) {
  const key = (serial || 'default').trim().toUpperCase() || 'default';
  const all = loadDeviceStates(stateFilePath);
  return { key, state: all[key] || {} };
}

function updateDeviceState(stateFilePath, serial, patch) {
  const key = (serial || 'default').trim().toUpperCase() || 'default';
  const all = loadDeviceStates(stateFilePath);
  all[key] = {
    ...(all[key] || {}),
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(stateFilePath), { recursive: true });
  fs.writeFileSync(stateFilePath, JSON.stringify(all, null, 2));
  return all[key];
}

/**
 * Back up key Kindle modding folders (extensions, .assets, koreader settings, documents/*.sh).
 */
function createKindleBackup(kindleRoot, backupBaseDir, serial) {
  const safeRoot = assertSafeKindleRoot(kindleRoot);
  const tag = (serial || 'kindle').replace(/[^A-Z0-9_-]/gi, '');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const targetDir = path.join(backupBaseDir, `${tag}_${stamp}`);
  fs.mkdirSync(targetDir, { recursive: true });

  const backedUp = [];
  const folders = ['.assets', 'extensions', 'koreader/settings'];
  for (const rel of folders) {
    const src = path.join(safeRoot, rel);
    if (fs.existsSync(src)) {
      copyRecursiveSync(src, path.join(targetDir, rel));
      backedUp.push(rel);
    }
  }

  const settingsLua = path.join(safeRoot, 'koreader', 'settings.reader.lua');
  if (fs.existsSync(settingsLua)) {
    fs.mkdirSync(path.join(targetDir, 'koreader'), { recursive: true });
    fs.copyFileSync(settingsLua, path.join(targetDir, 'koreader', 'settings.reader.lua'));
    backedUp.push('koreader/settings.reader.lua');
  }

  const docsDir = path.join(safeRoot, 'documents');
  if (fs.existsSync(docsDir)) {
    const shFiles = fs.readdirSync(docsDir).filter((f) => f.toLowerCase().endsWith('.sh'));
    if (shFiles.length > 0) {
      fs.mkdirSync(path.join(targetDir, 'documents'), { recursive: true });
      for (const sh of shFiles) {
        fs.copyFileSync(path.join(docsDir, sh), path.join(targetDir, 'documents', sh));
      }
      backedUp.push(`documents/*.sh (${shFiles.length})`);
    }
  }

  return { backupPath: targetDir, backedUp };
}

function listBackups(backupBaseDir) {
  if (!fs.existsSync(backupBaseDir)) return [];
  return fs
    .readdirSync(backupBaseDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => ({
      name: d.name,
      path: path.join(backupBaseDir, d.name),
      mtime: fs.statSync(path.join(backupBaseDir, d.name)).mtime.toISOString(),
    }))
    .sort((a, b) => b.mtime.localeCompare(a.mtime));
}

/**
 * Create an automatic lightweight snapshot before risky writes (AdBreak, Hotfix, Restore),
 * pruning old auto-snapshots beyond `maxKeep`.
 */
function autoSnapshotBeforeRiskyWrite(kindleRoot, backupBaseDir, serial, label = 'auto', maxKeep = 10) {
  if (!kindleRoot || !fs.existsSync(kindleRoot)) return null;
  const autoDir = path.join(backupBaseDir, 'auto-snapshots');
  const res = createKindleBackup(kindleRoot, autoDir, `${serial || 'kindle'}_${label}`);

  try {
    const entries = listBackups(autoDir);
    for (const stale of entries.slice(maxKeep)) {
      fs.rmSync(stale.path, { recursive: true, force: true });
    }
  } catch {
    // Best-effort pruning
  }
  return res;
}

/**
 * Manage named Multi-Kindle profiles (nickname, serial, modelId, firmwareHistory, installedPackages, notes).
 */
function loadProfiles(profilesFilePath) {
  try {
    if (!fs.existsSync(profilesFilePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(profilesFilePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function listProfiles(profilesFilePath) {
  const all = loadProfiles(profilesFilePath);
  return Object.values(all).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

function saveProfile(profilesFilePath, profile) {
  const serial = String(profile.serial || '').trim().toUpperCase();
  if (!serial) throw new Error('Profile requires a serial number (or identifier).');
  const all = loadProfiles(profilesFilePath);
  const existing = all[serial] || {};
  const fwHistory = Array.isArray(existing.firmwareHistory) ? [...existing.firmwareHistory] : [];
  if (profile.firmware && !fwHistory.includes(profile.firmware)) {
    fwHistory.push(profile.firmware);
  }
  const pkgs = Array.isArray(existing.installedPackages) ? [...existing.installedPackages] : [];
  for (const pkg of profile.addPackages || []) {
    if (pkg && !pkgs.includes(pkg)) pkgs.push(pkg);
  }

  all[serial] = {
    serial,
    nickname: profile.nickname || existing.nickname || serial,
    modelId: profile.modelId || existing.modelId || null,
    firmware: profile.firmware || existing.firmware || null,
    firmwareHistory: fwHistory,
    installedPackages: pkgs,
    notes: profile.notes !== undefined ? profile.notes : existing.notes || '',
    updatedAt: new Date().toISOString(),
  };

  fs.mkdirSync(path.dirname(profilesFilePath), { recursive: true });
  fs.writeFileSync(profilesFilePath, JSON.stringify(all, null, 2));
  return all[serial];
}

function deleteProfile(profilesFilePath, serial) {
  const key = String(serial || '').trim().toUpperCase();
  const all = loadProfiles(profilesFilePath);
  delete all[key];
  fs.mkdirSync(path.dirname(profilesFilePath), { recursive: true });
  fs.writeFileSync(profilesFilePath, JSON.stringify(all, null, 2));
  return { deleted: key };
}

function restoreKindleBackup(backupDir, kindleRoot) {
  const safeRoot = assertSafeKindleRoot(kindleRoot);
  if (!backupDir || !fs.existsSync(backupDir)) {
    throw new Error('Selected backup directory does not exist.');
  }
  // Safety snapshot of current extensions before restoring
  const extDir = path.join(safeRoot, 'extensions');
  if (fs.existsSync(extDir)) {
    backupDirectory(extDir, path.dirname(backupDir), 'pre_restore_extensions');
  }
  const stats = copyRecursiveSync(backupDir, safeRoot);
  return stats;
}

/**
 * Inspect an Amazon Kindle update `.bin` file header (magic bytes FB02/FC04/FD04 etc.)
 * and cross-check filename/model hints against the connected Kindle.
 * @param {string} binFilePath
 * @param {object | null} connectedModel
 */
function verifyUpdateBinFile(binFilePath, connectedModel = null) {
  if (!binFilePath || !fs.existsSync(binFilePath)) {
    throw new Error(`Update file does not exist: ${binFilePath}`);
  }
  const stat = fs.statSync(binFilePath);
  if (stat.size < 64) {
    throw new Error('File is too small to be a valid Kindle .bin update package.');
  }

  const fd = fs.openSync(binFilePath, 'r');
  const header = Buffer.alloc(64);
  try {
    fs.readSync(fd, header, 0, 64, 0);
  } finally {
    fs.closeSync(fd);
  }

  const magic = header.subarray(0, 4).toString('ascii');
  const magicDesc = VALID_BIN_MAGICS[magic] || null;
  const fileName = path.basename(binFilePath);
  const warnings = [];

  if (!magicDesc) {
    warnings.push(
      `Unrecognized Kindle update header magic "${magic.replace(/[^\x20-\x7E]/g, '?')}". Expected FB01/FB02/FC02/FC04/FD03/FD04/FL01.`
    );
  }

  // Check if filename contains a different model hint (e.g. pw5 vs pw4, scribe, etc.)
  if (connectedModel?.id) {
    const modelTokens = ['kt2', 'kt3', 'kt4', 'kt5', 'kt6', 'pw2', 'pw3', 'pw4', 'pw5', 'pw6', 'koa1', 'koa2', 'koa3', 'kv', 'scribe', 'colorsoft'];
    const lowerName = fileName.toLowerCase();
    const myId = connectedModel.id.toLowerCase();
    const isUniversal = /universal|hotfix/i.test(lowerName);
    if (!isUniversal) {
      for (const tok of modelTokens) {
        if (lowerName.includes(tok) && !myId.includes(tok) && !(myId.startsWith('ks') && tok === 'scribe') && !(myId === 'cs' && tok === 'colorsoft')) {
          warnings.push(
            `Filename "${fileName}" mentions "${tok.toUpperCase()}", which may not match your detected ${connectedModel.id} (${connectedModel.name}).`
          );
        }
      }
    }
  }

  return {
    fileName,
    sizeBytes: stat.size,
    magic,
    magicDescription: magicDesc,
    isValidHeader: Boolean(magicDesc),
    warnings,
  };
}

/**
 * Create a sanitized diagnostics zip bundle containing device status, catalog sync info,
 * per-device state, and recent log lines for support troubleshooting.
 */
function exportDiagnosticsBundle(destZipPath, payload) {
  const zip = new AdmZip();
  const report = {
    exportedAt: new Date().toISOString(),
    appVersion: payload.appVersion || '1.1.0',
    platform: process.platform,
    arch: process.arch,
    detection: payload.detection
      ? {
          mode: payload.detection.mode,
          connected: payload.detection.connected,
          model: payload.detection.primary?.model || null,
          firmware: payload.detection.primary?.firmware || null,
          serialPrefix: payload.detection.primary?.serial
            ? `${payload.detection.primary.serial.slice(0, 6)}**********`
            : null,
          fsInfo: payload.detection.primary?.fsInfo || null,
        }
      : null,
    deviceState: payload.deviceState || {},
    lastSyncedAt: payload.lastSyncedAt || null,
    logs: Array.isArray(payload.logs) ? payload.logs : [],
  };

  zip.addFile('diagnostics.json', Buffer.from(JSON.stringify(report, null, 2), 'utf8'));
  const logText = (report.logs || []).map((l) => `[${l.ts || ''}] [${l.level || 'info'}] ${l.message}`).join('\n');
  zip.addFile('activity-log.txt', Buffer.from(logText, 'utf8'));
  zip.writeZip(destZipPath);
  return { path: destZipPath, bytes: fs.statSync(destZipPath).size };
}

module.exports = {
  VALID_BIN_MAGICS,
  autoSnapshotBeforeRiskyWrite,
  createKindleBackup,
  deleteProfile,
  exportDiagnosticsBundle,
  getDeviceState,
  listBackups,
  listProfiles,
  restoreKindleBackup,
  saveProfile,
  updateDeviceState,
  verifyUpdateBinFile,
};
