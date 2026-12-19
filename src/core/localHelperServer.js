const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');

let activeServer = null;
let activePort = null;

/**
 * Generate a crisp SVG QR code string for any URL.
 * @param {string} text
 * @returns {Promise<string>}
 */
async function generateQrSvg(text) {
  return QRCode.toString(String(text || 'https://kindlemodding.org'), {
    type: 'svg',
    margin: 1,
    width: 180,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

function getLanIpAddress() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

/**
 * Start a tiny Kindle-friendly HTTP helper server on LAN so users can open a short
 * local URL in the Kindle Experimental Browser and tap giant links instead of typing long URLs.
 * Also serves cached exploit zips/bins from `cacheDir` if available.
 */
async function startHelperServer({ links = [], cacheDir = null }) {
  if (activeServer) {
    await stopHelperServer();
  }

  const defaultLinks = [
    { label: 'Véra Jailbreak (kindlemodding.org/vera)', url: 'https://kindlemodding.org/vera' },
    { label: 'Nosebleed Jailbreak (kindlemodding.org/nosb)', url: 'https://kindlemodding.org/nosb' },
    { label: 'Sanctuary Scroll Check (HTTP)', url: 'http://sanctuary.skyvincent.com/scroll' },
    { label: 'Sanctuary Exploit (HTTP)', url: 'http://sanctuary.skyvincent.com/' },
    { label: 'WinterBreak2 (penguins184.xyz/wb2)', url: 'https://penguins184.xyz/wb2' },
    { label: 'SpiderCat (kindlemodding.org/spidercat)', url: 'https://kindlemodding.org/spidercat' },
    ...links,
  ];

  activeServer = http.createServer((req, res) => {
    const reqUrl = (req.url || '/').split('?')[0];

    if (reqUrl.startsWith('/files/') && cacheDir && fs.existsSync(cacheDir)) {
      const requested = path.basename(decodeURIComponent(reqUrl.slice(7)));
      const filePath = path.join(cacheDir, requested);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${requested}"`,
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
      res.writeHead(404);
      res.end('File not found');
      return;
    }

    const cachedFiles =
      cacheDir && fs.existsSync(cacheDir)
        ? fs.readdirSync(cacheDir).filter((f) => /\.(zip|bin|sh|tar\.gz)$/i.test(f))
        : [];

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>KindleCrack Local Helper</title>
  <style>
    body { font-family: sans-serif; background: #fff; color: #000; padding: 20px; max-width: 640px; margin: 0 auto; }
    h1 { border-bottom: 2px solid #000; padding-bottom: 8px; }
    a.btn { display: block; border: 2px solid #000; padding: 14px 16px; margin: 12px 0; text-decoration: none; color: #000; font-size: 18px; font-weight: bold; }
  </style>
</head>
<body>
  <h1>KindleCrack Launcher</h1>
  <p>Tap a link below on your Kindle browser:</p>
  ${defaultLinks.map((l) => `<a class="btn" href="${l.url}">${l.label}</a>`).join('\n')}
  ${
    cachedFiles.length
      ? `<h2>Local Staged Downloads</h2>${cachedFiles
          .map((f) => `<a class="btn" href="/files/${encodeURIComponent(f)}">${f}</a>`)
          .join('\n')}`
      : ''
  }
</body>
</html>`;

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });

  await new Promise((resolve, reject) => {
    activeServer.once('error', reject);
    activeServer.listen(0, '0.0.0.0', () => {
      activePort = activeServer.address().port;
      resolve();
    });
  });

  const lanIp = getLanIpAddress();
  const url = `http://${lanIp}:${activePort}/`;
  const qrSvg = await generateQrSvg(url);
  return { running: true, port: activePort, url, qrSvg };
}

async function stopHelperServer() {
  if (!activeServer) return { running: false };
  await new Promise((resolve) => activeServer.close(() => resolve()));
  activeServer = null;
  activePort = null;
  return { running: false };
}

function getHelperServerStatus() {
  if (!activeServer || !activePort) return { running: false };
  const url = `http://${getLanIpAddress()}:${activePort}/`;
  return { running: true, port: activePort, url };
}

module.exports = {
  generateQrSvg,
  getHelperServerStatus,
  startHelperServer,
  stopHelperServer,
};
