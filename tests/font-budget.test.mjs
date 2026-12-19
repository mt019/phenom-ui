import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { budgetForText, checkDistBudget, parseFaces, bytesByFile } from '../scripts/lib/font-budget.mjs';
import { checkBudget, loadPages } from '../scripts/validate-font-budget.mjs';
import { readFileSync } from 'node:fs';

/*
 * 這道檢查要抓的是 2026-12-14 的 cc 首頁：補字面是單一 3.3 MB 的檔、宣告範圍涵蓋頁面上的「烱」「㈣」，
 * 兩字就把整面拉下來，而覆蓋與引用兩類檢查都通過。正向（切片後只抓小片）與負向（舊形狀、零頁、
 * 範圍寫錯）都要驗；只驗正向的話，判定寫壞會讓每個站都過。
 */
const CSS = `
@font-face{font-family:'Huiwen Mincho';src:url('https://x/v1/aa/fonts/A-core.woff2') format('woff2');font-weight:400;unicode-range:U+20-7e,U+4e00-4e0f}
@font-face{font-family:'Huiwen Mincho';src:url('https://x/v1/bb/fonts/A-w01.woff2') format('woff2');font-weight:400;unicode-range:U+4e10-4e1f}
@font-face{font-family:'Huiwen Mincho';src:url('https://x/v1/cc/fonts/ChironSungHK-w01.woff2') format('woff2');font-weight:400;unicode-range:U+3223,U+70f1}
@font-face{font-family:'Huiwen Mincho';src:url('https://x/v1/dd/fonts/ChironSungHK-c01.woff2') format('woff2');font-weight:400;unicode-range:U+9000-9fff}
@font-face{font-family:'Erikas Farbband';src:url('https://x/v1/ee/fonts/E-lower.woff2') format('woff2');font-weight:700;unicode-range:U+20,U+61-7a}
@font-face{font-family:'Erikas Farbband';src:url('https://x/v1/ff/fonts/E-upper.woff2') format('woff2');font-weight:700;unicode-range:U+41-5a}
`;
const MANIFEST = { files: [
  { source: 'A-core.woff2', bytes: 1000 },
  { source: 'A-w01.woff2', bytes: 100 },
  { source: 'ChironSungHK-w01.woff2', bytes: 10 },
  { source: 'ChironSungHK-c01.woff2', bytes: 5000 },
  { source: 'E-lower.woff2', bytes: 60 },
  { source: 'E-upper.woff2', bytes: 50 },
] };
const faces = parseFaces(CSS);
const bytes = bytesByFile(MANIFEST);

test('只抓頁面字所在的片，補字面只抓含那兩個字的小片', () => {
  const result = budgetForText({ faces, bytes, text: 'ab 一丐烱㈣', family: 'Huiwen Mincho' });
  assert.deepEqual(result.files, ['A-core.woff2', 'A-w01.woff2', 'ChironSungHK-w01.woff2']);
  assert.equal(result.bytes, 1110);
  assert.equal(result.fallbackBytes, 10);
});

test('沒有任何一片涵蓋的字列在 unserved，不算進位元組', () => {
  const result = budgetForText({ faces, bytes, text: '一㬀', family: 'Huiwen Mincho' });
  assert.deepEqual(result.unserved, [0x3b00]);
  assert.equal(result.bytes, 1000);
});

test('字重不同的面不混算：Erikas 700 的大寫只抓 upper', () => {
  const result = budgetForText({ faces, bytes, text: 'COURT', family: 'Erikas Farbband', weight: 700 });
  assert.deepEqual(result.files, ['E-upper.woff2']);
});

test('同一個碼位被兩面涵蓋時，後宣告的優先（與瀏覽器一致）', () => {
  const css = `${CSS}@font-face{font-family:'Huiwen Mincho';src:url('https://x/v1/gg/fonts/A-late.woff2') format('woff2');font-weight:400;unicode-range:U+4e00}`;
  const result = budgetForText({ faces: parseFaces(css), bytes: new Map([...bytes, ['A-late.woff2', 7]]), text: '一', family: 'Huiwen Mincho' });
  assert.deepEqual(result.files, ['A-late.woff2']);
});

const makeDist = (pages) => {
  const dist = mkdtempSync(join(tmpdir(), 'font-budget-'));
  mkdirSync(join(dist, 'p'));
  for (const [name, html] of Object.entries(pages)) writeFileSync(join(dist, 'p', `${name}.html`), html);
  return dist;
};

test('checkDistBudget：補字面超過上限的頁被列出', () => {
  const dist = makeDist({ ok: '<p>一</p>', bad: '<p>一退</p>' });
  const result = checkDistBudget({ dist, css: CSS, manifest: MANIFEST, maxBytes: 100000, maxFallbackBytes: 100 });
  assert.equal(result.pages, 2);
  assert.equal(result.failures.length, 1);
  assert.match(result.failures[0], /補字面/);
});

test('checkDistBudget：目錄底下沒有 HTML 要失敗，不是通過', () => {
  const dist = mkdtempSync(join(tmpdir(), 'font-budget-empty-'));
  const result = checkDistBudget({ dist, css: CSS, manifest: MANIFEST, maxBytes: 1e9, maxFallbackBytes: 1e9 });
  assert.ok(result.failures.some((line) => line.includes('什麼都沒看到')));
});

test('checkDistBudget：CSS 沒有該家族的 @font-face 要失敗', () => {
  const dist = makeDist({ a: '<p>x</p>' });
  const result = checkDistBudget({ dist, css: '', manifest: MANIFEST, maxBytes: 1e9, maxFallbackBytes: 1e9 });
  assert.ok(result.failures.some((line) => line.includes('什麼都沒看到')));
});

test('出貨的切片與參考頁預算相符', () => {
  const read = (relative) => readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
  const pages = loadPages();
  assert.ok(pages.size >= 3, `參考頁只有 ${pages.size} 個`);
  const failures = checkBudget({
    css: read('src/fonts-external.css'),
    manifest: JSON.parse(read('fonts/external-manifest.json')),
    budget: JSON.parse(read('scripts/font-budget.json')),
    pages,
  });
  assert.deepEqual(failures, []);
});

test('出貨的切片：cc 首頁的補字面不到整面的百分之一', () => {
  const read = (relative) => readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
  const result = budgetForText({
    faces: parseFaces(read('src/fonts-external.css')),
    bytes: bytesByFile(JSON.parse(read('fonts/external-manifest.json'))),
    text: loadPages().get('cc-home'),
    family: 'Huiwen Mincho',
  });
  assert.ok(result.fallbackBytes > 0, '首頁有「烱」「㈣」，補字面不該是 0，否則量法壞了');
  assert.ok(result.fallbackBytes < 33843, `補字面 ${result.fallbackBytes} bytes`);
});
