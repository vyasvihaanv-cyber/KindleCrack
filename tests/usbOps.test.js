const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  assertSafeKindleRoot,
  cleanStrayUpdateFiles,
  copyRecursiveSync,
  createLegacyOtaBlocker,
} = require('../src/core/usbOperations');
const { replaceAdDetailsHtml } = require('../src/core/adbreakHelper');

function makeTempKindleRoot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kindlemodder-test-'));
  fs.mkdirSync(path.join(dir, 'documents'));
  fs.mkdirSync(path.join(dir, 'system'));
  return dir;
}

test('assertSafeKindleRoot rejects system drive root and non-Kindle directories', () => {
  assert.throws(() => assertSafeKindleRoot('C:\\'), /system drive|does not look like/i);

  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-kindle-'));
  try {
    assert.throws(() => assertSafeKindleRoot(emptyDir), /does not look like a mounted Kindle root/);
  } finally {
    fs.rmSync(emptyDir, { recursive: true, force: true });
  }
});

test('copyRecursiveSync preserves hidden dotfiles and directories', () => {
  const src = fs.mkdtempSync(path.join(os.tmpdir(), 'km-src-'));
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'km-dest-'));
  try {
    fs.mkdirSync(path.join(src, '.active_content_sandbox', 'nested'), { recursive: true });
    fs.writeFileSync(path.join(src, '.active_content_sandbox', 'nested', 'payload.js'), 'ok');
    fs.writeFileSync(path.join(src, '.hidden_flag'), '1');

    const stats = copyRecursiveSync(src, dest);
    assert.equal(stats.filesCopied, 2);
    assert.equal(
      fs.readFileSync(path.join(dest, '.active_content_sandbox', 'nested', 'payload.js'), 'utf8'),
      'ok'
    );
    assert.equal(fs.readFileSync(path.join(dest, '.hidden_flag'), 'utf8'), '1');
  } finally {
    fs.rmSync(src, { recursive: true, force: true });
    fs.rmSync(dest, { recursive: true, force: true });
  }
});

test('cleanStrayUpdateFiles deletes OTA bins while preserving hotfix bins', () => {
  const kindle = makeTempKindleRoot();
  try {
    fs.writeFileSync(path.join(kindle, 'update.bin.tmp.partial'), 'partial');
    fs.writeFileSync(path.join(kindle, 'update_kindle_5.18.1.bin'), 'ota');
    fs.writeFileSync(path.join(kindle, 'Update_hotfix_universal.bin'), 'hotfix');

    const res = cleanStrayUpdateFiles(kindle);
    assert.equal(res.removed.length, 2);
    assert.equal(fs.existsSync(path.join(kindle, 'update.bin.tmp.partial')), false);
    assert.equal(fs.existsSync(path.join(kindle, 'update_kindle_5.18.1.bin')), false);
    assert.equal(fs.existsSync(path.join(kindle, 'Update_hotfix_universal.bin')), true);
  } finally {
    fs.rmSync(kindle, { recursive: true, force: true });
  }
});

test('createLegacyOtaBlocker creates update.bin.tmp.partial folder idempotently', () => {
  const kindle = makeTempKindleRoot();
  try {
    const first = createLegacyOtaBlocker(kindle);
    assert.equal(first.created, true);
    assert.equal(fs.statSync(path.join(kindle, 'update.bin.tmp.partial')).isDirectory(), true);

    const second = createLegacyOtaBlocker(kindle);
    assert.equal(second.created, false);
  } finally {
    fs.rmSync(kindle, { recursive: true, force: true });
  }
});

test('replaceAdDetailsHtml replaces every nested details.html with adbreak.html', () => {
  const assets = fs.mkdtempSync(path.join(os.tmpdir(), 'km-assets-'));
  try {
    fs.mkdirSync(path.join(assets, 'ad1'), { recursive: true });
    fs.mkdirSync(path.join(assets, 'ad2', 'sub'), { recursive: true });
    fs.writeFileSync(path.join(assets, 'ad1', 'details.html'), 'old1');
    fs.writeFileSync(path.join(assets, 'ad2', 'sub', 'details.html'), 'old2');
    fs.writeFileSync(path.join(assets, 'adbreak.html'), 'NEW_ADBREAK_PAYLOAD');

    const res = replaceAdDetailsHtml(assets, path.join(assets, 'adbreak.html'));
    assert.equal(res.replacedCount, 2);
    assert.equal(fs.readFileSync(path.join(assets, 'ad1', 'details.html'), 'utf8'), 'NEW_ADBREAK_PAYLOAD');
    assert.equal(fs.readFileSync(path.join(assets, 'ad2', 'sub', 'details.html'), 'utf8'), 'NEW_ADBREAK_PAYLOAD');
  } finally {
    fs.rmSync(assets, { recursive: true, force: true });
  }
});
