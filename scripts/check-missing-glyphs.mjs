// 缺字對照表的固定檢查。
//   node scripts/check-missing-glyphs.mjs [--scan <檔或目錄>...] [--site <站根目錄>]
// 沒有 --scan 只驗表與字型檔；--scan 讀 .json、.md、.tsv、.txt，逐檔查 IDS 字串與畫不出的漢字；
// --site 驗站內的字型副本與 @font-face（src/assets/fonts/ 的檔要與本倉 fonts/ 位元組相同，
// src/styles/missing-glyphs.css 要宣告表內每個碼位的 unicode-range）。
// 任何一項掃到零個對象也是失敗：沒有看到東西不算通過。
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fontkit from 'fontkit';
import { checkTable, checkTexts, hex } from './lib/missing-glyphs.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const scan = []; let site = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--scan') { while (args[i + 1] && !args[i + 1].startsWith('--')) scan.push(args[++i]); }
  else if (args[i] === '--site') site = args[++i];
}

const table = JSON.parse(readFileSync(path.join(root, 'fonts/missing-glyphs.json'), 'utf8'));
const cmapOf = (file) => new Set(fontkit.openSync(path.join(root, 'fonts', file)).characterSet);
const faceCmap = cmapOf(table.face);
const baseCmap = new Set();
for (const f of ['HuiwenMincho-core-subset.woff2', 'HuiwenMincho-ext-subset.woff2', 'ChironSungHK-fallback-subset.woff2']) {
  for (const cp of cmapOf(f)) baseCmap.add(cp);
}
const errors = checkTable(table, faceCmap, baseCmap);

const walk = (p) => {
  const st = statSync(p);
  if (st.isFile()) return /\.(json|md|tsv|txt)$/.test(p) ? [p] : [];
  return readdirSync(p).flatMap((n) => walk(path.join(p, n)));
};
if (scan.length) {
  const files = scan.flatMap(walk);
  if (files.length === 0) errors.push('--scan 沒有找到任何可掃的檔');
  const covered = new Set([...baseCmap, ...faceCmap]);
  const texts = files.map((f) => ({ label: path.relative(process.cwd(), f), text: readFileSync(f, 'utf8') }));
  errors.push(...checkTexts(texts, table, covered));
  console.log(`掃描 ${files.length} 個檔`);
}

if (site) {
  const copy = path.join(site, 'src/assets/fonts', table.face);
  const css = path.join(site, 'src/styles/missing-glyphs.css');
  if (!existsSync(copy)) errors.push(`站內沒有字型副本：${copy}`);
  else if (!readFileSync(copy).equals(readFileSync(path.join(root, 'fonts', table.face)))) errors.push(`站內字型副本與本倉 fonts/${table.face} 不同`);
  if (!existsSync(css)) errors.push(`站內沒有 @font-face：${css}`);
  else {
    const text = readFileSync(css, 'utf8');
    if (!text.includes(table.face)) errors.push(`${css} 沒有引用 ${table.face}`);
    for (const e of table.entries) if (!text.toUpperCase().includes(e.codepoint)) errors.push(`${css} 的 unicode-range 沒有 ${e.codepoint}`);
  }
}

if (errors.length) {
  console.error(`缺字對照表檢查失敗（${errors.length} 項）：`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`缺字對照表檢查通過：${table.entries.length} 列（${table.entries.map((e) => `${e.char} ${e.codepoint}`).join('、')}）`);
