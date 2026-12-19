const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { generateQrSvg, startHelperServer, stopHelperServer } = require('../src/core/localHelperServer');
const { parseOfficialGuideContent } = require('../src/core/officialSync');
const {
  getScreenResolutionForModel,
  installCustomFonts,
  installScreensaverPng,
  repairBookCoversAndCollections,
  sideloadBooks,
} = require('../src/core/mediaAndBooks');
const { applyKoreaderPreset } = require('../src/core/homebrewExtras');
const { evaluateFirmwareTransition, inspectUpdateBinFull } = require('../src/core/binInspector');
const { createFactoryRestoreTrigger } = require('../src/core/recoveryCatalog');
const {
  autoSnapshotBeforeRiskyWrite,
  deleteProfile,
  listBackups,
  listProfiles,
  saveProfile,
} = require('../src/core/deviceVault');

function makeTempKindle() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-v2-'));
  fs.mkdirSync(path.join(dir, 'documents'));
  fs.mkdirSync(path.join(dir, 'system'));
  return dir;
}

test('generateQrSvg and local helper HTTP server serve launcher page', async () => {
  const svg = await generateQrSvg('https://kindlemodding.org/vera');
  assert.match(svg, /<svg/);

  const srv = await startHelperServer({});
  try {
    assert.equal(srv.running, true);
    const res = await fetch(srv.url);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /KindleCrack Launcher/);
    assert.match(html, /kindlemodding\.org\/vera/);
  } finally {
    await stopHelperServer();
  }
});

test('parseOfficialGuideContent extracts inline step screenshots', () => {
  const html = `
    <div class="step"><h2>Open Browser</h2><div class="stepContent"><p>Tap browser</p><img src="./browser.png" /></div></div>
  `;
  const parsed = parseOfficialGuideContent(html, 'https://kindlemodding.org/jailbreaking/Nosebleed/');
  assert.equal(parsed.stepMedia[0].images[0], 'https://raw.githubusercontent.com/KindleModding/kindlemodding.github.io/main/content/jailbreaking/Nosebleed/browser.png');
});

test('mediaAndBooks installs screensavers, fonts, books, and repairs corrupt covers', async () => {
  const kindle = makeTempKindle();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-media-'));
  try {
    assert.deepEqual(getScreenResolutionForModel('PW5'), { width: 1236, height: 1648 });

    const ssRes = await installScreensaverPng(kindle, {
      fileName: 'Wall Paper.jpg',
      pngBase64: Buffer.from('fakepng').toString('base64'),
      workDir,
    });
    assert.equal(ssRes.fileName, 'Wall_Paper.png');
    assert.equal(fs.existsSync(path.join(kindle, 'linkss', 'screensavers', 'Wall_Paper.png')), true);

    const fontFile = path.join(workDir, 'Bookerly.ttf');
    fs.writeFileSync(fontFile, 'ttfdata');
    await installCustomFonts(kindle, [fontFile], workDir);
    assert.equal(fs.existsSync(path.join(kindle, 'USE_ALT_FONTS')), true);
    assert.equal(fs.existsSync(path.join(kindle, 'fonts', 'Bookerly.ttf')), true);

    const epubFile = path.join(workDir, 'Novel.epub');
    fs.writeFileSync(epubFile, 'epubdata');
    await sideloadBooks(kindle, [epubFile], { workDir });
    assert.equal(fs.existsSync(path.join(kindle, 'documents', 'Novel.epub')), true);

    fs.mkdirSync(path.join(kindle, 'system', 'thumbnails'), { recursive: true });
    fs.writeFileSync(path.join(kindle, 'system', 'thumbnails', 'broken.jpg'), '');
    fs.writeFileSync(path.join(kindle, 'system', 'thumbnails', 'valid.jpg'), Buffer.alloc(200, 1));
    const repair = repairBookCoversAndCollections(kindle);
    assert.deepEqual(repair.removedCorruptThumbs, ['broken.jpg']);
    assert.equal(fs.existsSync(path.join(kindle, 'system', 'thumbnails', 'valid.jpg')), true);
  } finally {
    fs.rmSync(kindle, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('applyKoreaderPreset updates lua settings cleanly', async () => {
  const kindle = makeTempKindle();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-ko-'));
  try {
    await applyKoreaderPreset(kindle, 'dark_night', {
      customSyncServer: 'https://sync.example.com',
      workDir,
    });
    const lua = fs.readFileSync(path.join(kindle, 'koreader', 'settings.reader.lua'), 'utf8');
    assert.match(lua, /\["night_mode"\] = true/);
    assert.match(lua, /\["kosync_custom_server"\] = "https:\/\/sync\.example\.com"/);
  } finally {
    fs.rmSync(kindle, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('inspectUpdateBinFull parses OTA header fields and evaluateFirmwareTransition checks safety', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-ota-'));
  try {
    const binPath = path.join(tmp, 'test_ota.bin');
    const buf = Buffer.alloc(128, 0);
    buf.write('FD04', 0, 'ascii');
    buf.writeUInt32LE(100, 4);
    buf.writeUInt32LE(200, 8);
    buf.writeUInt16LE(0x55, 12);
    buf.write('d41d8cd98f00b204e9800998ecf8427e', 16, 'ascii');
    fs.writeFileSync(binPath, buf);

    const info = inspectUpdateBinFull(binPath);
    assert.equal(info.magic, 'FD04');
    assert.equal(info.sourceRevision, 100);
    assert.equal(info.targetRevision, 200);
    assert.equal(info.deviceIdHex, '0x55');
    assert.equal(info.md5Sum, 'd41d8cd98f00b204e9800998ecf8427e');

    const fwEval = evaluateFirmwareTransition('PW5', '5.17.1', '5.18.3');
    assert.equal(fwEval.model.id, 'PW5');
    assert.ok(fwEval.targetRecommended);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('autoSnapshotBeforeRiskyWrite, profiles CRUD, and createFactoryRestoreTrigger work cleanly', () => {
  const kindle = makeTempKindle();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-prof-'));
  try {
    fs.mkdirSync(path.join(kindle, 'extensions', 'kual'), { recursive: true });
    fs.writeFileSync(path.join(kindle, 'extensions', 'kual', 'a.txt'), '1');

    autoSnapshotBeforeRiskyWrite(kindle, tmp, 'G001PX1', 'test1', 2);
    autoSnapshotBeforeRiskyWrite(kindle, tmp, 'G001PX1', 'test2', 2);
    autoSnapshotBeforeRiskyWrite(kindle, tmp, 'G001PX1', 'test3', 2);
    assert.equal(listBackups(path.join(tmp, 'auto-snapshots')).length <= 2, true);

    const profilesFile = path.join(tmp, 'profiles.json');
    saveProfile(profilesFile, { serial: 'G001PX1234', nickname: 'My PW5', modelId: 'PW5', firmware: '5.18.1' });
    assert.equal(listProfiles(profilesFile).length, 1);
    deleteProfile(profilesFile, 'G001PX1234');
    assert.equal(listProfiles(profilesFile).length, 0);

    const trig = createFactoryRestoreTrigger(kindle);
    assert.equal(fs.existsSync(trig.flagPath), true);
  } finally {
    fs.rmSync(kindle, { recursive: true, force: true });
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
