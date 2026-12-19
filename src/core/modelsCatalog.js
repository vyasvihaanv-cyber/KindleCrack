const officialKindles = require('./official-kindles.json');

let activeKindles = officialKindles;

/**
 * Replace the active Kindle models dataset with freshly synced data
 * from KindleModding/kindlemodding.github.io.
 * @param {Array} kindlesList
 */
function setKindlesCatalog(kindlesList) {
  if (Array.isArray(kindlesList) && kindlesList.length > 0) {
    activeKindles = kindlesList;
  }
}

/**
 * Return the current list of normalized Kindle model descriptors.
 */
function getModelsList() {
  const seen = new Set();
  const list = [];
  for (const k of activeKindles) {
    const id = k.generation_nickname;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name = k.amazon_name || id;
    const isModernMtp = ['KT6', 'PW6', 'CS', 'KS', 'KS2'].includes(id);
    list.push({
      id,
      name,
      platform: k.platform || null,
      board: k.board || null,
      lastFirmware: k.last_firmware || null,
      usesMtp: isModernMtp,
      supportsAds: !['KS', 'KS2', 'CS'].includes(id),
      arch: ['PW5', 'KT5', 'KT6', 'PW6', 'CS', 'KS', 'KS2'].includes(id) ? 'armhf' : 'armel',
      raw: k,
    });
  }
  return list;
}

/**
 * Exact serial code parser matching kindlemodding.org/jailbreakFinder.js:
 * - G-prefixed serials: serial_version 1, 3-char code at substring(3, 6)
 * - Hex-prefixed serials (0-9, A-F): serial_version 0, 2-char code at substring(2, 4)
 * - Also accepts raw 2-char or 3-char device codes directly.
 * @param {string} serial
 */
function getSerialInfo(serial) {
  if (typeof serial !== 'string') return null;
  const clean = serial.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return null;

  if (clean.length === 2 || clean.length === 3) {
    return {
      serial_version: clean.length === 2 ? 0 : 1,
      device_code: clean,
    };
  }

  if (clean[0] === 'G') {
    if (clean.length < 6) return null;
    return {
      serial_version: 1,
      device_code: clean.substring(3, 6),
    };
  }

  if (/^[0-9A-F]$/.test(clean[0])) {
    if (clean.length < 4) return null;
    return {
      serial_version: 0,
      device_code: clean.substring(2, 4),
    };
  }

  return null;
}

/**
 * Identify a Kindle model from a serial number (full or 6+ chars) or direct device code.
 * Matches against official KindleModding kindles.json.
 * @param {string} serial
 * @returns {object | null}
 */
function identifyModelBySerial(serial) {
  const info = getSerialInfo(serial);
  if (!info) return null;

  for (const kindle of activeKindles) {
    if (Number(kindle.serial_version) < info.serial_version) continue;
    const codes = kindle.device_codes || {};
    if (Object.prototype.hasOwnProperty.call(codes, info.device_code)) {
      const id = kindle.generation_nickname;
      return {
        id,
        name: kindle.amazon_name || id,
        deviceCode: info.device_code,
        kindletoolName: codes[info.device_code]?.kindletool_name || null,
        lastFirmware: kindle.last_firmware || null,
        arch: ['PW5', 'KT5', 'KT6', 'PW6', 'CS', 'KS', 'KS2'].includes(id) ? 'armhf' : 'armel',
        usesMtp: ['KT6', 'PW6', 'CS', 'KS', 'KS2'].includes(id),
        supportsAds: !['KS', 'KS2', 'CS'].includes(id),
      };
    }
  }

  return null;
}

/**
 * Return a model entry by its short nickname ID (e.g., "PW5", "KT5", "PW6").
 * @param {string} id
 */
function getModelById(id) {
  if (!id) return null;
  const upper = id.toUpperCase();
  return getModelsList().find((m) => m.id === upper) || null;
}

module.exports = {
  getModelsList,
  getModelById,
  getSerialInfo,
  identifyModelBySerial,
  setKindlesCatalog,
};
