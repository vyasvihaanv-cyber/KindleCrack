const fs = require('fs');
const path = require('path');

const USER_AGENT = 'KindleCrack/1.0 (https://kindlemodding.org companion)';
const RAW_BASE = 'https://raw.githubusercontent.com/KindleModding/kindlemodding.github.io/main';
const SITE_BASE = 'https://kindlemodding.org';

async function fetchJsonWithFallback(urls) {
  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
      return { data: await res.json(), url };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('All endpoints failed');
}

async function fetchTextWithFallback(urls) {
  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
      return { text: await res.text(), url };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('All endpoints failed');
}

/**
 * Strip HTML tags and collapse whitespace into clean readable text.
 * @param {string} html
 * @returns {string}
 */
function htmlToCleanText(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h\d)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&rarr;/g, '->')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse official `<div class="step">` blocks and download links from a KindleModding
 * `__index.md` / HTML guide page.
 * @param {string} content
 * @param {string} guideUrl
 */
function parseOfficialGuideContent(content, guideUrl) {
  const steps = [];
  const stepMedia = [];
  const normalizedGuide = guideUrl.endsWith('/') ? guideUrl : `${guideUrl}/`;
  const relPath = guideUrl.replace(/^https?:\/\/[^/]+\//i, '').replace(/\/+$/, '');

  const pairRegex = /<div\s+class=["']step["'][^>]*>\s*<h2[^>]*>([\s\S]*?)<\/h2>\s*<div\s+class=["']stepContent["'][^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi;
  let match;
  while ((match = pairRegex.exec(content)) !== null) {
    const heading = htmlToCleanText(match[1]);
    const rawBody = match[2];
    const body = htmlToCleanText(rawBody);
    const stepText = heading && body ? `${heading}: ${body}` : heading || body;
    if (stepText) {
      steps.push(stepText);
      const images = [];
      const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
      let im;
      while ((im = imgRegex.exec(rawBody)) !== null) {
        const src = im[1].trim();
        const rawUrl = src.startsWith('http')
          ? src
          : `${RAW_BASE}/content/${relPath}/${src.replace(/^\.\//, '')}`;
        if (!images.includes(rawUrl)) images.push(rawUrl);
      }
      stepMedia.push({ heading, text: body, images });
    }
  }

  const downloadUrls = [];
  const hrefRegex = /href=["']([^"']+)["']/gi;
  let hm;
  while ((hm = hrefRegex.exec(content)) !== null) {
    const href = hm[1].trim();
    if (
      /\.(zip|tar\.gz|tgz|tar\.xz|exe|bin)(\?.*)?$/i.test(href) ||
      /github\.com\/[^/]+\/[^/]+\/releases/i.test(href)
    ) {
      const resolved = href.startsWith('http')
        ? href
        : new URL(href, normalizedGuide).toString();
      if (!downloadUrls.includes(resolved)) {
        downloadUrls.push(resolved);
      }
    }
  }

  return { steps, stepMedia, downloadUrls };
}

/**
 * Sync jailbreaks.json and kindles.json from the official KindleModding repository.
 * Saves cached copies in `syncDir` for offline reuse.
 * @param {string} syncDir
 */
async function syncOfficialCatalog(syncDir) {
  const [jbRes, kindlesRes] = await Promise.all([
    fetchJsonWithFallback([
      `${RAW_BASE}/static/jailbreaks.json`,
      `${SITE_BASE}/jailbreaks.json`,
    ]),
    fetchJsonWithFallback([
      `${RAW_BASE}/static/kindles.json`,
      `${SITE_BASE}/kindles.json`,
    ]),
  ]);

  if (!Array.isArray(jbRes.data) || !Array.isArray(kindlesRes.data)) {
    throw new Error('Official repository returned invalid JSON schema.');
  }

  const syncedAt = new Date().toISOString();
  if (syncDir) {
    fs.mkdirSync(syncDir, { recursive: true });
    fs.writeFileSync(path.join(syncDir, 'jailbreaks.json'), JSON.stringify(jbRes.data, null, 2));
    fs.writeFileSync(path.join(syncDir, 'kindles.json'), JSON.stringify(kindlesRes.data, null, 2));
    fs.writeFileSync(
      path.join(syncDir, 'meta.json'),
      JSON.stringify({ syncedAt, jailbreaksUrl: jbRes.url, kindlesUrl: kindlesRes.url }, null, 2)
    );
  }

  return {
    syncedAt,
    jailbreaksUrl: jbRes.url,
    kindlesUrl: kindlesRes.url,
    jailbreaks: jbRes.data,
    kindles: kindlesRes.data,
  };
}

/**
 * Load previously synced catalog files from `syncDir`, if present.
 * @param {string} syncDir
 */
function loadCachedOfficialCatalog(syncDir) {
  try {
    const jbPath = path.join(syncDir, 'jailbreaks.json');
    const kindlesPath = path.join(syncDir, 'kindles.json');
    const metaPath = path.join(syncDir, 'meta.json');
    if (!fs.existsSync(jbPath) || !fs.existsSync(kindlesPath)) return null;

    const jailbreaks = JSON.parse(fs.readFileSync(jbPath, 'utf8'));
    const kindles = JSON.parse(fs.readFileSync(kindlesPath, 'utf8'));
    const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : {};
    if (!Array.isArray(jailbreaks) || !Array.isArray(kindles)) return null;

    return {
      syncedAt: meta.syncedAt || null,
      jailbreaks,
      kindles,
    };
  } catch {
    return null;
  }
}

/**
 * Fetch the live guide markdown/HTML for a specific method path (e.g. "/jailbreaking/Nosebleed/").
 * Returns parsed steps and resolved download URLs.
 * @param {object} method
 */
async function fetchOfficialMethodGuide(method) {
  const relPath = String(method.rawUrl || method.url || '').replace(/^\/+|\/+$/g, '');
  if (!relPath || /^https?:\/\//i.test(method.rawUrl || '')) {
    return null;
  }

  const guideUrl = method.guideUrl || `${SITE_BASE}/${relPath}/`;
  const candidates = [
    `${RAW_BASE}/content/${relPath}/__index.md`,
    `${RAW_BASE}/content/${relPath}/index.md`,
    `${RAW_BASE}/content/${relPath}.md`,
    `${SITE_BASE}/${relPath}/`,
  ];

  const { text, url } = await fetchTextWithFallback(candidates);
  const parsed = parseOfficialGuideContent(text, guideUrl);
  return {
    sourceUrl: url,
    guideUrl,
    ...parsed,
  };
}

module.exports = {
  fetchOfficialMethodGuide,
  htmlToCleanText,
  loadCachedOfficialCatalog,
  parseOfficialGuideContent,
  syncOfficialCatalog,
};
