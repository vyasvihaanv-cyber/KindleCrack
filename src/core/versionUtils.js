/**
 * Utilities for parsing and comparing Amazon Kindle firmware version strings
 * (which can have 2 to 5 numeric components, e.g. "5.16.2.1.1" or "5.18.5.0.1").
 */

/**
 * Parse a firmware version string into an array of integer segments.
 * Returns null if the string is empty or contains non-numeric parts.
 * @param {string} versionStr
 * @returns {number[] | null}
 */
function parseFirmwareVersion(versionStr) {
  if (typeof versionStr !== 'string') return null;
  const cleaned = versionStr.trim().replace(/^v/i, '');
  if (!cleaned) return null;
  const parts = cleaned.split('.');
  if (parts.length < 2 || parts.length > 6) return null;
  const nums = [];
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    nums.push(Number(part));
  }
  return nums;
}

/**
 * Compare two Kindle firmware version strings.
 * Returns -1 if a < b, 0 if equal, 1 if a > b, or null if either is invalid.
 * @param {string} a
 * @param {string} b
 * @returns {number | null}
 */
function compareFirmware(a, b) {
  const pa = parseFirmwareVersion(a);
  const pb = parseFirmwareVersion(b);
  if (!pa || !pb) return null;
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

/**
 * Check whether `version` lies within [minVersion, maxVersion] inclusive.
 * Either bound may be null/undefined to leave that side open.
 * @param {string} version
 * @param {string | null} minVersion
 * @param {string | null} maxVersion
 * @returns {boolean}
 */
function isFirmwareInRange(version, minVersion, maxVersion) {
  if (!parseFirmwareVersion(version)) return false;
  if (minVersion) {
    const cmpMin = compareFirmware(version, minVersion);
    if (cmpMin === null || cmpMin < 0) return false;
  }
  if (maxVersion) {
    const cmpMax = compareFirmware(version, maxVersion);
    if (cmpMax === null || cmpMax > 0) return false;
  }
  return true;
}

module.exports = {
  parseFirmwareVersion,
  compareFirmware,
  isFirmwareInRange,
};
