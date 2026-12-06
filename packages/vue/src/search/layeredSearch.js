/* 分層檢索：結果先按來源類型分組，組內再按命中的層次分組。框架無關、站別無關：
   各站只給來源（語料、連結、說明列）；站群檢索同一套（遷移計畫 2026-12-06 定案「檢索」一列，
   站主 12-07 定移進 ui-vue）。初版寫於 phenom-zhujiahua 的 src/lib/layeredSearch.js。

   語料一筆一列 { id, title, text, notes?, holding?, parties?, persons? }，頂層 variants（異體字逐字
   對照）與 persons（{ P 號: { name, forms } }，人物的全部稱呼：本名、字號、別名、外文名、職務稱謂）。
   沒有 parties、persons 的語料（《言論集》、年表）只走文字層。

   層次與比對（資料倉 fu-sinian-yizha README「檢索分層」）：
     title    題名含查詢詞
     parties  查詢詞等於某人的一個稱呼，且此人是本筆收發人
     persons  同上，此人在正文中被提及（已判定者）
     body     正文含查詢詞
     notes    編按含查詢詞
     holding  典藏號含查詢詞
   多個查詢詞之間是且：每個詞取它在本筆最前面的命中層，整筆歸入這些層裡最後的那一層。
   所以題名組裡的每一筆，每個詞都在題名裡；「騮先 教育」這類一個詞是人、一個詞在正文的，歸正文組。
   人物模式（person=P 號）不比字，本筆收發人有此人歸 parties，正文提及歸 persons。

   比對用 indexOf 掃全文：朱家驊研究室兩份語料合計約一百五十萬字，一次查詢數十毫秒。語料大到不宜整份
   下載的站（人文來風數百集逐字稿）另用建置期分片索引，不走這一支。 */

/* 異體字逐字折合。對照表須是等長的逐字對應（UTF-16 長度相同），折合前後的字元位置才共用一個座標，
   命中位置可以直接回原文取前後文。 */
export function normalize(text, variants) {
  let out = '';
  for (const ch of String(text ?? '')) out += variants[ch] ?? ch;
  return out;
}

export const LAYERS = ['title', 'parties', 'persons', 'body', 'notes', 'holding'];
export const LAYER_LABEL = {
  title: '題名',
  parties: '收發人',
  persons: '提及人物',
  body: '正文',
  notes: '編按',
  holding: '典藏號',
};
const FIELD_OF_LAYER = { title: 'title', body: 'text', notes: 'notes', holding: 'holding' };
const TEXT_LAYERS = ['title', 'body', 'notes', 'holding'];

/* 空白、逗號、頓號都當分隔。 */
export const splitTerms = (raw) =>
  String(raw ?? '')
    .split(/[\s,，、]+/)
    .map((w) => w.trim())
    .filter(Boolean);

/* 一份語料只準備一次：文字欄折合異體字，稱呼建成「稱呼 → 人」的對照（一個稱呼可對多人）。 */
export function prepareSource(id, corpus) {
  const variants = corpus.variants ?? {};
  const fold = (s) => normalize(s ?? '', variants);
  const people = corpus.persons ?? {};
  const byForm = { loose: new Map(), strict: new Map() };
  for (const [pid, p] of Object.entries(people)) {
    for (const form of p.forms ?? [p.name]) {
      for (const [mode, key] of [
        ['loose', fold(form)],
        ['strict', form],
      ]) {
        const list = byForm[mode].get(key) ?? [];
        if (!list.includes(pid)) list.push(pid);
        byForm[mode].set(key, list);
      }
    }
  }
  const records = corpus.records.map((r) => ({
    record: r,
    raw: {
      title: r.title ?? '',
      text: r.text ?? '',
      notes: r.notes ?? '',
      holding: r.holding ?? '',
    },
    folded: {
      title: fold(r.title),
      text: fold(r.text),
      notes: fold(r.notes),
      holding: fold(r.holding),
    },
    parties: new Set(r.parties ?? []),
    persons: new Set(r.persons ?? []),
  }));
  return { id, variants, fold, people, byForm, records };
}

function positions(hay, needle, cap = 50) {
  const out = [];
  if (!needle) return out;
  let at = hay.indexOf(needle);
  while (at !== -1 && out.length < cap) {
    out.push({ at, length: needle.length });
    at = hay.indexOf(needle, at + needle.length);
  }
  return out;
}

/* 一個人的稱呼在正文裡的位置，長的先比（「朱騮先」先於「騮先」），不重疊。 */
function formPositions(source, entry, ids, loose) {
  const hay = loose ? entry.folded.text : entry.raw.text;
  const forms = ids
    .flatMap((pid) => source.people[pid]?.forms ?? [])
    .map((f) => (loose ? source.fold(f) : f))
    .filter((f) => f.length > 1)
    .sort((a, b) => b.length - a.length);
  const taken = [];
  for (const f of forms)
    for (const p of positions(hay, f))
      if (!taken.some((t) => p.at < t.at + t.length && t.at < p.at + p.length)) taken.push(p);
  return taken.sort((a, b) => a.at - b.at);
}

/* 查一個來源。query：{ terms, exclude, person, glyph: 'loose' | 'strict', accept(record) }。
   回傳 { layer: [{ record, layer, field, marks, count }] }，組內照語料次序。 */
export function searchSource(
  source,
  { terms = [], exclude = [], person = '', glyph = 'loose', accept = null } = {},
) {
  const loose = glyph !== 'strict';
  const prep = (w) => (loose ? source.fold(w) : w);
  const wanted = terms.map(prep).filter(Boolean);
  const unwanted = exclude.map(prep).filter(Boolean);
  const out = Object.fromEntries(LAYERS.map((l) => [l, []]));
  if (!wanted.length && !person) return out;
  const idsOf = (needle) => (loose ? source.byForm.loose : source.byForm.strict).get(needle) ?? [];
  const termIds = wanted.map(idsOf);

  for (const entry of source.records) {
    if (accept && !accept(entry.record)) continue;
    const hay = loose ? entry.folded : entry.raw;
    if (
      unwanted.some((w) => hay.title.includes(w) || hay.text.includes(w) || hay.notes.includes(w))
    )
      continue;

    if (person) {
      const layer = entry.parties.has(person)
        ? 'parties'
        : entry.persons.has(person)
          ? 'persons'
          : null;
      if (!layer) continue;
      const marks = layer === 'persons' ? formPositions(source, entry, [person], loose) : [];
      out[layer].push({
        record: entry.record,
        layer,
        field: layer === 'persons' ? 'text' : null,
        marks,
        count: marks.length,
      });
      continue;
    }

    let worst = -1;
    let missing = false;
    for (let i = 0; i < wanted.length; i += 1) {
      const w = wanted[i];
      const ids = termIds[i];
      const first = LAYERS.findIndex((layer) => {
        if (layer === 'parties') return ids.some((pid) => entry.parties.has(pid));
        if (layer === 'persons') return ids.some((pid) => entry.persons.has(pid));
        return hay[FIELD_OF_LAYER[layer]].includes(w);
      });
      if (first < 0) {
        missing = true;
        break;
      }
      worst = Math.max(worst, first);
    }
    if (missing) continue;
    const layer = LAYERS[worst];
    let field = FIELD_OF_LAYER[layer] ?? null;
    let marks = [];
    if (TEXT_LAYERS.includes(layer)) {
      marks = wanted.flatMap((w) => positions(hay[field], w)).sort((a, b) => a.at - b.at);
    } else if (layer === 'persons') {
      field = 'text';
      const ids = termIds.flat().filter((pid) => entry.persons.has(pid));
      marks = formPositions(source, entry, ids, loose);
    }
    out[layer].push({ record: entry.record, layer, field, marks, count: marks.length });
  }
  return out;
}

const escapeHtml = (text) =>
  text.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

/* 命中處的前後文，範圍內的每一處都上 <mark>，回傳 { html, shown }。取的是原文；折合是等長的
   逐字對照，座標通用。 */
export function snippetHtml(text, marks, context = 40) {
  if (!text || !marks.length) return null;
  let shown = 0;
  const first = marks[0];
  const from = Math.max(0, first.at - context);
  const to = Math.min(text.length, first.at + first.length + context * 2);
  let html = from > 0 ? '⋯⋯' : '';
  let cut = from;
  for (const m of marks) {
    if (m.at < cut || m.at + m.length > to) continue;
    html += `${escapeHtml(text.slice(cut, m.at))}<mark>${escapeHtml(text.slice(m.at, m.at + m.length))}</mark>`;
    cut = m.at + m.length;
    shown += 1;
  }
  html += escapeHtml(text.slice(cut, to)) + (to < text.length ? '⋯⋯' : '');
  return { html, shown };
}

/* 結果整理成畫面要的形狀。sources：[{ id, label, hrefOf(record), contextOf(record) }]，
   results：{ 來源 id: searchSource 的回傳 }。來源依 sources 的次序，空的層與空的來源不列。 */
export function resultGroups(sources, results) {
  return sources
    .filter((s) => results[s.id])
    .map((s) => {
      const layers = LAYERS.map((layer) => ({
        layer,
        label: LAYER_LABEL[layer],
        rows: results[s.id][layer].map((hit) => {
          const snippet = hit.field ? snippetHtml(hit.record[hit.field] ?? '', hit.marks) : null;
          return {
            id: hit.record.id,
            href: s.hrefOf(hit.record),
            title: hit.record.title,
            context: (s.contextOf?.(hit.record) ?? []).filter(Boolean),
            snippetHtml: snippet?.html ?? null,
            more: snippet ? Math.max(0, hit.count - snippet.shown) : 0,
          };
        }),
      })).filter((l) => l.rows.length);
      return {
        id: s.id,
        label: s.label,
        total: layers.reduce((n, l) => n + l.rows.length, 0),
        layers,
      };
    });
}

/* 來源的載入與準備：每個來源只載一次，勾到才載。load(id) 回傳語料（Promise）。 */
export function createSourceCache(load) {
  const ready = new Map();
  return {
    peek: (id) => ready.get(id)?.value ?? null,
    ensure(id, onProgress) {
      if (!ready.has(id)) {
        const slot = { value: null };
        slot.promise = load(id, onProgress).then(
          (corpus) => (slot.value = prepareSource(id, corpus)),
        );
        ready.set(id, slot);
      }
      return ready.get(id).promise;
    },
  };
}
