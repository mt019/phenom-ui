// 一頁的文字會讓瀏覽器下載多少字型位元組？由 @font-face 的 unicode-range 與 manifest 的檔案大小算出，
// 不開瀏覽器。判定與瀏覽器相同：同一家族、同一字重的各面，後宣告且 unicode-range 涵蓋該碼位者優先。
//
// 來歷（2026-12-14）：cc 首頁冷載入 7.4 MB，其中字型 6.3 MB。補字用的 Chiron 昭源宋體是單一 3.3 MB
// 的面，頁面上有「烱」「㈣」兩個 Huiwen 缺的字就整面下載；原有的檢查只驗「字型檔有人引用」
// 與「preload 指向被引用的檔」，不看一頁實際要抓多少。
//
// 兩種用法：
//  - budgetForText：給定頁面文字，回傳要抓的檔與位元組（phenom-ui 自己的參考頁用）。
//  - checkDistBudget：走訪產物裡的 HTML，以靜態文字估算。預渲染頁面的正文若在執行期才載入，
//    靜態文字會少算；這種站要另附瀏覽器渲染後的文字（textOf 參數）。
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** 補字面的檔名。這些面只該在頁面真的有 Huiwen 畫不出的字時才抓，而且只抓含那些字的小片。 */
export const FALLBACK_FILE = /^ChironSungHK-/;

const basename = (url) => decodeURIComponent(url.split('/').pop().split('?')[0]);

/** 讀 CSS，回傳各面（依宣告順序）。unicode-range 缺省代表涵蓋全部碼位。 */
export function parseFaces(css) {
  const faces = [];
  for (const [, body] of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const family = /font-family:\s*['"]?([^;'"]+?)['"]?\s*(?:;|$)/.exec(body)?.[1];
    const url = /url\(\s*['"]?([^'")]+\.woff2)['"]?\s*\)/.exec(body)?.[1];
    if (!family || !url) continue;
    const weightText = /font-weight:\s*([^;]+)(?:;|$)/.exec(body)?.[1]?.trim() ?? '400';
    const [low, high] = weightText.split(/\s+/).map(Number);
    const rangeText = /unicode-range:\s*([^;]+)(?:;|$)/.exec(body)?.[1];
    const ranges = rangeText
      ? rangeText.replace(/\/\*[\s\S]*?\*\//g, '').split(',').map((part) => part.trim()).filter(Boolean).map((part) => {
        const [lo, hi] = part.replace(/^U\+/i, '').split('-');
        return [parseInt(lo, 16), parseInt(hi ?? lo, 16)];
      })
      : null;
    faces.push({ family, weightLow: low, weightHigh: high ?? low, file: basename(url), ranges });
  }
  return faces;
}

/** manifest（fonts/external-manifest.json）→ 檔名對位元組。 */
export function bytesByFile(manifest) {
  return new Map(manifest.files.map((entry) => [entry.source ?? basename(entry.url), entry.bytes]));
}

const covers = (face, cp) => face.ranges === null || face.ranges.some(([lo, hi]) => cp >= lo && cp <= hi);

/**
 * @param {{faces: object[], bytes: Map<string, number>, text: string, family: string, weight?: number}} options
 * @returns {{bytes: number, fallbackBytes: number, files: string[], unserved: number[]}}
 *   unserved 是該家族沒有任何一面涵蓋的碼位（會掉到系統字型）。
 */
export function budgetForText({ faces, bytes, text, family, weight = 400 }) {
  const candidates = faces
    .filter((face) => face.family === family && face.weightLow <= weight && weight <= face.weightHigh)
    .reverse();
  const used = new Set();
  const unserved = new Set();
  for (const char of new Set(text)) {
    const cp = char.codePointAt(0);
    if (cp <= 0x20 && cp !== 0x20) continue; // 換行、定位字元不畫字圖
    const face = candidates.find((candidate) => covers(candidate, cp));
    if (face) used.add(face.file); else unserved.add(cp);
  }
  let total = 0;
  let fallbackBytes = 0;
  for (const file of used) {
    const size = bytes.get(file);
    if (size === undefined) throw new Error(`manifest 沒有 ${file} 的位元組數`);
    total += size;
    if (FALLBACK_FILE.test(file)) fallbackBytes += size;
  }
  return { bytes: total, fallbackBytes, files: [...used].sort(), unserved: [...unserved].sort((a, b) => a - b) };
}

/** 去掉標籤、script、style，留下可見文字（粗估，不解析 CSS 隱藏）。 */
export function visibleText(html) {
  return html
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&(amp|lt|gt|quot|nbsp);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' })[name]);
}

/**
 * 走訪 dist 裡的 HTML，逐頁算內文面的位元組，超過預算就列出。
 * 一頁都沒掃到就是失敗：掃錯目錄、產物還沒建、副檔名判斷寫壞，畫面都與「全部通過」一樣。
 *
 * @param {{dist: string, css: string, manifest: object, family?: string, maxBytes: number,
 *   maxFallbackBytes: number, minPages?: number, textOf?: (html: string, file: string) => string}} options
 */
export function checkDistBudget({ dist, css, manifest, family = 'Huiwen Mincho', maxBytes, maxFallbackBytes, minPages = 1, textOf = visibleText }) {
  const faces = parseFaces(css);
  const bytes = bytesByFile(manifest);
  const failures = [];
  if (!faces.some((face) => face.family === family)) failures.push(`CSS 裡沒有 ${family} 的 @font-face，這道檢查什麼都沒看到`);
  const pages = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) { walk(path); continue; }
      if (entry.isFile() && entry.name.endsWith('.html') && statSync(path).size < 8e6) pages.push(path);
    }
  };
  walk(dist);
  if (pages.length < minPages) failures.push(`${dist} 底下只掃到 ${pages.length} 頁 HTML（至少 ${minPages}），這道檢查什麼都沒看到`);
  const worst = { bytes: 0, file: '' };
  const worstFallback = { bytes: 0, file: '' };
  let over = 0;
  let overFallback = 0;
  for (const file of pages) {
    const result = budgetForText({ faces, bytes, text: textOf(readFileSync(file, 'utf8'), file), family });
    if (result.bytes > worst.bytes) { worst.bytes = result.bytes; worst.file = file; }
    if (result.fallbackBytes > worstFallback.bytes) { worstFallback.bytes = result.fallbackBytes; worstFallback.file = file; }
    if (result.bytes > maxBytes) over += 1;
    if (result.fallbackBytes > maxFallbackBytes) overFallback += 1;
  }
  if (over > 0) failures.push(`${over} 頁的內文字型超過 ${(maxBytes / 1024).toFixed(0)} KB，最大 ${(worst.bytes / 1024).toFixed(0)} KB：${worst.file}`);
  if (overFallback > 0) failures.push(`${overFallback} 頁的補字面超過 ${(maxFallbackBytes / 1024).toFixed(0)} KB，最大 ${(worstFallback.bytes / 1024).toFixed(0)} KB：${worstFallback.file}`);
  return { failures, pages: pages.length, worst, worstFallback };
}
