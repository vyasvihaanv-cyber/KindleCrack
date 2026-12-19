const fs = require('fs');
const path = require('path');
const { copyPayloadToKindle, resolveTarget } = require('./kindleTransport');
const { downloadFile, extractArchive, resolveGithubReleaseAsset } = require('./downloader');

const SHADOW_CLEANUP_URL =
  'https://kindlemodding.org/jailbreaking/Shadow/cleanup-shadow-dirs.sh';

const RECOMMENDED_KOPLUGINS = [
  {
    id: 'simpleui',
    name: 'SimpleUI KOPlugin',
    owner: 'doctorhetfield-cmd',
    repo: 'simpleui.koplugin',
    description: 'Clean minimal KOReader home/library UI plugin.',
  },
  {
    id: 'zenui',
    name: 'ZenUI KOPlugin',
    owner: 'AnthonyGress',
    repo: 'zen_ui.koplugin',
    description: 'Distraction-free KOReader UI theme plugin.',
  },
  {
    id: 'storefront',
    name: 'Storefront KOPlugin',
    owner: 'ultimatejimmy',
    repo: 'storefront.koplugin',
    description: 'On-device KOPlugin storefront browser.',
  },
];

/**
 * Download and install Shadow's cleanup-shadow-dirs.sh scriptlet into documents/.
 */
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

/**
 * Build a Kindle-compatible LF-normalized .sh scriptlet using official kindlemodding.org headers
 * and copy it into documents/.
 */
async function createCustomScriptlet(target, options) {
  const resolved = resolveTarget(target);
  const name = String(options.name || 'Custom Script').trim();
  const author = String(options.author || 'KindleCrack').trim();
  const useFbink = options.useFbink !== false;
  const body = String(options.scriptBody || 'echo "Hello from KindleCrack!"').replace(/\r\n/g, '\n');

  const safeSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'custom_script';
  const fileName = `${safeSlug}.sh`;

  const lines = [
    '#!/bin/sh',
    `# Name: ${name}`,
    `# Author: ${author}`,
  ];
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

/**
 * Download and install a KOPlugin from GitHub into koreader/plugins/.
 */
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

  // Find *.koplugin folder if present, otherwise rename root extracted folder to <id>.koplugin
  const entries = fs.readdirSync(stageDir, { withFileTypes: true });
  let pluginFolder = entries.find((e) => e.isDirectory() && e.name.endsWith('.koplugin'));
  let sourceToCopy;
  if (pluginFolder) {
    sourceToCopy = path.join(stageDir, pluginFolder.name);
    await copyPayloadToKindle(resolved, sourceToCopy, `koreader/plugins/${pluginFolder.name}`);
  } else {
    const firstDir = entries.find((e) => e.isDirectory());
    sourceToCopy = firstDir ? path.join(stageDir, firstDir.name) : stageDir;
    await copyPayloadToKindle(resolved, sourceToCopy, `koreader/plugins/${plugin.repo.replace(/\.koplugin$/i, '')}.koplugin`);
  }

  log(`Installed ${plugin.name} into koreader/plugins/.`);
  return { plugin: plugin.name };
}

module.exports = {
  RECOMMENDED_KOPLUGINS,
  createCustomScriptlet,
  installKoPluginFromRepo,
  installShadowCleanupScriptlet,
};
