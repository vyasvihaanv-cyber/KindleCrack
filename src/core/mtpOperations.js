const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

function runMtpPowerShell(script, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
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
 * PowerShell preamble that locates the connected Kindle WPD device and its Internal Storage
 * folder via Shell.Application COM.
 */
function buildMtpLocatorScript() {
  return `
    $shell = New-Object -ComObject Shell.Application
    $thisPc = $shell.NameSpace(17)
    $kindleDev = $null
    foreach ($item in $thisPc.Items()) {
      if ($item.Name -match 'Kindle') {
        $kindleDev = $item
        break
      }
    }
    if ($null -eq $kindleDev) {
      throw "No MTP Kindle found under This PC. Ensure Kindle is plugged in and unlocked."
    }
    $devFolder = $kindleDev.GetFolder
    $storage = $null
    foreach ($sub in $devFolder.Items()) {
      if ($sub.Name -match 'Internal|Storage') {
        $storage = $sub
        break
      }
    }
    if ($null -eq $storage) {
      $storage = $devFolder.Items() | Select-Object -First 1
    }
    if ($null -eq $storage) {
      throw "Kindle MTP Internal Storage is locked or inaccessible. Wake and UNLOCK your Kindle screen (enter passcode if set), then retry."
    }
    $testItems = @($storage.GetFolder.Items())
    if ($testItems.Count -eq 0) {
      throw "Kindle MTP storage appears empty/locked. Unlock your Kindle screen so USB file access is enabled, then retry."
    }
  `;
}

/**
 * Inspect MTP Kindle storage root: returns entries, stray update files, filler files, and free space (if reported).
 */
async function inspectMtpStorage() {
  if (process.platform !== 'win32') {
    throw new Error('MTP automation is only supported on Windows.');
  }
  const script = `
    ${buildMtpLocatorScript()}
    $rootFolder = $storage.GetFolder
    $freeBytes = 0
    $totalBytes = 0
    try {
      $freeProp = $storage.ExtendedProperty("System.FreeSpace")
      $capProp = $storage.ExtendedProperty("System.Capacity")
      if ($null -ne $freeProp) { $freeBytes = [int64]$freeProp }
      if ($null -ne $capProp) { $totalBytes = [int64]$capProp }
    } catch {}
    $entries = @()
    foreach ($entry in $rootFolder.Items()) {
      $entries += [PSCustomObject]@{
        name = $entry.Name
        isFolder = [bool]$entry.IsFolder
        size = [int64]($entry.Size)
      }
    }
    [PSCustomObject]@{
      deviceName = $kindleDev.Name
      storageName = $storage.Name
      totalBytes = $totalBytes
      freeBytes = $freeBytes
      entries = $entries
    } | ConvertTo-Json -Depth 4 -Compress
  `;

  const raw = await runMtpPowerShell(script, 15000);
  const data = raw ? JSON.parse(raw) : { entries: [] };
  const entries = Array.isArray(data.entries) ? data.entries : data.entries ? [data.entries] : [];

  const strayUpdateFiles = [];
  const fillerFiles = [];
  let fillerBytes = 0;

  for (const e of entries) {
    const lower = String(e.name || '').toLowerCase();
    if (/^(kindlecrack|kindlemodder)_filler_\d+\.bin$/i.test(e.name)) {
      fillerFiles.push({ name: e.name, size: Number(e.size) || 0 });
      fillerBytes += Number(e.size) || 0;
    } else if (
      lower === 'update.bin.tmp.partial' ||
      lower === 'update.partial.bin' ||
      (/^update.*\.bin(\.tmp\.partial)?$/.test(lower) && !lower.startsWith('update_hotfix'))
    ) {
      strayUpdateFiles.push(e.name);
    }
  }

  return {
    deviceName: data.deviceName || 'Kindle (MTP)',
    storageName: data.storageName || 'Internal Storage',
    totalBytes: Number(data.totalBytes) || 0,
    freeBytes: Number(data.freeBytes) || 0,
    entries,
    fsInfo: {
      hasAssets: entries.some((e) => e.name === '.assets' && e.isFolder),
      hasSandbox: entries.some((e) => e.name === '.active_content_sandbox' && e.isFolder),
      hasExtensions: entries.some((e) => e.name === 'extensions' && e.isFolder),
      hasMrpackages: entries.some((e) => e.name === 'mrpackages' && e.isFolder),
      hasHotfixBin: entries.some((e) => /^update_hotfix.*\.bin$/i.test(e.name)),
      hasKoreader: entries.some((e) => e.name === 'koreader' && e.isFolder),
      strayUpdateFiles,
      fillerFiles,
      fillerBytes,
    },
  };
}

/**
 * Copy a local file or directory contents into the MTP Kindle (optionally under a subfolder like "documents").
 * @param {string} localPath File or directory path on PC
 * @param {string} mtpSubdir Relative path inside Internal Storage (e.g. "", "documents", "mrpackages")
 */
async function copyLocalToMtp(localPath, mtpSubdir = '') {
  if (process.platform !== 'win32') {
    throw new Error('MTP copy is only supported on Windows.');
  }
  const resolved = path.resolve(localPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Local path does not exist: ${resolved}`);
  }
  const isDir = fs.statSync(resolved).isDirectory();
  const escapedLocal = resolved.replace(/'/g, "''");
  const escapedSub = String(mtpSubdir || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').replace(/'/g, "''");

  const script = `
    ${buildMtpLocatorScript()}
    $targetFolder = $storage.GetFolder
    $subPath = '${escapedSub}'
    if ($subPath -ne '') {
      foreach ($part in $subPath.Split('/')) {
        if (-not $part) { continue }
        $found = $null
        foreach ($child in $targetFolder.Items()) {
          if ($child.Name -eq $part -and $child.IsFolder) { $found = $child; break }
        }
        if ($null -eq $found) {
          $targetFolder.NewFolder($part)
          Start-Sleep -Milliseconds 300
          foreach ($child in $targetFolder.Items()) {
            if ($child.Name -eq $part -and $child.IsFolder) { $found = $child; break }
          }
        }
        if ($null -eq $found) { throw "Failed to create or open MTP subfolder: $part" }
        $targetFolder = $found.GetFolder
      }
    }
    $localSrc = '${escapedLocal}'
    $isDir = ${isDir ? '$true' : '$false'}
    if ($isDir) {
      $srcFolder = $shell.NameSpace($localSrc)
      if ($null -eq $srcFolder) { throw "Could not open local directory: $localSrc" }
      foreach ($item in $srcFolder.Items()) {
        $targetFolder.CopyHere($item, 16 + 4)
      }
    } else {
      $parentDir = Split-Path -Parent $localSrc
      $fileName = Split-Path -Leaf $localSrc
      $srcFolder = $shell.NameSpace($parentDir)
      $fileItem = $srcFolder.ParseName($fileName)
      if ($null -eq $fileItem) { throw "Could not resolve local file: $localSrc" }
      $targetFolder.CopyHere($fileItem, 16 + 4)
    }
    Start-Sleep -Milliseconds 600
  `;

  await runMtpPowerShell(script, 180000);
  return { copied: true, localPath: resolved, mtpSubdir };
}

/**
 * Copy a list of files to MTP with real file-by-file progress reporting.
 * @param {string[]} localFiles
 * @param {string} mtpSubdir
 * @param {function} onProgress
 */
async function copyFilesWithMtpProgress(localFiles, mtpSubdir = '', onProgress = () => {}) {
  const total = localFiles.length;
  for (let i = 0; i < total; i++) {
    const filePath = localFiles[i];
    await copyLocalToMtp(filePath, mtpSubdir);
    onProgress({
      current: i + 1,
      total,
      percent: Math.round(((i + 1) / total) * 100),
      fileName: path.basename(filePath),
    });
  }
  return { copiedCount: total };
}

/**
 * Delete matching items by exact name from the MTP Kindle root or subfolder.
 * Uses Shell COM Delete verb when available.
 * @param {string[]} names
 * @param {string} mtpSubdir
 */
async function deleteFromMtp(names, mtpSubdir = '') {
  if (!Array.isArray(names) || names.length === 0) return { removed: [] };
  const escapedList = names.map((n) => `'${String(n).replace(/'/g, "''")}'`).join(',');
  const escapedSub = String(mtpSubdir || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').replace(/'/g, "''");

  const script = `
    ${buildMtpLocatorScript()}
    $targetFolder = $storage.GetFolder
    $subPath = '${escapedSub}'
    if ($subPath -ne '') {
      foreach ($part in $subPath.Split('/')) {
        if (-not $part) { continue }
        $found = $null
        foreach ($child in $targetFolder.Items()) {
          if ($child.Name -eq $part -and $child.IsFolder) { $found = $child; break }
        }
        if ($null -eq $found) { return "[]" }
        $targetFolder = $found.GetFolder
      }
    }
    $targets = @(${escapedList})
    $removed = @()
    foreach ($item in @($targetFolder.Items())) {
      if ($targets -contains $item.Name) {
        try {
          $item.InvokeVerb("delete")
          $removed += $item.Name
        } catch {}
      }
    }
    $removed | ConvertTo-Json -Compress
  `;

  const raw = await runMtpPowerShell(script, 60000);
  if (!raw) return { removed: [] };
  const parsed = JSON.parse(raw);
  return { removed: Array.isArray(parsed) ? parsed : [parsed] };
}

module.exports = {
  copyFilesWithMtpProgress,
  copyLocalToMtp,
  deleteFromMtp,
  inspectMtpStorage,
};
