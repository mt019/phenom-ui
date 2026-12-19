/*
 * 2026-12-20 補進 ui-vue 的字型判定與 ./oklch：font-chars、rebuild-font-subsets、
 * stage-cloudflare（另在 validator-libs.test.mjs）、font-manifest、oklch。
 * 各函式一個該過、一個該擋；ui-vue 的導出表與 stage-core 的打包清單另驗。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fontkit from 'fontkit';
import { extractChars, comprehensiveChars, latinChars, requiredLatinAccentChars } from '../scripts/lib/font-chars.mjs';
import { rebuildFontSubsets, fallbackUnicodeRange } from '../scripts/lib/rebuild-font-subsets.mjs';
import { ensureManifestFonts } from '../scripts/lib/font-manifest.mjs';
import { hexToOklch, oklchToHex, oklabDistance, inGamut, outOfBand, BANDS } from '../src/styles/oklch.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const font = (name) => join(root, 'fonts', name);
const sandboxDir = () => mkdtempSync(join(tmpdir(), 'font-validators-'));
const hasPyftsubset = (() => {
  try { execFileSync('pyftsubset', ['--help'], { stdio: 'ignore' }); return true; } catch { return false; }
})();

test('extractChars：標點與漢字收進來，本機私有檔、空白、控制字元排除', () => {
  const dir = sandboxDir();
  try {
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'index.html'), '<p>測試（全形）Ab 1</p>');
    writeFileSync(join(dir, 'src/a.jsx'), '「引號」→ ×');
    writeFileSync(join(dir, 'src/secret.local.json'), '私密');
    const { chars, cjkChars } = extractChars({ roots: [join(dir, 'index.html'), join(dir, 'src')] });
    for (const c of ['測', '（', '）', 'A', 'b', '1', '「', '→', '×']) assert.ok(chars.includes(c), c);
    for (const c of ['私', '密', ' ', '\n', '<']) assert.ok(!chars.includes(c) || c === '<', `不該收 ${JSON.stringify(c)}`);
    assert.ok(cjkChars.includes('測') && cjkChars.includes('（') && !cjkChars.includes('A'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('extractChars：走訪清單是空的時回傳 0 字，呼叫端要自己擋', () => {
  const { chars } = extractChars({ roots: ['/nonexistent-root-for-test'] });
  assert.equal(chars.length, 0);
});

test('requiredLatinAccentChars 與 latinChars：ō 在內，漢字不在內', () => {
  const required = requiredLatinAccentChars();
  assert.equal(required.length, 95 + 64 + 128);
  assert.ok(required.includes('ō') && !required.includes('中'));
  const latin = latinChars(font('ErikasFarbband-subset.woff2'));
  assert.ok(latin.includes('ō') && latin.includes('A') && !latin.includes('中'));
});

test('comprehensiveChars：取來源字型在區段裡畫得出來的碼位', () => {
  const chars = comprehensiveChars(font('HuiwenMincho-core-subset.woff2'));
  assert.ok(chars.includes('中') && chars.includes('，'));
  assert.equal(comprehensiveChars(font('HuiwenMincho-core-subset.woff2'), 0, [[0x1f600, 0x1f60f]]).length, 0);
});

test('fallbackUnicodeRange：畫得出來的列進 range，畫不出來的列進 uncovered', () => {
  const { range, uncovered } = fallbackUnicodeRange({
    fallbackSource: font('ErikasFarbband-subset.woff2'),
    fallbackChars: ['A', '中'],
  });
  assert.equal(range, 'U+0041');
  assert.deepEqual(uncovered, ['中']);
});

test('rebuildFontSubsets：targets 為空時拋錯', () => {
  assert.throws(() => rebuildFontSubsets({ targets: {} }), /targets 是空的/);
  assert.throws(() => rebuildFontSubsets({}), /targets 是空的/);
});

test('rebuildFontSubsets：產物目錄不存在時拋錯', { skip: !hasPyftsubset }, () => {
  const dir = sandboxDir();
  try {
    assert.throws(
      () => rebuildFontSubsets({ targets: { [join(dir, 'no/such/dir/x.woff2')]: { source: font('ErikasFarbband-subset.woff2'), text: ['A'] } } }),
      /產物目錄不存在/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('rebuildFontSubsets：來源字型缺檔時以退出碼 1 結束，不動既有產物', { skip: !hasPyftsubset }, () => {
  const dir = sandboxDir();
  try {
    const target = join(dir, 'out.woff2');
    writeFileSync(target, 'keep');
    const script = `import { rebuildFontSubsets } from ${JSON.stringify(new URL('../scripts/lib/rebuild-font-subsets.mjs', import.meta.url).href)};
      rebuildFontSubsets({ targets: { ${JSON.stringify(target)}: { source: '/nonexistent/font.ttf', text: ['A'] } } });`;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /source font missing/);
    assert.equal(readFileSync(target, 'utf8'), 'keep');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('rebuildFontSubsets：實際子集出的檔只含指定字元', { skip: !hasPyftsubset }, () => {
  const dir = sandboxDir();
  try {
    const target = join(dir, 'out.woff2');
    const built = rebuildFontSubsets({ targets: { [target]: { source: font('ErikasFarbband-subset.woff2'), text: ['A', 'ō'] } } });
    assert.deepEqual(built, [target]);
    const face = fontkit.openSync(target);
    assert.ok(face.hasGlyphForCodePoint(0x41) && face.hasGlyphForCodePoint(0x14d));
    assert.ok(!face.hasGlyphForCodePoint(0x42));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function manifestSandbox(payload, overrides = {}) {
  const dir = sandboxDir();
  const bytes = Buffer.from(payload);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const entry = {
    source: 'Test-subset.woff2',
    bytes: bytes.length,
    sha256,
    url: `https://assets.example.test/v1/${sha256}/fonts/Test-subset.woff2`,
    ...overrides,
  };
  const manifestPath = join(dir, 'manifest.json');
  writeFileSync(manifestPath, JSON.stringify({ origin: 'https://assets.example.test', files: [entry] }));
  return { dir, manifestPath, bytes };
}
const okFetch = (bytes, calls) => async () => {
  calls.push(1);
  return new Response(bytes, { status: 200 });
};

test('ensureManifestFonts：取回後核雜湊，快取命中時不再連線', async () => {
  const { dir, manifestPath, bytes } = manifestSandbox('font-bytes');
  try {
    const calls = [];
    const cacheDir = join(dir, 'cache');
    const [path] = await ensureManifestFonts({ names: ['Test-subset.woff2'], cacheDir, manifestPath, fetchImpl: okFetch(bytes, calls) });
    assert.equal(readFileSync(path, 'utf8'), 'font-bytes');
    const [again] = await ensureManifestFonts({ names: ['Test-subset.woff2'], cacheDir, manifestPath, fetchImpl: okFetch(bytes, calls) });
    assert.equal(again, path);
    assert.equal(calls.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ensureManifestFonts：雜湊、位元組數、狀態碼、檔名、names、網址不一致都拋錯，且不留檔', async () => {
  const { dir, manifestPath } = manifestSandbox('font-bytes');
  const cacheDir = join(dir, 'cache');
  const run = (names, fetchImpl, path = manifestPath) => ensureManifestFonts({ names, cacheDir, manifestPath: path, fetchImpl });
  try {
    await assert.rejects(run(['Test-subset.woff2'], okFetch(Buffer.from('font-bytez'), [])), /sha256/);
    await assert.rejects(run(['Test-subset.woff2'], okFetch(Buffer.from('short'), [])), /位元組數/);
    await assert.rejects(run(['Test-subset.woff2'], async () => new Response('x', { status: 404 })), /回 404/);
    await assert.rejects(run(['Missing.woff2'], okFetch(Buffer.alloc(0), [])), /manifest 沒有/);
    await assert.rejects(run([], okFetch(Buffer.alloc(0), [])), /names 是空的/);
    assert.deepEqual(readdirSync(cacheDir), []);
    const bad = manifestSandbox('font-bytes', { url: 'https://assets.example.test/v1/0000/fonts/Test-subset.woff2' });
    try {
      await assert.rejects(run(['Test-subset.woff2'], okFetch(bad.bytes, []), bad.manifestPath), /不含自己的 sha256/);
    } finally {
      rmSync(bad.dir, { recursive: true, force: true });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ensureManifestFonts：套件出貨的 manifest 列出子集檔，雜湊與網址格式正確', async () => {
  const manifest = JSON.parse(readFileSync(join(root, 'packages/vue/core/fonts/external-manifest.json'), 'utf8'));
  for (const name of ['HuiwenMincho-core-subset.woff2', 'HuiwenMincho-ext-subset.woff2', 'ChironSungHK-fallback-subset.woff2', 'ErikasFarbband-subset.woff2', 'ErikasFarbband-Bold-subset.woff2']) {
    const entry = manifest.files.find((f) => f.source === name);
    assert.ok(entry, name);
    assert.match(entry.sha256, /^[0-9a-f]{64}$/, name);
    assert.ok(entry.bytes > 0, name);
    assert.ok(entry.url.startsWith('https://assets.phenomcanvas.com/'), name);
    assert.ok(entry.url.includes(entry.sha256), name);
  }
});

test('oklch：黑白端點、往返、距離與帶寬判定', () => {
  assert.ok(hexToOklch('#000000').L < 1e-6);
  assert.ok(Math.abs(hexToOklch('#ffffff').L - 1) < 1e-3);
  const { L, C, H } = hexToOklch('#336699');
  assert.equal(oklchToHex(L, C, H).toLowerCase(), '#336699');
  assert.equal(oklabDistance('#336699', '#336699'), 0);
  assert.ok(Math.abs(oklabDistance('#000000', '#ffffff') - 1) < 1e-3);
  assert.equal(inGamut(0.5, 0.05, 250), true);
  assert.equal(inGamut(0.5, 0.5, 200), false);
  assert.equal(outOfBand(0.5, BANDS.txL), false);
  assert.equal(outOfBand(0.7, BANDS.txL), true);
});

test('ui-vue：導出表含 ./oklch 與 ./validators/*，fontkit 為選用 peer，打包清單含四支字型判定', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'packages/vue/package.json'), 'utf8'));
  assert.equal(pkg.exports['./oklch'], './core/styles/oklch.js');
  assert.equal(pkg.exports['./validators/*'], './core/scripts/*');
  assert.equal(pkg.exports['./palettes'], './core/styles/palettes.js');
  assert.equal(pkg.peerDependenciesMeta.fontkit.optional, true);
  const stage = readFileSync(join(root, 'packages/vue/scripts/stage-core.mjs'), 'utf8');
  for (const lib of ['font-chars', 'rebuild-font-subsets', 'stage-cloudflare', 'font-manifest']) {
    assert.ok(stage.includes(`'scripts/lib/${lib}.mjs'`), lib);
    assert.ok(existsSync(join(root, `scripts/lib/${lib}.mjs`)), lib);
  }
  assert.ok(stage.includes("'src/styles/oklch.js'"));
});
