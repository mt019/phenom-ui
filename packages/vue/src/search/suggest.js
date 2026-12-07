/* 頂列檢索的下拉預覽：打字時依名稱（篇名、函題、人物稱呼、年目⋯⋯）分組列出相符者，每組至多
   limit 筆，末列是「在全部文稿中檢索」。框架無關、站別無關：各站把自己的名稱整理成 groups 傳入。

   groups：[{ kind, label, unit?, all?, items: [{ label, sub?, lead?, detail?, keys: string[], to }] }]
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

/* 同題的多封合併成一列（站主 12-08 交辦，兩案擇一）：選「合併」。
   判準：函題、篇名這類名稱，同一個名稱底下常有數十筆（《遺札》「傅斯年致胡適」一人就有數百函），
   只靠日期區分，limit 筆全被同一個名稱占滿，其他相符者列不出來。所以組內 label 相同者合成一列，
   右側寫「共 N 封」之類的件數（組的 unit 欄），點開或按 Enter 才列各筆的日期；只有一筆的照舊。
   合併列的 children 是各筆 { label, to }，label 取各筆的 sub（日期），沒有日期則寫「第 n 封」。

   groups 另有選用欄：
     unit        件的量詞（「封」「篇」），只用在合併列右側「共 N 封」；預設「筆」。組標題與組末連結一律寫「筆」
     all         { label, to(q) }：組末「看全部 N 筆{label} →」的名稱與去處；沒有就不列
   item 另有選用欄 detail：查詢字串完全等於此項某個 key 時，列的右側改寫 detail 取代 sub
   （人物列寫「收 ○・發 ○・提及 ○」）。
   人物組（kind 'person'）在查詢完全等於其中一人的稱呼時排到最前。 */
export function suggest(query, prepared, { limit = 5, full } = {}) {
  const v = String(query ?? '').trim();
  if (!v) return [];
  const needle = normalize(v, prepared.variants);
  const blocks = [];
  for (const g of prepared.groups) {
    const hits = g.items.filter((it) => it.folded.some((k) => k.includes(needle)));
    if (!hits.length) continue;
    const exact = hits.some((it) => it.folded.some((k) => k === needle));
    const unit = g.unit ?? '筆';
    const rows = [];
    for (const it of hits) {
      const same = rows.find((r) => r.label === it.label);
      if (same) {
        same.items.push(it);
        continue;
      }
      if (rows.length >= limit) continue;
      rows.push({ label: it.label, items: [it] });
    }
    const out = rows.map((r) => {
      const it = r.items[0];
      const base = { kind: g.kind, group: g.label, groupTotal: hits.length, unit };
      if (r.items.length === 1)
        return {
          ...base,
          label: it.label,
          sub: exact && it.detail && it.folded.includes(needle) ? it.detail : (it.sub ?? ''),
          lead: it.lead ?? '',
          to: it.to,
        };
      return {
        ...base,
        label: r.label,
        sub: `共 ${r.items.length} ${unit}`,
        lead: '',
        to: it.to,
        merged: true,
        key: `${g.kind}:${r.label}`,
        children: r.items.map((m, i) => ({
          kind: g.kind,
          group: g.label,
          label: m.sub || `第 ${i + 1} ${unit}`,
          sub: '',
          lead: '',
          to: m.to,
          child: true,
        })),
      };
    });
    const shown = rows.reduce((n, r) => n + r.items.length, 0);
    if (g.all && hits.length > shown) {
      out.push({
        kind: g.kind,
        group: g.label,
        label: `看全部 ${hits.length} 筆${g.all.label} →`,
        sub: '',
        lead: '',
        to: g.all.to(v),
        more: true,
      });
    }
    blocks.push({ exact: exact && g.kind === 'person', out });
  }
  blocks.sort((a, b) => Number(b.exact) - Number(a.exact));
  const out = blocks.flatMap((b) => b.out);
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
