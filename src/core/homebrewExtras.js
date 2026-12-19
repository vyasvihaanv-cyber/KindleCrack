const fs = require('fs');
const path = require('path');
const { copyPayloadToKindle, resolveTarget } = require('./kindleTransport');
const { downloadFile, extractArchive, resolveGithubReleaseAsset } = require('./downloader');

const SHADOW_CLEANUP_URL =
  'https://kindlemodding.org/jailbreaking/Shadow/cleanup-shadow-dirs.sh';

const HOMEBREW_CATALOG = [
  {
    id: 'fbink',
    name: 'FBInk (Framebuffer Text/Image Printer)',
    category: 'Core Utility',
    description: 'Essential CLI/library used by scriptlets and KUAL extensions to print to the Kindle e-ink screen.',
    type: 'github-release',
    owner: 'NiLuJe',
    repo: 'FBInk',
    assetPattern: /fbink.*\.(zip|tar\.gz|tar\.xz)$/i,
    targetSubdir: 'extensions/fbink',
  },
  {
    id: 'usbnetwork',
    name: 'USBNetwork (SSH over USB & Wi-Fi)',
    category: 'Developer / SSH',
    description: 'Enables SSH/SFTP over USB (192.168.15.244) and Wi-Fi for remote KindleCrack control.',
    type: 'info-or-mrpi',
    guideUrl: 'https://www.mobileread.com/forums/showthread.php?t=225030',
  },
  {
    id: 'skipwelcome',
    name: 'SkipWelcome / Demo Bypass Scriptlet',
    category: 'Utility',
    description: 'Creates a scriptlet to skip initial Amazon registration screen on jailbroken Kindles.',
    type: 'scriptlet-template',
    scriptBody: 'touch /mnt/us/SKIP_WELCOME\ntouch /var/local/SKIP_WELCOME 2>/dev/null\necho "Welcome skip flag applied!"',
  },
  {
    id: 'shadow-cleanup',
    name: 'Shadow Cleanup Scriptlet',
    category: 'Cleanup',
    description: 'Official cleanup-shadow-dirs.sh to remove empty dummy folders left by the Shadow jailbreak.',
    type: 'shadow-cleanup',
  },
  {
    id: 'simpleui',
    name: 'SimpleUI KOPlugin',
    category: 'KOPlugin',
    description: 'Clean minimal KOReader home/library UI plugin.',
    type: 'koplugin',
    owner: 'doctorhetfield-cmd',
    repo: 'simpleui.koplugin',
  },
  {
    id: 'zenui',
    name: 'ZenUI KOPlugin',
    category: 'KOPlugin',
    description: 'Distraction-free KOReader UI theme plugin.',
    type: 'koplugin',
    owner: 'AnthonyGress',
    repo: 'zen_ui.koplugin',
  },
  {
    id: 'storefront',
    name: 'Storefront KOPlugin',
    category: 'KOPlugin',
    description: 'On-device KOPlugin storefront browser.',
    type: 'koplugin',
    owner: 'ultimatejimmy',
    repo: 'storefront.koplugin',
  },
];

const KOREADER_PRESETS = {
  balanced: {
    name: 'Balanced E-Ink Defaults',
    settings: {
      night_mode: 'false',
      DCREREADER_CONFIG_FONT_SIZE: '22',
      show_bottom_menu: 'true',
      kosync_enabled: 'false',
    },
  },
  dark_night: {
    name: 'Night Reading (Inverted Dark Mode)',
    settings: {
      night_mode: 'true',
      DCREREADER_CONFIG_FONT_SIZE: '24',
      show_bottom_menu: 'false',
    },
  },
  minimal_gestures: {
    name: 'Minimal Distraction-Free + Kosync Ready',
    settings: {
      night_mode: 'false',
      show_bottom_menu: 'false',
      kosync_enabled: 'true',
    },
  },
};

const RECOMMENDED_KOPLUGINS = HOMEBREW_CATALOG.filter((i) => i.type === 'koplugin');

async function installShadowCleanupScriptlet(target, context) {
  const resolved = resolveTarget(target);
  const log = typeof context.onLog === 'function' ? context.onLog : () => {};
  const stageDir = path.join(context.workDir, 'staging', 'scriptlets');
  fs.mkdirSync(stageDir, { recursive: true });
  const localScript = path.join(stageDir, 'cleanup-shadow-dirs.sh');

  log('Downloading cleanup-shadow-dirs.sh from kindlemodding.org...');
  await downloadFile(SHADOW_CLEANUP_URL, localScript, { force: true });
  await copyPayloadToKindle(resolved, localScript, 'documents');
  log('Installed cleanup-shadow-dirs.sh into documents/. Run it from your Kindle library.');
  return { fileName: 'cleanup-shadow-dirs.sh' };
}

async function createCustomScriptlet(target, options) {
  const resolved = resolveTarget(target);
  const name = String(options.name || 'Custom Script').trim();
  const author = String(options.author || 'KindleCrack').trim();
  const useFbink = options.useFbink !== false;
  const body = String(options.scriptBody || 'echo "Hello from KindleCrack!"').replace(/\r\n/g, '\n');

  const safeSlug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'custom_script';
  const fileName = `${safeSlug}.sh`;

  const lines = ['#!/bin/sh', `# Name: ${name}`, `# Author: ${author}`];
  if (!useFbink) {
    lines.push('# DontUseFBInk');
  }
  lines.push('', body, '');
  const content = lines.join('\n');

  const stageDir = path.join(options.workDir, 'staging', 'scriptlets');
  fs.mkdirSync(stageDir, { recursive: true });
  const localPath = path.join(stageDir, fileName);
  fs.writeFileSync(localPath, content, { encoding: 'utf8' });

  await copyPayloadToKindle(resolved, localPath, 'documents');
  return { fileName, localPath };
}

async function installKoPluginFromRepo(target, pluginId, context) {
  const resolved = resolveTarget(target);
  const log = typeof context.onLog === 'function' ? context.onLog : () => {};
  const plugin = RECOMMENDED_KOPLUGINS.find((p) => p.id === pluginId);
  if (!plugin) throw new Error(`Unknown KOPlugin: ${pluginId}`);

  log(`Fetching ${plugin.name} (${plugin.owner}/${plugin.repo})...`);
  let downloadUrl;
  let archiveName;
  try {
    const asset = await resolveGithubReleaseAsset(plugin.owner, plugin.repo, /\.zip$/i);
    downloadUrl = asset.downloadUrl;
    archiveName = `${plugin.id}_${asset.tag}_${asset.name}`;
  } catch {
    downloadUrl = `https://github.com/${plugin.owner}/${plugin.repo}/archive/refs/heads/main.zip`;
    archiveName = `${plugin.id}_main.zip`;
  }

  const cachePath = path.join(context.workDir, 'cache', archiveName);
  await downloadFile(downloadUrl, cachePath);

  const stageDir = path.join(context.workDir, 'staging', `koplugin_${plugin.id}`);
  await extractArchive(cachePath, stageDir);

  const entries = fs.readdirSync(stageDir, { withFileTypes: true });
  const pluginFolder = entries.find((e) => e.isDirectory() && e.name.endsWith('.koplugin'));
  if (pluginFolder) {
    await copyPayloadToKindle(
      resolved,
      path.join(stageDir, pluginFolder.name),
      `koreader/plugins/${pluginFolder.name}`
    );
  } else {
    const firstDir = entries.find((e) => e.isDirectory());
    const sourceToCopy = firstDir ? path.join(stageDir, firstDir.name) : stageDir;
    await copyPayloadToKindle(
      resolved,
      sourceToCopy,
      `koreader/plugins/${plugin.repo.replace(/\.koplugin$/i, '')}.koplugin`
    );
  }

  log(`Installed ${plugin.name} into koreader/plugins/.`);
  return { plugin: plugin.name };
}

/**
 * Install any item from the curated Homebrew Catalog.
 */
async function installHomebrewItem(target, itemId, context) {
  const item = HOMEBREW_CATALOG.find((i) => i.id === itemId);
  if (!item) throw new Error(`Unknown homebrew item: ${itemId}`);

  if (item.type === 'koplugin') {
    return installKoPluginFromRepo(target, item.id, context);
  }
  if (item.type === 'shadow-cleanup') {
    return installShadowCleanupScriptlet(target, context);
  }
  if (item.type === 'scriptlet-template') {
    return createCustomScriptlet(target, {
      name: item.name,
      author: 'KindleCrack',
      useFbink: true,
      scriptBody: item.scriptBody,
      workDir: context.workDir,
    });
  }
  if (item.type === 'github-release') {
    const asset = await resolveGithubReleaseAsset(item.owner, item.repo, item.assetPattern);
    const cachePath = path.join(context.workDir, 'cache', `${item.id}_${asset.name}`);
    await downloadFile(asset.downloadUrl, cachePath);
    const stageDir = path.join(context.workDir, 'staging', `hb_${item.id}`);
    await extractArchive(cachePath, stageDir);
    await copyPayloadToKindle(target, stageDir, item.targetSubdir || 'extensions');
    return { installed: item.name, tag: asset.tag };
  }
  throw new Error(`"${item.name}" opens an external package thread: ${item.guideUrl}`);
}

/**
 * Apply a KOReader settings preset (updates/creates koreader/settings.reader.lua keys cleanly).
 */
async function applyKoreaderPreset(target, presetId, { customSyncServer = null, workDir }) {
  const resolved = resolveTarget(target);
  const preset = KOREADER_PRESETS[presetId];
  if (!preset) throw new Error(`Unknown KOReader preset: ${presetId}`);

  const settings = { ...preset.settings };
  if (customSyncServer) {
    settings.kosync_custom_server = `"${String(customSyncServer).replace(/"/g, '')}"`;
    settings.kosync_enabled = 'true';
  }

  const luaPathLocal = path.join(workDir, 'staging', 'koreader-cfg', 'settings.reader.lua');
  fs.mkdirSync(path.dirname(luaPathLocal), { recursive: true });

  let existingLua = '';
  if (resolved.rootPath) {
    const kindleLua = path.join(resolved.rootPath, 'koreader', 'settings.reader.lua');
    if (fs.existsSync(kindleLua)) {
      existingLua = fs.readFileSync(kindleLua, 'utf8');
    }
  }

  let updated = existingLua || '-- KindleCrack KOReader Settings\nreturn {\n}\n';
  for (const [k, v] of Object.entries(settings)) {
    const keyRe = new RegExp(`(\\["${k}"\\]\\s*=\\s*)([^,\\n]+)`, 'g');
    if (keyRe.test(updated)) {
      updated = updated.replace(keyRe, `$1${v}`);
    } else {
      updated = updated.replace(/\}\s*$/, `    ["${k}"] = ${v},\n}\n`);
    }
  }

  fs.writeFileSync(luaPathLocal, updated, 'utf8');
  await copyPayloadToKindle(resolved, luaPathLocal, 'koreader');
  return { preset: preset.name, appliedKeys: Object.keys(settings) };
}

/**
 * Install a StarDict dictionary (.zip or folder) into `koreader/data/dict/`.
 */
async function installKoreaderDictionary(target, dictArchivePath, workDir) {
  const resolved = resolveTarget(target);
  if (!dictArchivePath || !fs.existsSync(dictArchivePath)) {
    throw new Error('Dictionary file/archive does not exist.');
  }
  const dictName = path.basename(dictArchivePath, path.extname(dictArchivePath));
  if (/\.zip$|\.tar\.gz$|\.tar\.xz$/i.test(dictArchivePath)) {
    const stageDir = path.join(workDir, 'staging', 'dict', dictName);
    await extractArchive(dictArchivePath, stageDir);
    await copyPayloadToKindle(resolved, stageDir, `koreader/data/dict/${dictName}`);
  } else {
    await copyPayloadToKindle(resolved, dictArchivePath, 'koreader/data/dict');
  }
  return { dictionary: dictName };
}

module.exports = {
  HOMEBREW_CATALOG,
  KOREADER_PRESETS,
  RECOMMENDED_KOPLUGINS,
  applyKoreaderPreset,
  createCustomScriptlet,
  installHomebrewItem,
  installKoPluginFromRepo,
  installKoreaderDictionary,
  installShadowCleanupScriptlet,
};
