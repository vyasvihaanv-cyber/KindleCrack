/**
 * Kindle hardware model catalog and serial number prefix lookup table
 * aligned with kindlemodding.org / MobileRead device identifiers.
 */

const KINDLE_MODELS = [
  {
    id: 'KT2',
    name: 'Kindle 7th Gen (Basic 2014)',
    generation: 7,
    arch: 'armel',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['B0C6', '90C6', 'B0DD', '90DD'],
  },
  {
    id: 'PW2',
    name: 'Kindle Paperwhite 2 (6th Gen)',
    generation: 6,
    arch: 'armel',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['B0D4', '90D4', 'B0D5', '90D5', 'B0D6', '90D6', 'B0D7', '90D7', 'B0D8', '90D8', 'B0F2', '90F2', 'B017', '9017', 'B060', '9060', 'B061', '9061', 'B062', '9062', 'B05A', '905A', 'B0D9', '90D9', 'B0DA', '90DA', 'B0DB', '90DB', 'B0DC', '90DC'],
  },
  {
    id: 'KV',
    name: 'Kindle Voyage (7th Gen)',
    generation: 7,
    arch: 'armel',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['B013', '9013', 'B054', '9054', 'B053', '9053', 'B02A', '902A', 'B04F', '904F', 'B052', '9052'],
  },
  {
    id: 'PW3',
    name: 'Kindle Paperwhite 3 (7th Gen)',
    generation: 7,
    arch: 'armel',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['G090G1', 'G090G2', 'G090G4', 'G090G5', 'G090G6', 'G090G7', 'G090KB', 'G090KC', 'G090KD', 'G090KE', 'G090KF', 'G090LK', 'G090LL', 'B024', 'G090'],
  },
  {
    id: 'KOA1',
    name: 'Kindle Oasis 1 (8th Gen)',
    generation: 8,
    arch: 'armel',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['G0B0GC', 'G0B0GD', 'G0B0GF', 'G0B0GG', 'G0B0GH', 'G0B0GR', 'G0B0'],
  },
  {
    id: 'KT3',
    name: 'Kindle 8th Gen (Basic 2016)',
    generation: 8,
    arch: 'armel',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['G000K9', 'G000KA'],
  },
  {
    id: 'KOA2',
    name: 'Kindle Oasis 2 (9th Gen)',
    generation: 9,
    arch: 'armel',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['G000P8', 'G000S1', 'G000S2', 'G000SA'],
  },
  {
    id: 'PW4',
    name: 'Kindle Paperwhite 4 (10th Gen)',
    generation: 10,
    arch: 'armel',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['G000PP', 'G000T1', 'G000T2', 'G000T3', 'G000T6', 'G00102', 'G0016Q', 'G0016R', 'G0016S', 'G0016T', 'G0016U', 'G0016V', 'G001GT', 'G8S0PP', 'G8S0T1', 'G8S0T2', 'G8S0T6', 'G8S16Q', 'G8S16R', 'G8S16S', 'G8S16T', 'G8S16U', 'G8S16V'],
  },
  {
    id: 'KT4',
    name: 'Kindle 10th Gen (Basic 2019)',
    generation: 10,
    arch: 'armel',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['G090WF', 'G090WH', 'G090VB', 'G0910L'],
  },
  {
    id: 'KOA3',
    name: 'Kindle Oasis 3 (10th Gen)',
    generation: 10,
    arch: 'armel',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['G000WL', 'G000WM', 'G000WN', 'G000WP', 'G000WQ', 'G0011L'],
  },
  {
    id: 'PW5',
    name: 'Kindle Paperwhite 5 / SE (11th Gen)',
    generation: 11,
    arch: 'armhf',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['G001LG', 'G001PX', 'G00219', 'G0021A', 'G002BH', 'G002DK', 'G8S1LG', 'G8S1PX', 'G8S219', 'G8S21A', 'G8S2BH', 'G8S2DK'],
  },
  {
    id: 'KT5',
    name: 'Kindle 11th Gen (Basic 2022)',
    generation: 11,
    arch: 'armhf',
    usesMtp: false,
    supportsAds: true,
    prefixes: ['G002AP', 'G002AQ', 'G092AP', 'G8S2AP', 'G8S2AQ'],
  },
  {
    id: 'KS',
    name: 'Kindle Scribe (1st Gen 2022)',
    generation: 11,
    arch: 'armhf',
    usesMtp: true,
    supportsAds: false,
    prefixes: ['G00227', 'G0023L', 'G0023M', 'G0923M', 'G8S227', 'G8S23M'],
  },
  {
    id: 'KT6',
    name: 'Kindle 11th Gen Refresh (Basic 2024)',
    generation: 11,
    arch: 'armhf',
    usesMtp: true,
    supportsAds: true,
    prefixes: ['G002Y', 'G092Y', 'G8S2Y'],
  },
  {
    id: 'PW6',
    name: 'Kindle Paperwhite 6 / SE (12th Gen 2024)',
    generation: 12,
    arch: 'armhf',
    usesMtp: true,
    supportsAds: true,
    prefixes: ['G002R', 'G003', 'G8S2R', 'G8S3'],
  },
  {
    id: 'CS',
    name: 'Kindle Colorsoft (12th Gen 2024)',
    generation: 12,
    arch: 'armhf',
    usesMtp: true,
    supportsAds: false,
    prefixes: ['G002N', 'G8S2N'],
  },
  {
    id: 'KS2',
    name: 'Kindle Scribe 2 (2024)',
    generation: 12,
    arch: 'armhf',
    usesMtp: true,
    supportsAds: false,
    prefixes: ['G002X', 'G8S2X'],
  },
];

/**
 * Identify a Kindle model from a serial number (full or 4–8 char prefix).
 * Picks the longest matching prefix so specific 6-char codes take precedence
 * over shorter fallback prefixes.
 * @param {string} serial
 * @returns {object | null}
 */
function identifyModelBySerial(serial) {
  if (typeof serial !== 'string') return null;
  const normalized = serial.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (normalized.length < 4) return null;

  let bestMatch = null;
  let bestLen = 0;

  for (const model of KINDLE_MODELS) {
    for (const prefix of model.prefixes) {
      if (normalized.startsWith(prefix) && prefix.length > bestLen) {
        bestMatch = model;
        bestLen = prefix.length;
      }
    }
  }
  return bestMatch;
}

/**
 * Return a model entry by its short ID (e.g., "PW5", "KT5").
 * @param {string} id
 * @returns {object | null}
 */
function getModelById(id) {
  if (!id) return null;
  return KINDLE_MODELS.find((m) => m.id === id.toUpperCase()) || null;
}

module.exports = {
  KINDLE_MODELS,
  identifyModelBySerial,
  getModelById,
};
