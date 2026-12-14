// 缺字對照表（fonts/missing-glyphs.json）的檢查邏輯。純函式，不讀檔，讓測試能餵反例。
//
// 表裡每一列是匯文明朝與昭源宋體都畫不出、但 Unicode 有正式碼位的字，由
// engineering/glyph-missing-20261214/build_missing_glyphs.py 組進 fonts/HuiwenMincho-missing.woff2。
// 資料層存那個字本身；IDS 字串（⿰氵卜）只留在表的 ids 欄當查證記錄，不進資料。

const IDS_OPERATOR = /[⿰-⿿㇯]/u;
const IDEOGRAPH = /[㐀-䶿一-鿿豈-﫿\u{20000}-\u{3134F}]/u;

export const hex = (cp) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;

/** table：解析過的 missing-glyphs.json；faceCmap：缺字面的碼位集合；baseCmap：內文家族其餘面的碼位集合。 */
export function checkTable(table, faceCmap, baseCmap) {
  const errors = [];
  const seen = new Set();
  if (!Array.isArray(table.entries) || table.entries.length === 0) {
    errors.push('entries 為空：表裡一列都沒有，檢查等於沒有看到東西');
    return errors;
  }
  for (const e of table.entries) {
    const tag = `${e.char ?? '?'} ${e.codepoint ?? '?'}`;
    const cps = [...(e.char ?? '')];
    if (cps.length !== 1) { errors.push(`${tag}：char 必須是單一碼位`); continue; }
    const cp = cps[0].codePointAt(0);
    if (hex(cp) !== e.codepoint) errors.push(`${tag}：codepoint 欄與 char 不一致（char 是 ${hex(cp)}）`);
    if (cp >= 0xE000 && cp <= 0xF8FF || cp >= 0xF0000) {
      errors.push(`${tag}：落在私用區。Unicode 有正式碼位就用正式碼位；沒有才走私用區，而私用區字要另設替換機制，本表不收`);
    }
    if (seen.has(cp)) errors.push(`${tag}：碼位重複登記`);
    seen.add(cp);
    if (typeof e.ids !== 'string' || ![...e.ids].some((c) => IDS_OPERATOR.test(c))) errors.push(`${tag}：ids 欄不是 IDS 字串`);
    if (!Array.isArray(e.sources) || e.sources.length === 0
      || e.sources.some((s) => !s.work || !(Number.isInteger(s.page) || (typeof s.locator === 'string' && s.locator)))) {
      errors.push(`${tag}：sources 至少一筆，每筆要有 work，加整數 page 或字串 locator（出處是書名頁行，或資料庫的檢索位置）`);
    }
    if (!e.recipe?.left || !e.recipe?.right) errors.push(`${tag}：recipe 缺 left 或 right`);
    if (!faceCmap.has(cp)) errors.push(`${tag}：缺字面 ${table.face} 的 cmap 沒有這個碼位`);
    if (baseCmap.has(cp)) errors.push(`${tag}：內文家族已經有這個字，不必造`);
  }
  for (const cp of faceCmap) {
    if (!seen.has(cp)) errors.push(`${hex(cp)}：缺字面有這個碼位，表裡沒有登記`);
  }
  return errors;
}

/** texts：{ label, text }[]。回報資料裡的 IDS 字串，以及表內碼位以外、字型堆疊畫不出的漢字。 */
export function checkTexts(texts, table, coveredCmap) {
  const errors = [];
  const byIds = new Map(table.entries.map((e) => [e.ids, e]));
  const uncovered = new Map();
  for (const { label, text } of texts) {
    const chars = [...text];
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      if (IDS_OPERATOR.test(c)) {
        const hit = table.entries.find((e) => chars.slice(i, i + [...e.ids].length).join('') === e.ids) ?? null;
        errors.push(hit
          ? `${label}：資料裡是 IDS 字串 ${hit.ids}，表裡有對應的字 ${hit.char} ${hit.codepoint}，資料層改存那個字`
          : `${label}：資料裡有 IDS 字串（${chars.slice(i, i + 3).join('')}）不在缺字對照表；先查 Unicode（cjkvi-ids、Unihan）與異體字字典，有碼位就登記造字，資料存該字`);
        continue;
      }
      if (IDEOGRAPH.test(c) && !coveredCmap.has(c.codePointAt(0))) {
        uncovered.set(c, (uncovered.get(c) ?? 0) + 1);
        if (!uncovered.has('__first:' + c)) uncovered.set('__first:' + c, label);
      }
    }
  }
  for (const [c, n] of uncovered) {
    if (c.startsWith('__first:')) continue;
    errors.push(`${c} ${hex(c.codePointAt(0))} 出現 ${n} 次（首見 ${uncovered.get('__first:' + c)}），內文家族與缺字面都畫不出`);
  }
  return errors;
}
