const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');

const {
  createKindleBackup,
  exportDiagnosticsBundle,
  getDeviceState,
  listBackups,
  restoreKindleBackup,
  updateDeviceState,
  verifyUpdateBinFile,
} = require('../src/core/deviceVault');
const { createCustomScriptlet } = require('../src/core/homebrewExtras');
const { buildMinimalManualActions } = require('../src/core/autoPilot');

function makeTempKindle() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-vault-'));
  fs.mkdirSync(path.join(dir, 'documents'));
  fs.mkdirSync(path.join(dir, 'system'));
  return dir;
}

test('verifyUpdateBinFile checks header magic and model filename mismatch', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-bin-'));
  try {
    const validBin = path.join(dir, 'update_kindle_pw5_5.18.1.bin');
    const buf = Buffer.alloc(128, 0);
    buf.write('FD04', 0, 'ascii');
    fs.writeFileSync(validBin, buf);

    const okRes = verifyUpdateBinFile(validBin, { id: 'PW5', name: 'Paperwhite 5' });
    assert.equal(okRes.isValidHeader, true);
    assert.equal(okRes.magic, 'FD04');
    assert.equal(okRes.warnings.length, 0);

    const mismatchRes = verifyUpdateBinFile(validBin, { id: 'KT4', name: 'Kindle 10th Gen' });
    assert.equal(mismatchRes.warnings.length, 1);
    assert.match(mismatchRes.warnings[0], /PW5/);

    const badBin = path.join(dir, 'garbage.bin');
    fs.writeFileSync(badBin, Buffer.alloc(128, 65));
    const badRes = verifyUpdateBinFile(badBin, null);
    assert.equal(badRes.isValidHeader, false);
    assert.equal(badRes.warnings.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('createKindleBackup and restoreKindleBackup preserve extensions, .assets, and scriptlets', () => {
  const kindle = makeTempKindle();
  const backupBase = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-bk-'));
  try {
    fs.mkdirSync(path.join(kindle, 'extensions', 'renameotabin'), { recursive: true });
    fs.writeFileSync(path.join(kindle, 'extensions', 'renameotabin', 'config.xml'), '<ext/>');
    fs.writeFileSync(path.join(kindle, 'documents', 'mytool.sh'), '#!/bin/sh\necho hi\n');

    const bk = createKindleBackup(kindle, backupBase, 'G001PX0000000001');
    assert.equal(bk.backedUp.length >= 2, true);
    assert.equal(listBackups(backupBase).length, 1);

    // Delete files on Kindle and restore
    fs.rmSync(path.join(kindle, 'extensions'), { recursive: true, force: true });
    fs.unlinkSync(path.join(kindle, 'documents', 'mytool.sh'));

    restoreKindleBackup(bk.backupPath, kindle);
    assert.equal(fs.readFileSync(path.join(kindle, 'extensions', 'renameotabin', 'config.xml'), 'utf8'), '<ext/>');
    assert.equal(fs.readFileSync(path.join(kindle, 'documents', 'mytool.sh'), 'utf8'), '#!/bin/sh\necho hi\n');
  } finally {
    fs.rmSync(kindle, { recursive: true, force: true });
    fs.rmSync(backupBase, { recursive: true, force: true });
  }
});

test('device state tracker persists per-serial OTA state and exportDiagnosticsBundle creates sanitized zip', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-diag-'));
  try {
    const stateFile = path.join(tmp, 'device-state.json');
    updateDeviceState(stateFile, 'G001PX1234567890', { renameOtaRenamed: true });
    const loaded = getDeviceState(stateFile, 'G001PX1234567890');
    assert.equal(loaded.state.renameOtaRenamed, true);

    const zipOut = path.join(tmp, 'diag.zip');
    exportDiagnosticsBundle(zipOut, {
      appVersion: '1.1.0',
      detection: {
        mode: 'mass-storage',
        connected: true,
        primary: { serial: 'G001PX1234567890', firmware: '5.18.1' },
      },
      deviceState: loaded.state,
      logs: [{ ts: '12:00:00', level: 'info', message: 'Test log' }],
    });

    const zip = new AdmZip(zipOut);
    const diagJson = JSON.parse(zip.readAsText('diagnostics.json'));
    assert.equal(diagJson.detection.serialPrefix, 'G001PX**********');
    assert.equal(diagJson.deviceState.renameOtaRenamed, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('createCustomScriptlet writes LF-normalized scriptlet with official headers', async () => {
  const kindle = makeTempKindle();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-work-'));
  try {
    const res = await createCustomScriptlet(kindle, {
      name: 'Test Script',
      author: 'Tester',
      useFbink: false,
      scriptBody: 'echo "one"\r\necho "two"',
      workDir,
    });
    const written = fs.readFileSync(path.join(kindle, 'documents', res.fileName), 'utf8');
    assert.equal(written.includes('\r\n'), false);
    assert.match(written, /^#!\/bin\/sh\n# Name: Test Script\n# Author: Tester\n# DontUseFBInk/);
  } finally {
    fs.rmSync(kindle, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('buildMinimalManualActions returns concise minimal steps', () => {
  const veraSteps = buildMinimalManualActions({ id: 'vera' });
  assert.equal(veraSteps.length, 2);
  assert.match(veraSteps[0], /kindlemodding\.org\/vera/);

  const nosbSteps = buildMinimalManualActions({ id: 'nosebleed' });
  assert.equal(nosbSteps.length, 2);
  assert.match(nosbSteps[0], /kindlemodding\.org\/nosb/);
});
