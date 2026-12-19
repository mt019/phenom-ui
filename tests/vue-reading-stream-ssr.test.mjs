import assert from 'node:assert/strict';
import test from 'node:test';

/*
 * ReadingStream、BookTree（defaultExpanded）、RunningHead（live）的伺服器端渲染。本檔不載入 DOM：
 * 元件在 setup 或渲染時摸到 document、window、IntersectionObserver，這裡就會拋錯。
 */
await import('./helpers/vue-sfc-register.mjs');
const src = new URL('../packages/vue/src/components/reading/', import.meta.url);
const load = async (name) => (await import(new URL(name, src).href)).default;
const { createSSRApp, h } = await import('vue');
const { renderToString } = await import('vue/server-renderer');
const { createMemoryHistory, createRouter } = await import('vue-router');
const { useSegmentLoader } = await import('../packages/vue/src/composables/useSegmentLoader.ts');

async function render(component, props = {}, slots) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] });
  const app = createSSRApp({ render: () => h(component, props, slots) });
  app.use(router);
  await router.push('/');
  await router.isReady();
  return renderToString(app);
}

const items = [
  { id: 'g1', label: 'Gesetz', group: 'G', href: '/g1' },
  { id: 'g2', label: 'Gewalt', group: 'G', href: '/g2' },
  { id: 'g3', label: 'Gnade', group: 'G', href: '/g3' },
  { id: 'r1', label: 'Recht', group: 'R', href: '/r1' },
  { id: 'r2', label: 'Rechtsstaat', group: 'R', href: '/r2' },
  { id: 'z1', label: 'Zweck', group: 'Z', href: '/z1' },
];
const bodies = {
  G: { g1: { text: '法律之全文' }, g2: { text: '暴力之全文' }, g3: { text: '恩赦之全文' } },
  R: { r1: { text: '權利之全文' }, r2: { text: '法治國之全文' } },
  Z: { z1: { text: '目的之全文' } },
};
const slots = { item: ({ item, data }) => h('div', { class: 'body' }, [h('h2', item.label), String(data.text)]) };
let loaded = 0;
const base = {
  items,
  loadSegment: async (key) => {
    loaded += 1;
    return bodies[key];
  },
  peekSegment: (key) => bodies[key] ?? null,
};

test('ReadingStream 伺服器端：初始項目與前後項目輸出完整內容，其餘群組只有標題與估高佔位，不發請求', async () => {
  const ReadingStream = await load('ReadingStream.vue');
  const html = await render(ReadingStream, { ...base, initialId: 'r1', ssr: { before: 1, after: 1 } }, slots);
  assert.equal(loaded, 0, '伺服器端只讀 peek，不呼叫 loadSegment');
  assert.match(html, /權利之全文/, '初始項目完整內容');
  assert.match(html, /法治國之全文/, '後一項完整內容');
  assert.match(html, /恩赦之全文/, '前一項（跨群組）完整內容');
  assert.doesNotMatch(html, /暴力之全文/, '範圍外的項目不輸出內容');
  // 前一項所在的 G 群組一併展開：範圍外的 g1 與 g2 是骨架，標題帶單頁連結
  assert.match(html, /<a href="\/g1"[^>]*>Gesetz<\/a>/, '骨架標題帶連結');
  assert.match(html, /aria-busy="true"/, '骨架標示 aria-busy');
  // Z 群組未展開：只有標題與佔位
  assert.match(html, /data-stream-group[^>]*>Z</, '群組標題照常輸出');
  assert.match(html, /data-stream-group-placeholder="Z"[^>]*style="height:600px;?"/, '佔位高度為估高加總');
  assert.doesNotMatch(html, /目的之全文/);
  assert.match(html, /id="r1"[^>]*data-stream-item|data-stream-item[^>]*id="r1"/, '項目外層帶 item.id');
  const again = await render(ReadingStream, { ...base, initialId: 'r1', ssr: { before: 1, after: 1 } }, slots);
  assert.equal(again, html, '同樣的 props 輸出同一份 HTML（水合一致）');
});

test('ReadingStream 伺服器端：ssr.window 時展開的群組只逐項輸出範圍內項目，其餘連續項目合成估高佔位', async () => {
  const ReadingStream = await load('ReadingStream.vue');
  const html = await render(ReadingStream, { ...base, initialId: 'g3', ssr: { before: 0, after: 0, window: true } }, slots);
  assert.match(html, /恩赦之全文/, '範圍內項目完整內容');
  assert.doesNotMatch(html, /id="g1"|id="g2"/, '範圍外項目不逐項輸出');
  assert.doesNotMatch(html, /Gesetz|Gewalt/, '範圍外項目的骨架也不輸出');
  assert.match(html, /data-stream-gap[^>]*style="height:1200px;?"/, '連續兩項合成一個佔位，高度為估高加總');
  const again = await render(ReadingStream, { ...base, initialId: 'g3', ssr: { before: 0, after: 0, window: true } }, slots);
  assert.equal(again, html, '水合一致');
});

test('ReadingStream 伺服器端：ssr.groups 為 all 時展開全部群組；estimate 決定佔位高度', async () => {
  const ReadingStream = await load('ReadingStream.vue');
  const all = await render(ReadingStream, { ...base, ssr: { before: 0, after: 0, groups: 'all' } }, slots);
  assert.doesNotMatch(all, /data-stream-group-placeholder/);
  const est = await render(ReadingStream, { ...base, estimate: (it) => (it.id === 'z1' ? 321 : 100) }, slots);
  assert.match(est, /data-stream-group-placeholder="Z"[^>]*height:321px/);
});

test('ReadingStream 伺服器端：items 為空時輸出 empty slot', async () => {
  const ReadingStream = await load('ReadingStream.vue');
  const html = await render(ReadingStream, { ...base, items: [] }, { empty: () => h('p', '沒有項目') });
  assert.match(html, /沒有項目/);
});

test('useSegmentLoader：peek 同步命中不發請求；去重；失敗轉 error 並可 retry', async () => {
  let calls = 0;
  let fail = true;
  const errors = [];
  const loader = useSegmentLoader({
    load: async (key) => {
      calls += 1;
      if (fail) throw new Error('boom');
      return { key };
    },
    peek: (key) => (key === 'warm' ? { warm: true } : null),
    onError: (key, e) => errors.push([key, e.message]),
  });
  assert.equal(loader.hydrate('warm'), true);
  assert.equal(loader.state('warm'), 'ready');
  await loader.request('warm');
  assert.equal(calls, 0);
  const a = loader.request('cold');
  const b = loader.request('cold');
  assert.equal(loader.state('cold'), 'loading');
  await Promise.all([a, b]);
  assert.equal(calls, 1, '同一段同時只發一次');
  assert.equal(loader.state('cold'), 'error');
  assert.deepEqual(errors, [['cold', 'boom']]);
  await loader.request('cold');
  assert.equal(calls, 1, '失敗後 request 不自動重發');
  fail = false;
  await loader.retry('cold');
  assert.equal(loader.state('cold'), 'ready');
  assert.deepEqual(loader.data.value.get('cold'), { key: 'cold' });
  await loader.reload('cold');
  assert.equal(calls, 3, 'reload 丟棄結果重新請求');
});

test('BookTree：defaultExpanded 為 active 時只輸出目前群組的葉子', async () => {
  const BookTree = await load('BookTree.vue');
  const tree = [
    { id: 'a1', title: '總理遺教', href: '/p/a1', group: '第一部' },
    { id: 'a2', title: '教育方針', href: '/p/a2', group: '第一部' },
    { id: 'b1', title: '邊疆教育', href: '/p/b1', group: '第二部' },
  ];
  const all = await render(BookTree, { items: tree, activeId: 'a1' });
  assert.match(all, /邊疆教育/, '預設 all 全部展開');
  const only = await render(BookTree, { items: tree, activeId: 'b1', defaultExpanded: 'active' });
  assert.match(only, /邊疆教育/);
  assert.doesNotMatch(only, /總理遺教/, '其他群組不輸出葉子');
  assert.match(only, /aria-expanded="false"/);
  const named = await render(BookTree, { items: tree, defaultExpanded: ['第一部'] });
  assert.match(named, /總理遺教/);
  assert.doesNotMatch(named, /邊疆教育/);
});

test('RunningHead：預設不是 live region，傳 live 才是 role="status"', async () => {
  const RunningHead = await load('RunningHead.vue');
  const quiet = await render(RunningHead, { items: [{ label: 'G' }, { label: 'Gesetz' }] });
  assert.doesNotMatch(quiet, /role="status"/);
  assert.match(quiet, /role="group"/);
  const live = await render(RunningHead, { items: [{ label: 'G' }], live: true });
  assert.match(live, /role="status"/);
});
