/* 頂列檢索的下拉預覽：打字時依名稱（篇名、函題、人物稱呼、年目⋯⋯）分組列出相符者，每組至多
   limit 筆，末列是「在全部文稿中檢索」。框架無關、站別無關：各站把自己的名稱整理成 groups 傳入。

   groups：[{ kind, label, items: [{ label, sub?, lead?, keys: string[], to }] }]
     keys 是比對用的字串（名稱、字號、別名、職務稱謂）；任何一個 key 含查詢詞即相符。
   回傳：[{ kind, group, label, sub, lead, to, full? }]，同組相鄰，末列 full: true。
   比對先以 variants 折合異體字（與 layeredSearch.js 同一張對照表）。 */
import { normalize } from './layeredSearch.js';

export function prepareSuggest(groups, variants = {}) {
  return {
    variants,
    groups: groups.map((g) => ({
      ...g,
      items: g.items.map((it) => ({ ...it, folded: it.keys.map((k) => normalize(k, variants)) })),
    })),
  };
}

export function suggest(query, prepared, { limit = 5, full } = {}) {
  const v = String(query ?? '').trim();
  if (!v) return [];
  const needle = normalize(v, prepared.variants);
  const out = [];
  for (const g of prepared.groups) {
    let n = 0;
    for (const it of g.items) {
      if (n >= limit) break;
      if (!it.folded.some((k) => k.includes(needle))) continue;
      out.push({
        kind: g.kind,
        group: g.label,
        label: it.label,
        sub: it.sub ?? '',
        lead: it.lead ?? '',
        to: it.to,
      });
      n += 1;
    }
  }
  if (full)
    out.push({
      kind: 'full',
      group: '',
      label: full.label(v),
      sub: 'Enter',
      lead: '',
      to: full.to(v),
      full: true,
    });
  return out;
}
