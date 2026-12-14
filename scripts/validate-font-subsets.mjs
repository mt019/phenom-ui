import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fontkit from 'fontkit';
import { parseFaces } from './lib/font-budget.mjs';

/*
 * 隨套件出貨的字型子集，畫得出該畫的字嗎？
 *
 * 2026-08-13 補上。原本沒有這道檢查，於是拉丁點綴面（Erikas Farbband）帶著一份 130 字的
 * 子集出貨了很多版：那是照當時某個站的文字產生的，只有 ASCII 與幾個重音字母。平文式
 * 羅馬字的長音 ō 不在裡面，寫 daimyō、taishōgun 的頁面就會半個詞掉到堆疊下一個字型（明體），
 * 一個詞兩種字面。消費端的缺字檢查抓不到——那種檢查看的是「整個字型堆疊畫得出來」，而
 * ō 在內文字型有字，聯集永遠是通過的。所以判準要放在這裡，而且是「同一個面畫得完」。
 *
 * 各面的門檻：
 *  - 拉丁點綴面（Erikas Farbband Phenom）與標題面（Radio Newsman Phenom）：ASCII、Latin-1 補充、
 *    擴充 A 與常用標點（‘’“”–—…）全部要有，沒有例外表。兩支來源字型缺的碼位（Erikas 缺 ē Ŋ ŋ，
 *    Radio Newsman 只有 ASCII）已由 engineering/glyph-extension-20261123/build_full.py 以字型自己的
 *    字形補齊；以後重建子集若退回未補字的來源檔，這裡會逐碼位報出來。
 *  - 內文面：CJK 是固定全覆蓋子集，這裡只放一組煙霧測試（常用漢字、假名、全形標點、
 *    數學與箭頭），真正的逐字驗證在各消費站的 validate:fonts。
 * 「有沒有字」一律以 fontkit 讀字型檔的 cmap 判斷，不寫死覆蓋表。
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const font = (file) => fontkit.openSync(path.join(root, 'fonts', file));

const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => String.fromCodePoint(lo + i));

const LATIN_REQUIRED = [
  ...range(0x0020, 0x007e), // ASCII 可見字元
  ...range(0x00a0, 0x00ff), // Latin-1 補充：西歐帶符字母與符號
  ...range(0x0100, 0x017f), // 擴充 A：ā ē ī ō ū 長音、č š ž、ł ő ŋ
  ...'\u2013\u2014\u2018\u2019\u201a\u201c\u201d\u201e\u2026', // – — ‘ ’ ‚ “ ” „ …
];

const CJK_SMOKE = [...'德川日本一二三四五六七八九十的是在了不和有大這中人上為個國我以要他時來用們生到作地於出就分對成會可主發年動'
  + 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん'
  + 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン'
  + '（）「」『』〈〉《》、。，：；？！…—－·×÷≤≥≈→←↑↓∈∑'];

/* 拉丁點綴的兩個字重與標題面各自成一個面：缺字就是同一個詞裡換字型，所以逐字重驗。
   Erikas 與內文家族都切成多片（2026-12-14），同一個家族名與字重之下對讀者是一種字，
   所以驗各片的聯集；片的清單從 fonts-local.css 讀，新增或拿掉一片不必回來改這裡。 */
const FONTS_CSS = path.join(root, 'src/fonts-local.css');
const cssFaces = parseFaces(readFileSync(FONTS_CSS, 'utf8'));
const filesOf = (family, weight) => cssFaces
  .filter((face) => face.family === family && face.weightLow <= weight && weight <= face.weightHigh)
  .map((face) => face.file);
const FACES = [
  { files: filesOf('Erikas Farbband', 400), label: '拉丁點綴面 regular', required: LATIN_REQUIRED },
  { files: filesOf('Erikas Farbband', 700), label: '拉丁點綴面 bold', required: LATIN_REQUIRED },
  { files: filesOf('Radio Newsman', 400), label: '標題面 Radio Newsman', required: LATIN_REQUIRED },
  { files: filesOf('Huiwen Mincho', 400), label: '內文家族（Huiwen 各片＋Chiron 補字各片）', required: CJK_SMOKE },
];

const problems = [];
for (const face of FACES) {
  if (face.files.length === 0) { problems.push(`${face.label}：fonts-local.css 沒有任何對應的 @font-face，這道檢查什麼都沒看到`); continue; }
  const loaded = face.files.map(font);
  const missing = face.required.filter(
    (c) => !loaded.some((f) => f.hasGlyphForCodePoint(c.codePointAt(0))),
  );
  if (missing.length > 0) {
    const codes = missing.slice(0, 40)
      .map((c) => `${c} (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})`)
      .join(' ');
    problems.push(`${face.label}（${face.files.join('、')}）缺 ${missing.length} 個字元：${codes}`);
  }
}

/*
 * 全形標點得是全形。
 *
 * 2026-08-27 補上。汇文明朝体把篇名號 U+3008、U+3009 畫成半形（advance 512，em 1024），
 * 而《》「」（）都是全形，於是〈魔鬼夜訪錢鍾書先生〉的兩個角括號貼著相鄰的漢字筆畫。
 * 上面那組煙霧測試看的是「畫不畫得出來」，半形照樣通過，所以缺的是這一道。
 *
 * 量的是「CSS 會選中哪一面」，不是「隨便哪一面有字就算」：三個內文面同屬 Huiwen Mincho
 * 家族，unicode-range 涵蓋該碼位者之中後宣告的勝出。新的全形面若漏掉沒出貨，舊的半形面
 * 照樣有字，只驗聯集的檢查會通過而讀者看到的仍是半形。
 */
const FULLWIDTH_REQUIRED = [...'〈〉《》「」『』（）、。'];

/** 讀 fonts-local.css，回傳 Huiwen Mincho 家族各面的檔名與 unicode-range，順序即宣告順序。 */
export function huiwenFaces(css) {
  const faces = [];
  for (const [, body] of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    if (!/font-family:\s*'Huiwen Mincho'/.test(body)) continue;
    const file = /url\('\.\.\/fonts\/([A-Za-z0-9._-]+\.woff2)'\)/.exec(body)?.[1];
    if (!file) continue;
    const rangeText = /unicode-range:\s*([^;]+);/.exec(body)?.[1];
    const ranges = rangeText
      ? rangeText.split(',').map((part) => {
        const [lo, hi] = part.trim().replace(/^U\+/i, '').split('-');
        return [parseInt(lo, 16), parseInt(hi ?? lo, 16)];
      })
      : null;
    faces.push({ file, ranges });
  }
  return faces;
}

/** CSS 會選中的那一面：unicode-range 涵蓋該碼位者之中，最後宣告且真的有字的那一個。 */
export function winningFace(faces, codepoint, open = font) {
  const candidates = faces.filter(
    ({ ranges }) => ranges === null || ranges.some(([lo, hi]) => codepoint >= lo && codepoint <= hi),
  );
  for (const candidate of candidates.reverse()) {
    const loaded = open(candidate.file);
    if (loaded.hasGlyphForCodePoint(codepoint)) return { ...candidate, loaded };
  }
  return null;
}

const cssText = readFileSync(FONTS_CSS, 'utf8');
const faces = huiwenFaces(cssText);
if (faces.length === 0) problems.push(`${FONTS_CSS} 裡找不到任何 Huiwen Mincho 的 @font-face`);
for (const character of FULLWIDTH_REQUIRED) {
  const codepoint = character.codePointAt(0);
  const label = `${character}（U+${codepoint.toString(16).toUpperCase().padStart(4, '0')}）`;
  const winner = winningFace(faces, codepoint);
  if (!winner) {
    problems.push(`全形標點 ${label} 在內文家族的任何一面都沒有字`);
    continue;
  }
  const { advanceWidth } = winner.loaded.glyphForCodePoint(codepoint);
  if (advanceWidth !== winner.loaded.unitsPerEm) {
    problems.push(
      `全形標點 ${label} 由 ${winner.file} 供應，advance ${advanceWidth}，em ${winner.loaded.unitsPerEm}`,
    );
  }
}

/* 負向測試：未改過的常用面單獨拿來量，U+3008 要報半形。報不出來就表示上面那段的量法
   壞了（或是換了一支來源字型），而它壞掉的樣子與「一切正常」一模一樣。 */
{
  const core = font('HuiwenMincho-core-subset.woff2');
  const { advanceWidth } = core.glyphForCodePoint(0x3008);
  if (advanceWidth >= core.unitsPerEm) {
    problems.push('全形檢查的負向測試不過：常用面的 U+3008 應該是半形，實際不是');
  }
}

/*
 * 每一片宣告的 unicode-range 內的碼位，那一片都要真的有字；各片宣告之間不重疊；各片宣告的聯集
 * 不少於來源。
 *
 * 2026-08-28 起驗「涵蓋」：宣告漏掉它真的有的字，那個字會安靜地掉到堆疊下一個字型，同一句話
 * 兩種字面。2026-12-14 切成多片之後改成三條：宣告了片裡沒有的碼位，頁面出現那個字時白下載
 * 一片而畫不出字；兩片宣告同一個碼位，後宣告的那片搶走它，前一片的對應字白放著（當天就查到
 * U+223D、U+2245 同時在 Huiwen 的符號片與 Chiron）；聯集比來源少，少的字掉到系統字型。
 * 片裡實際有而沒宣告的碼位（fontTools 裁切時保留指向同一字形的 cmap 項，如 U+2264）不報：
 * 瀏覽器選面只看 unicode-range，那些項不會被取用，下面的聯集檢查另外確保它們由別片宣告。
 * 例外只有一處：篇名號面（HuiwenMincho-anglebrackets）刻意與 core 重疊以覆蓋半形版本，
 * 下面的全形檢查驗它真的勝出。
 * characterSet 帶著 cmap format 4 結尾那個對到 .notdef 的哨位段（U+FFFF），所以只看真的有字圖
 * 的碼位。
 */
const expand = (ranges) => {
  const set = new Set();
  for (const [lo, hi] of ranges) for (let cp = lo; cp <= hi; cp += 1) set.add(cp);
  return set;
};
const glyphSet = (file) => {
  const loaded = font(file);
  return new Set([...loaded.characterSet].filter((cp) => loaded.hasGlyphForCodePoint(cp)));
};
const hexList = (list) => list.slice(0, 8).map((cp) => `U+${cp.toString(16).toUpperCase()}`).join(' ');
const OVERLAP_OK = new Set(['HuiwenMincho-anglebrackets.woff2']);
const sliceChecks = [];
const declaredUnion = new Map(); // `${family}|${weight}` → Set
for (const [family, weight] of [['Huiwen Mincho', 400], ['Erikas Farbband', 400], ['Erikas Farbband', 700]]) {
  const sliceFaces = cssFaces.filter((face) => face.family === family && face.weightLow <= weight && weight <= face.weightHigh && !OVERLAP_OK.has(face.file));
  const owner = new Map();
  const union = new Set();
  for (const face of sliceFaces) {
    if (!face.ranges) { problems.push(`${face.file} 沒有宣告 unicode-range，等於涵蓋 U+0-10FFFF：頁面上任何一個碼位都會下載它`); continue; }
    const declared = expand(face.ranges);
    const actual = glyphSet(face.file);
    const empty = [...declared].filter((cp) => !actual.has(cp));
    if (empty.length > 0) problems.push(`${face.file} 宣告了 ${empty.length} 個它沒有字的碼位，頁面出現這些字時白下載一片而畫不出：${hexList(empty)}`);
    for (const cp of declared) {
      if (owner.has(cp)) problems.push(`U+${cp.toString(16).toUpperCase()} 同時宣告在 ${owner.get(cp)} 與 ${face.file}`);
      else owner.set(cp, face.file);
      union.add(cp);
    }
    sliceChecks.push(face.file);
  }
  declaredUnion.set(`${family}|${weight}`, union);
  if (sliceFaces.length === 0) problems.push(`${family} ${weight} 沒有任何切片，切片檢查什麼都沒看到`);
}
// 聯集不少於來源：Chiron 各片等於原整面、Erikas 兩個字重各等於原整面、Huiwen 不少於原其餘面。
{
  const huiwenKey = 'Huiwen Mincho|400';
  const sourceChecks = [
    ['ChironSungHK-fallback-subset.woff2', huiwenKey],
    ['ErikasFarbband-subset.woff2', 'Erikas Farbband|400'],
    ['ErikasFarbband-Bold-subset.woff2', 'Erikas Farbband|700'],
    ['HuiwenMincho-ext-subset.woff2', huiwenKey],
  ];
  for (const [source, key] of sourceChecks) {
    const have = declaredUnion.get(key);
    const lost = [...glyphSet(source)].filter((cp) => !have.has(cp));
    if (lost.length > 0) problems.push(`切片宣告的聯集比來源 ${source} 少 ${lost.length} 個碼位：${hexList(lost)}`);
  }
}

if (problems.length > 0) {
  console.error('字型子集覆蓋不足：');
  for (const p of problems) console.error(`  ${p}`);
  console.error('\n這些字元在別的字型有，所以消費端的缺字檢查不會報——壞的是字面一致性：');
  console.error('缺的那個字母會掉到堆疊下一個字型，半個詞不是這個面的字。');
  console.error('→ 拉丁面缺字：跑 engineering/glyph-extension-20261123/build_full.py 重產補字版子集（重跑環境見同目錄 index.md），再跑 node scripts/build-external-fonts.mjs。');
  console.error('  my-canvas-lab 的 npm run fonts:rebuild 從未補字的來源檔重建，產物會缺字，不要複製過來。');
  console.error('→ 全形標點的 advance 不對：跑 node scripts/build-angle-bracket-face.mjs，再跑 node scripts/build-external-fonts.mjs。');
  process.exit(1);
}

console.log(`字型子集覆蓋通過：${FACES.length} 個面、${sliceChecks.length} 片逐片驗範圍，拉丁面與標題面各 ${LATIN_REQUIRED.length} 字、內文面煙霧測試 ${CJK_SMOKE.length} 字、全形標點 ${FULLWIDTH_REQUIRED.length} 字。`);
