const test = require('node:test');
const assert = require('node:assert/strict');

const { parseFirmwareVersion, compareFirmware, isFirmwareInRange } = require('../src/core/versionUtils');
const { identifyModelBySerial, getSerialInfo } = require('../src/core/modelsCatalog');
const { findMatchingJailbreaks } = require('../src/core/jailbreakCatalog');
const { parseOfficialGuideContent } = require('../src/core/officialSync');
const { extractSerialFromPnpId } = require('../src/core/deviceDetector');

test('parseFirmwareVersion and compareFirmware handle 3 to 5 segment Kindle versions', () => {
  assert.deepEqual(parseFirmwareVersion('5.18.5.0.1'), [5, 18, 5, 0, 1]);
  assert.equal(compareFirmware('5.18.1', '5.18.5.0.1'), -1);
  assert.equal(compareFirmware('5.16.2.1.1', '5.16.2.1'), 1);
  assert.equal(compareFirmware('5.18.0', '5.18'), 0);
  assert.equal(compareFirmware('invalid', '5.18.1'), null);
  assert.equal(isFirmwareInRange('5.18.5.0.1', '5.18.1', '5.18.5.0.1'), true);
  assert.equal(isFirmwareInRange('5.18.6', '5.18.1', '5.18.5.0.1'), false);
});

test('identifyModelBySerial resolves official kindles.json device codes', () => {
  assert.equal(getSerialInfo('G001PX1234567890')?.device_code, '1PX');
  assert.equal(identifyModelBySerial('G001PX1234567890')?.id, 'PW5');
  assert.equal(identifyModelBySerial('G090WH1234567890')?.id, 'KT4');
  assert.equal(identifyModelBySerial('G090G11234567890')?.id, 'PW3');
  assert.equal(identifyModelBySerial('G002AQ1234567890')?.id, 'KT5');
  assert.equal(identifyModelBySerial('G002271234567890')?.id, 'KS');
  assert.equal(identifyModelBySerial('XX'), null);
});

test('findMatchingJailbreaks matches Véra, WinterBreak, AdBreak, Nosebleed, Shadow, SpringBreak, and WinterBreak2', () => {
  // PW6 on 5.19.6 -> Véra (and Shadow in alternatives)
  const vera = findMatchingJailbreaks({ modelId: 'PW6', firmware: '5.19.6', isRegistered: false, hasAds: false });
  assert.equal(vera.recommended?.id, 'vera');
  assert.equal(vera.alternatives.some((m) => m.id === 'shadow'), true);

  // PW5 on 5.17.0 registered -> WinterBreak in matches
  const wb = findMatchingJailbreaks({ modelId: 'PW5', firmware: '5.17.0', isRegistered: true, hasAds: false });
  assert.equal(
    wb.recommended?.id === 'winterbreak' || wb.alternatives.some((m) => m.id === 'winterbreak'),
    true
  );

  // PW5 on 5.18.3 with ads -> matches official jailbreaks.json order (SpiderCat first, plus Véra, AdBreak, SpringBreak)
  const pw5Ad = findMatchingJailbreaks({ modelId: 'PW5', firmware: '5.18.3', isRegistered: true, hasAds: true });
  assert.equal(pw5Ad.recommended?.id, 'spidercat');
  assert.equal(pw5Ad.alternatives.some((m) => m.id === 'vera'), true);
  assert.equal(pw5Ad.alternatives.some((m) => m.id === 'adbreak'), true);
  assert.equal(pw5Ad.alternatives.some((m) => m.id === 'springbreak'), true);

  // PW4 on 5.18.1 with ads -> AdBreak in matches
  const pw4Ad = findMatchingJailbreaks({ modelId: 'PW4', firmware: '5.18.1', isRegistered: true, hasAds: true });
  assert.equal(
    pw4Ad.recommended?.id === 'adbreak' || pw4Ad.alternatives.some((m) => m.id === 'adbreak'),
    true
  );

  // Colorsoft on 5.18.3 cannot use AdBreak even if hasAds=true
  const cs = findMatchingJailbreaks({ modelId: 'CS', firmware: '5.18.3', isRegistered: true, hasAds: true });
  assert.equal(cs.alternatives.some((m) => m.id === 'adbreak'), false);

  // Unregistered KT4 on 5.15.1 -> WinterBreak2
  const wb2 = findMatchingJailbreaks({ modelId: 'KT4', firmware: '5.15.1', isRegistered: false, hasAds: false });
  assert.equal(wb2.recommended?.id, 'winterbreak2');
});

test('parseOfficialGuideContent extracts steps and download links from KindleModding markdown', () => {
  const sample = `
    <div class="step"><h2>Download release</h2><div class="stepContent"><a href="./nosebleed.zip" class="button">Download</a></div></div>
    <div class="step"><h2>Copy files</h2><div class="stepContent"><p>Copy files to Kindle root.</p></div></div>
  `;
  const parsed = parseOfficialGuideContent(sample, 'https://kindlemodding.org/jailbreaking/Nosebleed/');
  assert.equal(parsed.steps.length, 2);
  assert.equal(parsed.downloadUrls[0], 'https://kindlemodding.org/jailbreaking/Nosebleed/nosebleed.zip');
});

test('extractSerialFromPnpId parses Windows USB PnP DeviceIDs', () => {
  assert.equal(
    extractSerialFromPnpId('USBSTOR\\DISK&VEN_KINDLE&PROD_INTERNAL_STORAGE&REV_0409\\G001PX1234567890&0'),
    'G001PX1234567890'
  );
  assert.equal(
    extractSerialFromPnpId('USB\\VID_1949&PID_9981\\G002AQ0011223344'),
    'G002AQ0011223344'
  );
  assert.equal(extractSerialFromPnpId('USB\\VID_045E&PID_07A5\\5&1A2B3C'), null);
});
