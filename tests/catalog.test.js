const test = require('node:test');
const assert = require('node:assert/strict');

const { parseFirmwareVersion, compareFirmware, isFirmwareInRange } = require('../src/core/versionUtils');
const { identifyModelBySerial } = require('../src/core/modelsCatalog');
const { findMatchingJailbreaks } = require('../src/core/jailbreakCatalog');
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

test('identifyModelBySerial resolves longest prefix accurately', () => {
  assert.equal(identifyModelBySerial('G001PX1234567890')?.id, 'PW5');
  assert.equal(identifyModelBySerial('G090WH1234567890')?.id, 'KT4');
  assert.equal(identifyModelBySerial('G090G11234567890')?.id, 'PW3');
  assert.equal(identifyModelBySerial('G002AQ1234567890')?.id, 'KT5');
  assert.equal(identifyModelBySerial('G002R11234567890')?.id, 'PW6');
  assert.equal(identifyModelBySerial('G002N11234567890')?.id, 'CS');
  assert.equal(identifyModelBySerial('G002271234567890')?.id, 'KS');
  assert.equal(identifyModelBySerial('XX'), null);
});

test('findMatchingJailbreaks matches Véra, WinterBreak, AdBreak, and WinterBreak2 accurately', () => {
  // PW6 on 5.19.6 -> Véra
  const vera = findMatchingJailbreaks({ modelId: 'PW6', firmware: '5.19.6', isRegistered: false, hasAds: false });
  assert.equal(vera.recommended?.id, 'vera');

  // PW5 on 5.17.0 registered -> WinterBreak
  const wb = findMatchingJailbreaks({ modelId: 'PW5', firmware: '5.17.0', isRegistered: true, hasAds: false });
  assert.equal(wb.recommended?.id, 'winterbreak');

  // PW5 on 5.18.3 with ads -> Véra recommended (no ads/PC needed), AdBreak in alternatives
  const pw5Ad = findMatchingJailbreaks({ modelId: 'PW5', firmware: '5.18.3', isRegistered: true, hasAds: true });
  assert.equal(pw5Ad.recommended?.id, 'vera');
  assert.equal(pw5Ad.alternatives.some((m) => m.id === 'adbreak'), true);

  // PW4 on 5.18.3 with ads (not supported by Véra) -> AdBreak recommended
  const pw4Ad = findMatchingJailbreaks({ modelId: 'PW4', firmware: '5.18.3', isRegistered: true, hasAds: true });
  assert.equal(pw4Ad.recommended?.id, 'adbreak');

  // Scribe on 5.18.3 cannot use AdBreak even if hasAds=true -> Sanctuary
  const scribe = findMatchingJailbreaks({ modelId: 'KS', firmware: '5.18.3', isRegistered: true, hasAds: true });
  assert.notEqual(scribe.recommended?.id, 'adbreak');

  // Unregistered KT4 on 5.15.1 -> WinterBreak2
  const wb2 = findMatchingJailbreaks({ modelId: 'KT4', firmware: '5.15.1', isRegistered: false, hasAds: false });
  assert.equal(wb2.recommended?.id, 'winterbreak2');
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
