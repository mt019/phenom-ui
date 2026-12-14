// 字型位元組預算：參考頁各自要抓多少字型、補字面是否只抓小片、單片有沒有長胖。
//
// 判準來自 2026-12-14 cc 首頁的量測：字型占首屏 7.4 MB 的 85%，其中 3.3 MB 是補字面 Chiron，
// 起因是頁面上的「烱」「㈣」兩個字。原有的 validate-font-subsets（覆蓋）與 font-delivery
// （引用）都通過，因為兩者都不問「一頁要抓多少」。
//
// 檢查三件事：
//  一，每個參考頁（tests/fixtures/font-pages/*.txt，瀏覽器渲染後的相異字）的內文字型位元組、
//     補字面位元組不得超過 scripts/font-budget.json 登記的上限；
//  二，補字面（ChironSungHK-*）與冷門漢字片的單檔不得超過上限，整面單檔的舊形狀會在這裡被擋；
//  三，眉標（Erikas）的範例字串只能抓小片。
// 參考頁一頁都沒讀到、或預算表有登記而檔不在，都是失敗（這類檢查最常見的失效是掃到零個對象
// 而全綠）。`--selftest` 另外餵三份故意寫壞的輸入，確認它們被擋。
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FALLBACK_FILE, bytesByFile, budgetForText, parseFaces } from './lib/font-budget.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = path.join(root, 'tests/fixtures/font-pages');

/** @returns {string[]} 失敗訊息；空陣列代表通過。 */
export function checkBudget({ css, manifest, budget, pages }) {
  const failures = [];
  const faces = parseFaces(css);
  const bytes = bytesByFile(manifest);
  if (faces.length === 0) failures.push('CSS 裡沒有任何 @font-face，這道檢查什麼都沒看到');
  if (pages.size === 0) failures.push('沒有讀到任何參考頁，這道檢查什麼都沒看到');
  for (const name of Object.keys(budget.pages)) {
    if (!pages.has(name)) failures.push(`預算表登記了 ${name}，但沒有對應的參考頁檔`);
  }
  for (const [name, text] of pages) {
    const limit = budget.pages[name];
    if (!limit) { failures.push(`參考頁 ${name} 沒有登記預算`); continue; }
    const result = budgetForText({ faces, bytes, text, family: 'Huiwen Mincho' });
    const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
    if (result.bytes > limit.maxBytes) failures.push(`${name}：內文字型 ${kb(result.bytes)} 超過上限 ${kb(limit.maxBytes)}（${result.files.length} 個檔）`);
    if (result.fallbackBytes > limit.maxFallbackBytes) {
      const used = result.files.filter((file) => FALLBACK_FILE.test(file));
      failures.push(`${name}：補字面 ${kb(result.fallbackBytes)} 超過上限 ${kb(limit.maxFallbackBytes)}（${used.join('、')}）`);
    }
    if (result.files.length > limit.maxFiles) failures.push(`${name}：內文字型要抓 ${result.files.length} 個檔，上限 ${limit.maxFiles}`);
    const unservedHan = result.unserved.filter((cp) => cp >= 0x3400);
    if (unservedHan.length > 0) failures.push(`${name}：${unservedHan.length} 個字沒有任何一片涵蓋（會掉到系統字型）：${unservedHan.slice(0, 6).map((cp) => String.fromCodePoint(cp)).join('')}`);
  }
  for (const [file, size] of bytes) {
    if (FALLBACK_FILE.test(file) && size > budget.maxFallbackFile) failures.push(`${file} 單檔 ${(size / 1024).toFixed(0)} KB，補字面單檔上限 ${(budget.maxFallbackFile / 1024).toFixed(0)} KB`);
    if (/^HuiwenMincho-[cw]\d+/.test(file) && size > budget.maxHuiwenSlice) failures.push(`${file} 單檔 ${(size / 1024).toFixed(0)} KB，漢字切片單檔上限 ${(budget.maxHuiwenSlice / 1024).toFixed(0)} KB`);
    if (file === 'HuiwenMincho-core-subset.woff2' && size > budget.maxCore) failures.push(`${file} 預載面 ${(size / 1024).toFixed(0)} KB，上限 ${(budget.maxCore / 1024).toFixed(0)} KB`);
  }
  for (const eyebrow of budget.eyebrows ?? []) {
    const result = budgetForText({ faces, bytes, text: eyebrow.text, family: 'Erikas Farbband', weight: eyebrow.weight });
    if (result.bytes > eyebrow.maxBytes) failures.push(`眉標「${eyebrow.text}」（${eyebrow.weight}）要抓 ${(result.bytes / 1024).toFixed(0)} KB，上限 ${(eyebrow.maxBytes / 1024).toFixed(0)} KB`);
    if (result.unserved.length > 0) failures.push(`眉標「${eyebrow.text}」有 ${result.unserved.length} 個字沒有任何一片涵蓋`);
  }
  return failures;
}

export function loadPages(dir = FIXTURES) {
  const pages = new Map();
  for (const file of readdirSync(dir)) if (file.endsWith('.txt')) pages.set(file.replace(/\.txt$/, ''), readFileSync(path.join(dir, file), 'utf8'));
  return pages;
}

const read = (relative) => readFileSync(path.join(root, relative), 'utf8');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const css = read('src/fonts-external.css');
  const manifest = JSON.parse(read('fonts/external-manifest.json'));
  const budget = JSON.parse(read('scripts/font-budget.json'));
  const pages = loadPages();
  const failures = checkBudget({ css, manifest, budget, pages });
  if (failures.length > 0) {
    console.error('字型預算未過：');
    for (const failure of failures) console.error(`  ${failure}`);
    console.error('\n超過上限就回 scripts/build-font-slices.mjs 的 PLAN 調切法，或確認這個增長是有意的再改 scripts/font-budget.json。');
    process.exit(1);
  }
  console.log(`字型預算通過：${pages.size} 個參考頁、${manifest.files.length} 個字型檔、${budget.eyebrows?.length ?? 0} 組眉標。`);

  if (process.argv.includes('--selftest')) {
    // 負向一：2026-12-14 以前的舊形狀（補字面單一 3.3 MB、宣告範圍涵蓋 cc 首頁的兩個字）要被擋。
    const oldShape = `@font-face{font-family:'Huiwen Mincho';src:url('https://x/HuiwenMincho-core-subset.woff2') format('woff2');font-weight:400;unicode-range:U+20-7e,U+4e00-9fff}
@font-face{font-family:'Huiwen Mincho';src:url('https://x/ChironSungHK-fallback-subset.woff2') format('woff2');font-weight:400;unicode-range:U+3223,U+70f1}`;
    const oldManifest = { files: [{ source: 'HuiwenMincho-core-subset.woff2', bytes: 2354456 }, { source: 'ChironSungHK-fallback-subset.woff2', bytes: 3384260 }] };
    const home = pages.get('cc-home');
    const caught = checkBudget({ css: oldShape, manifest: oldManifest, budget, pages: new Map([['cc-home', home]]) });
    if (!caught.some((line) => line.includes('補字面'))) { console.error('selftest 失敗：舊形狀的補字面沒有被擋'); process.exit(1); }
    // 負向二：參考頁讀到零個要失敗，而不是通過。
    if (checkBudget({ css, manifest, budget, pages: new Map() }).length === 0) { console.error('selftest 失敗：零個參考頁沒有被擋'); process.exit(1); }
    // 負向三：預算表登記了不存在的參考頁要失敗。
    const ghost = { ...budget, pages: { ...budget.pages, ghost: { maxBytes: 1, maxFallbackBytes: 1, maxFiles: 1 } } };
    if (!checkBudget({ css, manifest, budget: ghost, pages }).some((line) => line.includes('ghost'))) { console.error('selftest 失敗：預算表登記而檔不在沒有被擋'); process.exit(1); }
    console.log('字型預算 selftest 通過：舊形狀、零個參考頁、登記而檔不在，三種都被擋下。');
  }
}
