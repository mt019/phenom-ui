import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as fontkit from 'fontkit';
import { checkTable, checkTexts } from '../scripts/lib/missing-glyphs.mjs';

const table = JSON.parse(readFileSync(new URL('../fonts/missing-glyphs.json', import.meta.url), 'utf8'));
const cmap = (f) => new Set(fontkit.openSync(new URL(`../fonts/${f}`, import.meta.url).pathname).characterSet);
const face = cmap(table.face);
const slices = readdirSync(new URL('../fonts/', import.meta.url)).filter((f) => /^HuiwenMincho-[cw]\d+\.woff2$/.test(f));
const base = new Set(['HuiwenMincho-core-subset.woff2', ...slices, 'ChironSungHK-fallback-subset.woff2'].flatMap((f) => [...cmap(f)]));
const covered = new Set([...base, ...face]);
const clone = () => JSON.parse(JSON.stringify(table));

test('現行的表與字型檔通過', () => {
  assert.deepEqual(checkTable(table, face, base), []);
  assert.ok(table.entries.length > 0);
});

test('反例：表裡登記的碼位，字型檔沒有', () => {
  const t = clone();
  t.entries.push({ ...t.entries[0], char: '𣱷', codepoint: 'U+23C77' });
  assert.ok(checkTable(t, face, base).some((e) => e.includes('cmap 沒有')));
});

test('反例：字型檔有字、表裡沒登記', () => {
  const t = clone();
  t.entries = [];
  t.entries.push({ ...table.entries[0], char: '𣱷', codepoint: 'U+23C77' });
  assert.ok(checkTable(t, face, base).some((e) => e.includes('表裡沒有登記')));
});

test('反例：私用區碼位、缺出處、內文家族已有的字', () => {
  const t = clone();
  t.entries[0].sources = [];
  assert.ok(checkTable(t, face, base).some((e) => e.includes('sources')));
  const pua = clone();
  pua.entries[0].char = ''; pua.entries[0].codepoint = 'U+E000';
  assert.ok(checkTable(pua, face, base).some((e) => e.includes('私用區')));
  assert.ok(checkTable(table, face, new Set([...base, 0x23C76])).some((e) => e.includes('不必造')));
});

test('資料裡出現 IDS 字串：表內的指向該字，表外的要求先查 Unicode', () => {
  const inTable = checkTexts([{ label: 'a', text: '外交部長⿰氵卜純' }], table, covered);
  assert.equal(inTable.length, 1);
  assert.match(inTable[0], /𣱶 U\+23C76/);
  const outside = checkTexts([{ label: 'b', text: '某⿰氵木字' }], table, covered);
  assert.equal(outside.length, 1);
  assert.match(outside[0], /不在缺字對照表/);
});

test('資料裡的漢字字型堆疊畫不出就報', () => {
  assert.deepEqual(checkTexts([{ label: 'a', text: '外交部長𣱶純' }], table, covered), []);
  const errs = checkTexts([{ label: 'a', text: '外交部長𣱶純' }], table, base);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /U\+23C76/);
});
