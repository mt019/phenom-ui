// 把站群的 CJK 與拉丁字型裁成按需下載的切片，並改寫 src/fonts-local.css 裡產生的那一段。
//
// 為什麼切：2026-08-17 的兩面版（常用面 2.3 MB、其餘面 5.8 MB）仍有兩個問題。
//  一，常用面每頁都下載，而一頁只用 700–900 個相異字；
//  二，補字用的 Chiron 昭源宋體是單一 3.3 MB 的面，宣告範圍涵蓋 17,140 個碼位，頁面上只要
//     出現其中一個（2026-12-14 量到 cc 首頁是「烱」與「㈣」兩字）就整面下載；Erikas 眉標
//     用的 713 KB 也只畫了 "Constitutional Court Archive" 這幾個字母。
// 現在每個家族都切成多片，各帶自己的 unicode-range，瀏覽器只抓頁面實際用到的字所在的片：
//   Huiwen core  先預載，收拉丁、標點、全形、與排名最前的 CORE_HAN 個漢字
//   Huiwen sym／kana／latinx  非漢字的少用區塊，各一片
//   Huiwen w01…  次常用漢字，依排名每片 WARM_SIZE 個，排到 WARM_UNTIL 名
//   Huiwen c01…  其餘漢字，依碼位順序每片 COLD_SIZE 個（碼位相鄰，unicode-range 合併後很短）
//   Chiron w01…／c01…  Huiwen 畫不出的碼位，同樣先依用量排名切小片，餘者依碼位切大片
//   Erikas lower／upper／punct／rest  眉標用的拉丁字，按字母大小寫與符號分片
// 所有切片的聯集等於切之前的全覆蓋子集，新文章照樣不必重建字型；只是罕用字所在的那片晚一點到。
//
// 排名（scripts/font-han-rank.txt、font-chiron-rank.txt）是各站建置產物裡「含該字的頁數
// ÷ 該站頁數」加總（每站權重相同），`--rescan` 重算；不重算時讀版控裡那兩份。
//
// 需要 pyftsubset 所用的 Python（fontTools、brotli）、fontkit 與字型母庫（版控之外）：
//   FONT_LIBRARY_ROOT=~/Documents/Font_Library node scripts/build-font-slices.mjs
// 加 --rescan 重算排名，要各站的 dist 在旁邊；--rendered <json> 另附瀏覽器實際渲染的文字
// （{網址: 該頁相異字串}），用於內容在執行期才載入的站（court 的案件頁正文）；
// --rendered-weight 是這一份相對於其他每站的權重（預設 1）。
// 加 --ranges-only 只重寫 CSS，不重裁 woff2。
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fontkit from 'fontkit';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FONT_LIBRARY_ROOT = process.env.FONT_LIBRARY_ROOT || join(homedir(), 'Documents/Font_Library');
const HUIWEN_SRC = join(FONT_LIBRARY_ROOT, 'fonts/HuiwenMincho-Improved.ttf');
// Chiron 與 Erikas 以 2026-12-14 以前出貨的整面子集當來源：它們的碼位集合就是產線決定的覆蓋，
// 輪廓不變。這些舊檔留在 fonts/ 當來源，不再被 CSS 引用。
const CHIRON_SRC = join(root, 'fonts/ChironSungHK-fallback-subset.woff2');
const ERIKAS_SRC = {
  400: join(root, 'fonts/ErikasFarbband-subset.woff2'),
  700: join(root, 'fonts/ErikasFarbband-Bold-subset.woff2'),
};
const ERIKAS_SOURCES = new Set(Object.values(ERIKAS_SRC));
const HAN_RANK = join(root, 'scripts/font-han-rank.txt');
const CHIRON_RANK = join(root, 'scripts/font-chiron-rank.txt');
const CSS_FILE = join(root, 'src/fonts-local.css');
const BEGIN = '/* BEGIN generated font slices — scripts/build-font-slices.mjs，不要手改 */';
const END = '/* END generated font slices */';

// 切法的參數。改了就重跑本檔，並跑 scripts/validate-font-budget.mjs 看每頁預算。
const PLAN = {
  CORE_HAN: 1500,
  WARM_SIZE: 100,
  WARM_UNTIL: 3200,
  COLD_SIZE: 300,
  CHIRON_WARM_SIZE: 48,
  CHIRON_WARM_UNTIL: 1000,
  CHIRON_COLD_SIZE: 1000,
};

// 與各站字型產線同一份覆蓋目標（my-canvas-lab/scripts/font-chars.mjs 的 COVERAGE_RANGES）。
const COVERAGE_RANGES = [
  [0x0020, 0x00ff], [0x0100, 0x024f], [0x0250, 0x02af], [0x02b0, 0x02ff],
  [0x0370, 0x03ff], [0x0400, 0x04ff], [0x0500, 0x052f],
  [0x2000, 0x209f], [0x20a0, 0x20cf], [0x2100, 0x214f], [0x2150, 0x218f], [0x2190, 0x21ff],
  [0x2200, 0x22ff], [0x2300, 0x23ff], [0x2460, 0x24ff],
  [0x2500, 0x257f], [0x2580, 0x259f], [0x25a0, 0x25ff], [0x2600, 0x26ff], [0x2700, 0x27bf],
  [0x2e00, 0x2e7f], [0x3000, 0x303f], [0x3040, 0x30ff], [0x3100, 0x312f], [0x31a0, 0x31bf],
  [0x3190, 0x319f], [0x3200, 0x32ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff],
  [0xf900, 0xfaff], [0xfe10, 0xfe4f], [0xfe50, 0xfe6f], [0xff00, 0xffef],
];
const isHan = (cp) => (cp >= 0x3400 && cp <= 0x4dbf) || (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0xf900 && cp <= 0xfaff);
const inRanges = (ranges) => (cp) => ranges.some(([lo, hi]) => cp >= lo && cp <= hi);
// 非漢字的分組。core 帶每頁都會用到的；其餘三片各自只在頁面出現該區的字時才下載。
// 箭頭與製表線（U+2190–21FF、U+2500–257F）、中點與長音符（U+30FB–30FC）在 cc 首頁與案件頁的版面裡出現，
// 不放進 core 的話，頁面為一個「─」或「・」各多抓 91 KB、41 KB。
const CORE_NONHAN = inRanges([[0x20, 0x7e], [0xa0, 0xff], [0x2010, 0x2027], [0x2030, 0x203e], [0x2190, 0x21ff], [0x2500, 0x257f], [0x3000, 0x303f], [0x30fb, 0x30fc], [0xff00, 0xffef]]);
const KANA = inRanges([[0x3040, 0x31ff]]);
const LATINX = inRanges([[0x100, 0x2ff], [0x370, 0x52f]]);

const toHex = (cp) => cp.toString(16).toUpperCase();
const mergeRanges = (codepoints) => {
  const sorted = [...new Set(codepoints)].sort((a, b) => a - b);
  const out = [];
  let start = sorted[0];
  let prev = sorted[0];
  const push = () => out.push(start === prev ? `U+${toHex(start)}` : `U+${toHex(start)}-${toHex(prev)}`);
  for (const cp of sorted.slice(1)) {
    if (cp === prev + 1) { prev = cp; continue; }
    push(); start = cp; prev = cp;
  }
  push();
  return out.join(',');
};
const pad = (n, width = 2) => String(n).padStart(width, '0');
const chunk = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};
const readList = (file) => [...readFileSync(file, 'utf8').trim()].map((char) => char.codePointAt(0));

/** 站別正規化的文件頻率：每站含該字的頁數 ÷ 該站頁數，各站加總。 */
function scanCorpus(renderedFile, renderedWeight) {
  const sites = ['phenom-court', 'phenom-renwen', 'phenom-notes', 'phenom-tax', 'phenom-wealth', 'phenom-zhujiahua',
    'my-canvas-lab', 'phenom-mandarin', 'phenom-iias', 'phenom-studies', 'phenom-home', 'phenom-guzhun', 'phenom-chenyinke']
    .map((name) => ({ name, dist: join(root, '..', name, 'dist') })).filter((site) => existsSync(site.dist));
  if (sites.length < 3) {
    console.error(`只找到 ${sites.length} 個站的 dist，樣本太少，不重算排名`);
    process.exit(1);
  }
  const score = new Map();
  const add = (set, weight) => { for (const cp of set) score.set(cp, (score.get(cp) ?? 0) + weight); };
  for (const site of sites) {
    const pages = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) { walk(full); continue; }
        if (entry.name.endsWith('.html') && statSync(full).size < 8e6) pages.push(full);
      }
    };
    walk(site.dist);
    const counts = new Map();
    for (const page of pages) {
      const text = readFileSync(page, 'utf8').replace(/<(script|style)\b[\s\S]*?<\/\1>|<[^>]+>/g, ' ');
      for (const cp of new Set([...text].map((char) => char.codePointAt(0)))) counts.set(cp, (counts.get(cp) ?? 0) + 1);
    }
    for (const [cp, count] of counts) score.set(cp, (score.get(cp) ?? 0) + count / pages.length);
    console.log(`${site.name}: ${pages.length} 頁，${counts.size} 個相異碼位`);
  }
  if (renderedFile) {
    // 瀏覽器實際渲染的文字，與 court 的 HTML 殼分開算成另一個「站」。court 有 7,000 餘頁，占站群預渲染頁數
    // 的四分之三，它的案件頁與列表頁正文都在執行期才載入，所以 2026-12-14 以權重 3 計入。
    const rendered = Object.values(JSON.parse(readFileSync(renderedFile, 'utf8'))).filter((text) => !text.startsWith('ERR'));
    const counts = new Map();
    for (const text of rendered) for (const cp of new Set([...text].map((char) => char.codePointAt(0)))) counts.set(cp, (counts.get(cp) ?? 0) + 1);
    for (const [cp, count] of counts) score.set(cp, (score.get(cp) ?? 0) + renderedWeight * count / rendered.length);
    console.log(`渲染樣本: ${rendered.length} 頁，${counts.size} 個相異碼位`);
  }
  return score;
}

const argValue = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const rescan = process.argv.includes('--rescan');
const rangesOnly = process.argv.includes('--ranges-only');

if (!existsSync(HUIWEN_SRC)) {
  console.error(`來源字型不在：${HUIWEN_SRC}\n設 FONT_LIBRARY_ROOT 指向字型母庫再跑一次。`);
  process.exit(1);
}

const huiwen = fontkit.openSync(HUIWEN_SRC);
const chiron = fontkit.openSync(CHIRON_SRC);
const drawn = (font, cp) => font.hasGlyphForCodePoint(cp);
const coverage = [];
for (const [lo, hi] of COVERAGE_RANGES) for (let cp = lo; cp <= hi; cp += 1) if (drawn(huiwen, cp)) coverage.push(cp);
// 補字面只管汇文畫不出的碼位。出貨的整面 Chiron 子集 cmap 多帶了 U+223D、U+2245 這類汇文畫得出的碼位
// （舊 CSS 的範圍沒有宣告它們，實際由汇文供應），所以集合取「Chiron 有字且汇文沒字」。
const chironSet = [...chiron.characterSet].filter((cp) => drawn(chiron, cp) && !drawn(huiwen, cp) && cp >= 0x20).sort((a, b) => a - b);
// Chiron 的範圍宣告在 Huiwen 各片之後，兩者都有的碼位（2026-12-14 查到 U+223D、U+2245）向來由 Chiron 供應。
// 切片之後 Huiwen 各片不再帶這些碼位，兩邊的 unicode-range 才不重疊。
const chironMembers = new Set(chironSet);
const huiwenCoverage = coverage.filter((cp) => !chironMembers.has(cp));

if (rescan) {
  const score = scanCorpus(argValue('--rendered'), Number(argValue('--rendered-weight') ?? 1));
  const rank = (cps) => [...cps].sort((a, b) => (score.get(b) ?? 0) - (score.get(a) ?? 0) || a - b);
  const han = rank(coverage.filter(isHan));
  const chironRanked = rank(chironSet).filter((cp) => (score.get(cp) ?? 0) > 0);
  writeFileSync(HAN_RANK, `${han.map((cp) => String.fromCodePoint(cp)).join('')}\n`);
  writeFileSync(CHIRON_RANK, `${chironRanked.map((cp) => String.fromCodePoint(cp)).join('')}\n`);
  console.log(`排名已寫入：漢字 ${han.length}、Chiron 有出現過的 ${chironRanked.length}（母集 ${chironSet.length}）`);
}

// ---- 組出切片 ----
const slices = []; // { family, weight, file, source, codepoints, role }
const hanCoverage = new Set(huiwenCoverage.filter(isHan));
const hanRanked = readList(HAN_RANK).filter((cp) => hanCoverage.has(cp));
const seenHan = new Set(hanRanked);
// 排名檔漏掉的漢字（來源字型更新後長出的）接在排名最後，依碼位。
const hanOrder = [...hanRanked, ...huiwenCoverage.filter((cp) => isHan(cp) && !seenHan.has(cp))];
const nonHan = huiwenCoverage.filter((cp) => !isHan(cp));
const core = [...nonHan.filter(CORE_NONHAN), ...hanOrder.slice(0, PLAN.CORE_HAN)];
slices.push({ family: 'Huiwen Mincho', file: 'HuiwenMincho-core-subset.woff2', codepoints: core, role: 'core' });
for (const [name, test] of [['sym', (cp) => !CORE_NONHAN(cp) && !KANA(cp) && !LATINX(cp)], ['kana', KANA], ['latinx', LATINX]]) {
  const cps = nonHan.filter((cp) => !CORE_NONHAN(cp) && test(cp));
  if (cps.length) slices.push({ family: 'Huiwen Mincho', file: `HuiwenMincho-${name}.woff2`, codepoints: cps, role: name });
}
const warmRange = hanOrder.slice(PLAN.CORE_HAN, PLAN.WARM_UNTIL);
chunk(warmRange, PLAN.WARM_SIZE).forEach((cps, i) => slices.push({ family: 'Huiwen Mincho', file: `HuiwenMincho-w${pad(i + 1)}.woff2`, codepoints: cps, role: 'warm' }));
const coldRange = hanOrder.slice(PLAN.WARM_UNTIL).sort((a, b) => a - b);
chunk(coldRange, PLAN.COLD_SIZE).forEach((cps, i) => slices.push({ family: 'Huiwen Mincho', file: `HuiwenMincho-c${pad(i + 1)}.woff2`, codepoints: cps, role: 'cold' }));

const chironAll = new Set(chironSet);
const chironRanked = readList(CHIRON_RANK).filter((cp) => chironAll.has(cp));
const chironSeen = new Set(chironRanked);
const chironWarm = chironRanked.slice(0, PLAN.CHIRON_WARM_UNTIL);
const chironWarmSet = new Set(chironWarm);
const chironCold = chironSet.filter((cp) => !chironWarmSet.has(cp));
chunk(chironWarm, PLAN.CHIRON_WARM_SIZE).forEach((cps, i) => slices.push({ family: 'Huiwen Mincho', file: `ChironSungHK-w${pad(i + 1)}.woff2`, codepoints: cps, role: 'fallback-warm', source: CHIRON_SRC }));
chunk(chironCold, PLAN.CHIRON_COLD_SIZE).forEach((cps, i) => slices.push({ family: 'Huiwen Mincho', file: `ChironSungHK-c${pad(i + 1)}.woff2`, codepoints: cps, role: 'fallback-cold', source: CHIRON_SRC }));

// Erikas：空格與小寫、大寫、數字與符號、其餘。空格與 nbsp 放小寫那片，眉標只有大寫時另抓它。
const erikasGroups = [
  ['lower', (cp) => cp === 0x20 || cp === 0xa0 || (cp >= 0x61 && cp <= 0x7a)],
  ['upper', (cp) => cp >= 0x41 && cp <= 0x5a],
  ['punct', (cp) => (cp >= 0x21 && cp <= 0x7e && !(cp >= 0x41 && cp <= 0x5a) && !(cp >= 0x61 && cp <= 0x7a)) || cp === 0xb7 || (cp >= 0x2010 && cp <= 0x2027)],
];
for (const [weight, source] of Object.entries(ERIKAS_SRC)) {
  const font = fontkit.openSync(source);
  const all = [...font.characterSet].filter((cp) => drawn(font, cp) && cp >= 0x20);
  const taken = new Set();
  const bold = weight === '700' ? '-Bold' : '';
  for (const [name, test] of erikasGroups) {
    const cps = all.filter(test);
    cps.forEach((cp) => taken.add(cp));
    slices.push({ family: 'Erikas Farbband', weight: Number(weight), file: `ErikasFarbband${bold}-${name}.woff2`, codepoints: cps, role: `erikas-${name}`, source });
  }
  slices.push({ family: 'Erikas Farbband', weight: Number(weight), file: `ErikasFarbband${bold}-rest.woff2`, codepoints: all.filter((cp) => !taken.has(cp)), role: 'erikas-rest', source });
}

// 同一家族同一字重內，各片宣告的碼位不得重疊：重疊時後宣告的片搶走該字，前一片白放著。
{
  const owner = new Map();
  const clashes = [];
  for (const slice of slices) {
    for (const cp of slice.codepoints) {
      const key = `${slice.family}|${slice.weight ?? 400}|${cp}`;
      if (owner.has(key)) clashes.push(`U+${toHex(cp)} 同時在 ${owner.get(key)} 與 ${slice.file}`);
      else owner.set(key, slice.file);
    }
  }
  if (clashes.length > 0) {
    console.error(`切片之間有 ${clashes.length} 個碼位重疊：\n${clashes.slice(0, 12).join('\n')}`);
    process.exit(1);
  }
}

// ---- 裁字型 ----
// --only <檔名前綴> 只重裁檔名以該前綴開頭的片（裁剪結果是決定性的，其餘片不必重做）。
const only = argValue('--only');
if (!rangesOnly) {
  const python = readFileSync(execFileSync('which', ['pyftsubset'], { encoding: 'utf8' }).trim(), 'utf8').split('\n')[0].replace(/^#!/, '').trim();
  const bySource = new Map();
  for (const slice of slices) {
    const source = slice.source ?? HUIWEN_SRC;
    if (!bySource.has(source)) bySource.set(source, []);
    if (only && !slice.file.startsWith(only)) continue;
    bySource.get(source).push({ out: join(root, 'fonts', slice.file), unicodes: slice.codepoints });
  }
  const scratch = join(tmpdir(), 'font-slices-spec');
  mkdirSync(scratch, { recursive: true });
  let index = 0;
  for (const [source, items] of bySource) {
    if (items.length === 0) continue;
    const spec = join(scratch, `spec-${index += 1}.json`);
    // Erikas 的 salt、ss01（三種替代字形加上選用規則，占整面 2/3 的字形）沒有任何一站啟用：
    // 2026-12-14 grep 了 phenom-ui、ui-vue、court、renwen、notes、wealth、mandarin 的樣式與腳本，
    // font-feature-settings 與 font-variant-alternates 一處都沒有。預設不啟用的替代字形不裁進切片。
    const dropFeatures = [...ERIKAS_SOURCES].includes(source) ? ['salt', 'ss01'] : [];
    writeFileSync(spec, JSON.stringify({ source, drop_features: dropFeatures, slices: items }));
    execFileSync(python, [join(root, 'scripts/subset-slices.py'), spec], { stdio: ['ignore', 'ignore', 'inherit'] });
  }
}

// ---- 改寫 CSS 的產生段 ----
const face = (slice) => `@font-face {
  font-family: '${slice.family}';
  src: url('../fonts/${slice.file}') format('woff2');
  font-weight: ${slice.weight ?? 400};
  font-display: swap;
  unicode-range: ${mergeRanges(slice.codepoints)};
}`;
const order = ['cold', 'warm', 'sym', 'kana', 'latinx', 'core', 'fallback-cold', 'fallback-warm'];
const rank = (slice) => { const i = order.indexOf(slice.role); return i < 0 ? order.length : i; };
const huiwenFaces = slices.filter((slice) => slice.family === 'Huiwen Mincho').sort((a, b) => rank(a) - rank(b));
const erikasFaces = slices.filter((slice) => slice.family === 'Erikas Farbband');
const block = `${BEGIN}\n\n${[...huiwenFaces, ...erikasFaces].map(face).join('\n\n')}\n\n${END}`;
const css = readFileSync(CSS_FILE, 'utf8');
const start = css.indexOf(BEGIN);
const stop = css.indexOf(END);
if (start < 0 || stop < start) {
  console.error(`${CSS_FILE} 沒有 BEGIN／END 標記，產生段無處可放`);
  process.exit(1);
}
writeFileSync(CSS_FILE, css.slice(0, start) + block + css.slice(stop + END.length));

const summary = new Map();
for (const slice of slices) {
  const path = join(root, 'fonts', slice.file);
  const bytes = existsSync(path) ? statSync(path).size : 0;
  const entry = summary.get(slice.role) ?? { files: 0, codepoints: 0, bytes: 0 };
  entry.files += 1; entry.codepoints += slice.codepoints.length; entry.bytes += bytes;
  summary.set(slice.role, entry);
}
for (const [role, entry] of summary) console.log(`${role.padEnd(14)} ${String(entry.files).padStart(3)} 片  ${String(entry.codepoints).padStart(6)} 字  ${(entry.bytes / 1024).toFixed(0).padStart(6)} KB`);
console.log(`\nCSS 產生段已寫入 ${CSS_FILE}（${slices.length} 片）。接著跑 node scripts/build-external-fonts.mjs。`);
