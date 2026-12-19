const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { identifyModelBySerial } = require('./modelsCatalog');

/**
 * Run a PowerShell command safely with -NoProfile and JSON output parsing.
 * @param {string} script
 * @returns {Promise<string>}
 */
function runPowerShell(script) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout: 10000, maxBuffer: 2 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(stderr ? stderr.trim() : err.message));
          return;
        }
        resolve(stdout.trim());
      }
    );
  });
}

/**
 * Extract a plausible 16-char Amazon Kindle serial number from a Windows PnP DeviceID.
 * Kindle serials typically start with G000, G001, G002, G090, G8S, B0, or 90.
 * @param {string} pnpId
 * @returns {string | null}
 */
function extractSerialFromPnpId(pnpId) {
  if (!pnpId) return null;
  const parts = String(pnpId).split('\\');
  const tail = parts[parts.length - 1] || '';
  const candidate = tail.split('&')[0].trim().toUpperCase();
  if (/^(G|B|9)[A-Z0-9]{11,19}$/.test(candidate)) {
    return candidate;
  }
  return null;
}

/**
 * Check whether a filesystem path looks like a mounted Kindle root directory.
 * @param {string} rootPath
 * @returns {boolean}
 */
function hasKindleMarkers(rootPath) {
  try {
    const hasDocs = fs.existsSync(path.join(rootPath, 'documents'));
    if (!hasDocs) return false;
    return (
      fs.existsSync(path.join(rootPath, 'system')) ||
      fs.existsSync(path.join(rootPath, '.active_content_sandbox')) ||
      fs.existsSync(path.join(rootPath, '.assets')) ||
      fs.existsSync(path.join(rootPath, 'audible'))
    );
  } catch {
    return false;
  }
}

/**
 * Try reading firmware version from system/version.txt if exposed on USB storage.
 * @param {string} rootPath
 * @returns {{ firmware: string | null, rawVersionText: string | null }}
 */
function readKindleVersionFile(rootPath) {
  try {
    const versionFile = path.join(rootPath, 'system', 'version.txt');
    if (!fs.existsSync(versionFile)) {
      return { firmware: null, rawVersionText: null };
    }
    const raw = fs.readFileSync(versionFile, 'utf8').trim();
    const match = raw.match(/\b(5\.\d+(?:\.\d+){1,4})\b/);
    return {
      firmware: match ? match[1] : null,
      rawVersionText: raw,
    };
  } catch {
    return { firmware: null, rawVersionText: null };
  }
}

/**
 * Inspect Kindle storage root for filler files, stray update bins, .assets, and jailbreak markers.
 * @param {string} rootPath
 */
function inspectKindleFilesystem(rootPath) {
  const result = {
    hasAssets: false,
    hasSandbox: false,
    hasExtensions: false,
    hasMrpackages: false,
    hasHotfixBin: false,
    hasKoreader: false,
    strayUpdateFiles: [],
    fillerFiles: [],
    fillerBytes: 0,
  };

  try {
    const entries = fs.readdirSync(rootPath, { withFileTypes: true });
    for (const entry of entries) {
      const name = entry.name;
      const lower = name.toLowerCase();
      const fullPath = path.join(rootPath, name);

      if (name === '.assets' && entry.isDirectory()) result.hasAssets = true;
      if (name === '.active_content_sandbox' && entry.isDirectory()) result.hasSandbox = true;
      if (name === 'extensions' && entry.isDirectory()) result.hasExtensions = true;
      if (name === 'mrpackages' && entry.isDirectory()) result.hasMrpackages = true;
      if (name === 'koreader' && entry.isDirectory()) result.hasKoreader = true;

      if (lower.startsWith('update_hotfix') && lower.endsWith('.bin')) {
        result.hasHotfixBin = true;
      } else if (
        lower === 'update.bin.tmp.partial' ||
        lower === 'update.partial.bin' ||
        (/^update.*\.bin(\.tmp\.partial)?$/.test(lower) && !lower.startsWith('update_hotfix'))
      ) {
        result.strayUpdateFiles.push(name);
      }

      if (/^(kindlecrack|kindlemodder)_filler_\d+\.bin$/i.test(name) && entry.isFile()) {
        try {
          const stat = fs.statSync(fullPath);
          result.fillerFiles.push({ name, size: stat.size });
          result.fillerBytes += stat.size;
        } catch {
          // Ignore transient stat error
        }
      }
    }
  } catch {
    // Ignore unreadable root
  }

  return result;
}

function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true, timeout: 10000, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(stderr ? stderr.trim() : err.message));
        return;
      }
      resolve(stdout.trim());
    });
  });
}

async function detectPosixKindles() {
  const candidateRoots = [];
  if (process.platform === 'darwin') {
    try {
      for (const name of fs.readdirSync('/Volumes')) {
        candidateRoots.push(path.join('/Volumes', name));
      }
    } catch {}
  } else {
    const user = process.env.USER || process.env.LOGNAME || '';
    const bases = [`/media/${user}`, `/run/media/${user}`, '/media', '/mnt'];
    for (const base of bases) {
      try {
        if (!fs.existsSync(base)) continue;
        for (const name of fs.readdirSync(base)) {
          candidateRoots.push(path.join(base, name));
        }
      } catch {}
    }
  }

  let detectedSerial = null;
  if (process.platform === 'darwin') {
    try {
      const ioreg = await runCommand('ioreg', ['-p', 'IOUSB', '-l']);
      const match = ioreg.match(/"USB Serial Number"\s*=\s*"([^"]+)"/);
      if (match && /^(G|B|9)[A-Z0-9]{11,19}$/i.test(match[1])) {
        detectedSerial = match[1].toUpperCase();
      }
    } catch {}
  } else {
    try {
      const usbBase = '/sys/bus/usb/devices';
      if (fs.existsSync(usbBase)) {
        for (const dev of fs.readdirSync(usbBase)) {
          const vendorPath = path.join(usbBase, dev, 'idVendor');
          const serialPath = path.join(usbBase, dev, 'serial');
          if (fs.existsSync(vendorPath) && fs.readFileSync(vendorPath, 'utf8').trim().toLowerCase() === '1949') {
            if (fs.existsSync(serialPath)) {
              const s = fs.readFileSync(serialPath, 'utf8').trim().toUpperCase();
              if (/^(G|B|9)[A-Z0-9]{11,19}$/.test(s)) detectedSerial = s;
            }
          }
        }
      }
    } catch {}
  }

  const matchedDrives = [];
  for (const rootPath of candidateRoots) {
    if (/kindle/i.test(path.basename(rootPath)) || hasKindleMarkers(rootPath)) {
      const versionInfo = readKindleVersionFile(rootPath);
      const fsInfo = inspectKindleFilesystem(rootPath);
      let totalBytes = 0;
      let freeBytes = 0;
      try {
        const st = fs.statfsSync(rootPath);
        totalBytes = Number(st.blocks) * Number(st.bsize);
        freeBytes = Number(st.bavail) * Number(st.bsize);
      } catch {}
      matchedDrives.push({
        driveLetter: rootPath,
        rootPath,
        volumeName: path.basename(rootPath) || 'Kindle',
        totalBytes,
        freeBytes,
        firmware: versionInfo.firmware,
        rawVersionText: versionInfo.rawVersionText,
        fsInfo,
      });
    }
  }

  const identifiedModel = detectedSerial ? identifyModelBySerial(detectedSerial) : null;
  const mode = matchedDrives.length > 0 ? 'mass-storage' : detectedSerial ? 'mtp' : 'disconnected';
  const primary = matchedDrives[0]
    ? { ...matchedDrives[0], mode, serial: detectedSerial, model: identifiedModel }
    : mode === 'mtp'
    ? {
        driveLetter: null,
        rootPath: null,
        volumeName: 'Kindle (USB)',
        totalBytes: 0,
        freeBytes: 0,
        firmware: null,
        rawVersionText: null,
        fsInfo: null,
        mode: 'mtp',
        serial: detectedSerial,
        model: identifiedModel,
      }
    : null;

  return {
    connected: mode !== 'disconnected',
    mode,
    drives: matchedDrives,
    usbDevices: [],
    serialCandidates: detectedSerial ? [detectedSerial] : [],
    primary,
  };
}

/**
 * Detect connected Amazon Kindle devices (USB Mass Storage and MTP) on Windows, macOS, and Linux.
 */
async function detectConnectedKindles() {
  if (process.platform === 'darwin' || process.platform === 'linux') {
    return detectPosixKindles();
  }
  if (process.platform !== 'win32') {
    return {
      connected: false,
      mode: 'unsupported-os',
      drives: [],
      usbDevices: [],
      primary: null,
      note: 'Unsupported operating system for USB detection.',
    };
  }

  const psScript = `
    $disks = @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=2" | Select-Object DeviceID, VolumeName, Size, FreeSpace)
    $pnp = @(Get-CimInstance Win32_PnPEntity | Where-Object {
      $_.DeviceID -match 'VID_1949|VEN_KINDLE|KINDLE' -or $_.Name -match 'Kindle'
    } | Select-Object Name, DeviceID, PNPClass, Status)
    [PSCustomObject]@{ disks = $disks; pnp = $pnp } | ConvertTo-Json -Depth 4 -Compress
  `;

  let parsed = { disks: [], pnp: [] };
  try {
    const raw = await runPowerShell(psScript);
    if (raw) {
      const json = JSON.parse(raw);
      parsed.disks = Array.isArray(json.disks) ? json.disks : json.disks ? [json.disks] : [];
      parsed.pnp = Array.isArray(json.pnp) ? json.pnp : json.pnp ? [json.pnp] : [];
    }
  } catch (err) {
    return {
      connected: false,
      mode: 'error',
      drives: [],
      usbDevices: [],
      primary: null,
      error: err.message,
    };
  }

  const serialCandidates = [];
  let hasMtpDevice = false;
  for (const dev of parsed.pnp) {
    const serial = extractSerialFromPnpId(dev.DeviceID);
    if (serial && !serialCandidates.includes(serial)) {
      serialCandidates.push(serial);
    }
    if (dev.PNPClass === 'WPD' || (dev.DeviceID && /VID_1949.*&MI_/i.test(dev.DeviceID))) {
      hasMtpDevice = true;
    }
  }

  const matchedDrives = [];
  for (const disk of parsed.disks) {
    if (!disk || !disk.DeviceID) continue;
    const rootPath = `${disk.DeviceID}\\`;
    const volLabel = (disk.VolumeName || '').trim();
    const isKindleLabel = /kindle/i.test(volLabel);
    const hasMarkers = hasKindleMarkers(rootPath);

    if (isKindleLabel || hasMarkers) {
      const versionInfo = readKindleVersionFile(rootPath);
      const fsInfo = inspectKindleFilesystem(rootPath);
      matchedDrives.push({
        driveLetter: disk.DeviceID,
        rootPath,
        volumeName: volLabel || 'Kindle',
        totalBytes: Number(disk.Size) || 0,
        freeBytes: Number(disk.FreeSpace) || 0,
        firmware: versionInfo.firmware,
        rawVersionText: versionInfo.rawVersionText,
        fsInfo,
      });
    }
  }

  const detectedSerial = serialCandidates[0] || null;
  const identifiedModel = detectedSerial ? identifyModelBySerial(detectedSerial) : null;

  let mode = 'disconnected';
  if (matchedDrives.length > 0) {
    mode = 'mass-storage';
  } else if (parsed.pnp.length > 0 || hasMtpDevice) {
    mode = 'mtp';
  }

  const primary = matchedDrives[0]
    ? {
        ...matchedDrives[0],
        mode,
        serial: detectedSerial,
        model: identifiedModel,
      }
    : mode === 'mtp'
    ? {
        driveLetter: null,
        rootPath: null,
        volumeName: parsed.pnp[0]?.Name || 'Kindle (MTP)',
        totalBytes: 0,
        freeBytes: 0,
        firmware: null,
        rawVersionText: null,
        fsInfo: null,
        mode: 'mtp',
        serial: detectedSerial,
        model: identifiedModel,
      }
    : null;

  return {
    connected: mode !== 'disconnected',
    mode,
    drives: matchedDrives,
    usbDevices: parsed.pnp,
    serialCandidates,
    primary,
  };
}

/**
 * Safely eject a mounted Kindle drive on Windows, macOS, or Linux.
 * @param {string} driveOrPath e.g. "E:" on Windows or "/Volumes/Kindle" on macOS
 */
async function ejectKindleDrive(driveOrPath) {
  if (process.platform === 'darwin') {
    await runCommand('diskutil', ['eject', driveOrPath]);
    return { ejected: true, driveLetter: driveOrPath };
  }
  if (process.platform === 'linux') {
    await runCommand('umount', [driveOrPath]);
    return { ejected: true, driveLetter: driveOrPath };
  }
  if (!driveOrPath || !/^[A-Z]:$/i.test(driveOrPath.trim())) {
    throw new Error(`Invalid drive letter for eject: ${driveOrPath}`);
  }
  const clean = driveOrPath.trim().toUpperCase();
  const script = `
    $shell = New-Object -ComObject Shell.Application
    $item = $shell.Namespace(17).ParseName("${clean}")
    if ($null -eq $item) { throw "Drive ${clean} not found" }
    $item.InvokeVerb("Eject")
    Start-Sleep -Milliseconds 1200
  `;
  await runPowerShell(script);
  return { ejected: true, driveLetter: clean };
}

module.exports = {
  detectConnectedKindles,
  ejectKindleDrive,
  extractSerialFromPnpId,
  hasKindleMarkers,
  inspectKindleFilesystem,
  readKindleVersionFile,
};
