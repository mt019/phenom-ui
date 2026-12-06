import assert from 'node:assert/strict';
import test from 'node:test';
import {
  prepareSource,
  prepareSuggest,
  resultGroups,
  searchSource,
  snippetHtml,
  splitTerms,
  suggest,
  percentOf,
  readJsonWithProgress,
} from '../packages/vue/src/search/index.js';

const corpus = {
  variants: { 爲: '為' },
  persons: {
    P1: { name: '朱家驊', forms: ['朱家驊', '騮先', '朱騮先', '朱部長'] },
    P2: { name: '傅斯年', forms: ['傅斯年', '孟真'] },
  },
  records: [
    { id: 'a', title: '傅斯年致朱家驊', text: '騮先吾兄：教育事。', parties: ['P2', 'P1'], persons: ['P1'] },
    { id: 'b', title: '傅斯年致胡適', text: '朱部長爲教育事來函。', notes: '編按：騮先即朱家驊。', holding: '301-01-09', parties: ['P2'], persons: ['P1'] },
  ],
};

test('分層：稱呼等於人物任一形式才進收發人、提及人物層；子字串落正文層', () => {
  const src = prepareSource('letter', corpus);
  const r = searchSource(src, { terms: ['騮先'] });
  assert.deepEqual(r.parties.map((h) => h.record.id), ['a']);
  assert.deepEqual(r.persons.map((h) => h.record.id), ['b']);
  assert.match(snippetHtml(corpus.records[1].text, r.persons[0].marks).html, /<mark>朱部長<\/mark>/);
  assert.deepEqual(searchSource(src, { terms: ['部長'] }).body.map((h) => h.record.id), ['b']);
});

test('多詞且，歸各詞最前命中層裡最後一層；異體字折合；人物模式；典藏號層', () => {
  const src = prepareSource('letter', corpus);
  assert.deepEqual(searchSource(src, { terms: splitTerms('騮先 為') }).body.map((h) => h.record.id), ['b']);
  assert.equal(searchSource(src, { terms: ['為'], glyph: 'strict' }).body.length, 0);
  const p = searchSource(src, { person: 'P1' });
  assert.deepEqual([p.parties.length, p.persons.length], [1, 1]);
  const g = resultGroups([{ id: 'letter', label: '函電', hrefOf: (r) => `#${r.id}` }], {
    letter: searchSource(src, { terms: ['301-01'] }),
  });
  assert.deepEqual(g[0].layers.map((l) => l.layer), ['holding']);
});

test('下拉預覽：每組至多 limit 筆，別名可比，末列為全文檢索', () => {
  const prepared = prepareSuggest(
    [
      { kind: 'person', label: '人物', items: [{ label: '朱家驊', keys: ['朱家驊', '騮先'], to: '/p/1' }] },
      { kind: 'title', label: '篇名', items: Array.from({ length: 8 }, (_, i) => ({ label: `騮先文${i}`, keys: [`騮先文${i}`], to: `/t/${i}` })) },
    ],
    { 爲: '為' },
  );
  const out = suggest('騮先', prepared, { limit: 5, full: { label: (q) => `在全部文稿中檢索「${q}」`, to: (q) => `/search?q=${q}` } });
  assert.equal(out.filter((o) => o.kind === 'title').length, 5);
  assert.equal(out[0].label, '朱家驊');
  assert.equal(out.at(-1).full, true);
  assert.equal(suggest('  ', prepared).length, 0);
});

test('載入進度與跳脫', async () => {
  assert.equal(percentOf(100, 100), 99);
  assert.equal(percentOf(1, 0), null);
  const body = JSON.stringify({ records: [] });
  assert.deepEqual(await readJsonWithProgress(new Response(body)), { records: [] });
  assert.equal(snippetHtml('a<b>c', [{ at: 2, length: 1 }]).html, 'a&lt;<mark>b</mark>&gt;c');
});
