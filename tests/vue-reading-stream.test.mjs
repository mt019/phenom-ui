import assert from 'node:assert/strict';
import test from 'node:test';

/*
 * ReadingStream 的客戶端行為。DOM 由 happy-dom 提供；happy-dom 沒有版面，所以：
 * - IntersectionObserver 換成可手動觸發的假物件（FakeIO），測試自己決定哪些元素進入、離開；
 * - getBoundingClientRect 依元素在文件中的順序累加高度（骨架 200、完整 1000、群組佔位取 style.height）
 *   減去 scrollY；
 * - window.scrollTo／scrollBy 改成記錄並更新 scrollY。
 * 捲動補償與「捲到某項」的斷言都是對這套模擬版面算出的數字。
 */
await import('./helpers/vue-sfc-register.mjs');
const { Window } = await import('happy-dom');
const win = new Window({ url: 'http://localhost/', width: 1280, height: 800 });
for (const key of ['window', 'document', 'navigator', 'history', 'location', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'Event', 'KeyboardEvent', 'MouseEvent', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'MutationObserver', 'ResizeObserver', 'HTMLInputElement', 'HTMLButtonElement', 'DocumentFragment', 'CustomEvent', 'FocusEvent', 'PointerEvent', 'NodeFilter', 'DOMRect', 'AbortController']) {
  if (!(key in win) && key !== 'window') continue;
  Object.defineProperty(globalThis, key, { value: key === 'window' ? win : win[key], configurable: true, writable: true });
}

class FakeIO {
  static all = [];
  constructor(cb, opts) {
    this.cb = cb;
    this.opts = opts;
    this.targets = new Set();
    FakeIO.all.push(this);
  }
  observe(el) { this.targets.add(el); }
  unobserve(el) { this.targets.delete(el); }
  disconnect() { this.targets.clear(); this.dead = true; }
  fire(pairs) { this.cb(pairs.map(([target, isIntersecting]) => ({ target, isIntersecting }))); }
}
Object.defineProperty(globalThis, 'IntersectionObserver', { value: FakeIO, configurable: true, writable: true });
const live = () => FakeIO.all.filter((io) => !io.dead);
const lineObserver = () => live().filter((io) => io.opts.rootMargin.startsWith('-')).at(-1);
const nearObserver = () => live().filter((io) => io.opts.rootMargin === '150% 0px')[0];
const groupObserver = () => live().filter((io) => io.opts.rootMargin === '150% 0px')[1];

// 模擬捲動與版面
let scrollY = 0;
const scrollCalls = [];
const byCalls = [];
Object.defineProperty(win, 'scrollY', { get: () => scrollY, configurable: true });
win.scrollTo = (x, y) => { scrollCalls.push(y); scrollY = y; };
win.scrollBy = (x, y) => { byCalls.push(y); scrollY += y; };
Object.defineProperty(document.documentElement, 'scrollHeight', { get: () => 100000, configurable: true });
let reduce = false;
win.matchMedia = (q) => ({ matches: reduce && /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} });
win.Element.prototype.getBoundingClientRect = function rect() {
  const all = Array.from(document.querySelectorAll('[data-stream-item],[data-stream-group-placeholder]'));
  const i = all.indexOf(this);
  if (i < 0) return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
  const heightOf = (el) => (el.hasAttribute('data-stream-group-placeholder')
    ? parseInt(el.style.height, 10) || 0
    : el.hasAttribute('aria-busy') ? 200 : 1000);
  let top = -scrollY;
  for (let k = 0; k < i; k++) top += heightOf(all[k]);
  const height = heightOf(this);
  return { top, bottom: top + height, left: 0, right: 0, width: 0, height, x: 0, y: top };
};

// 監聽器計數：卸載後 window 上的 scroll、resize 必須歸零
const liveListeners = [];
{
  const add = win.addEventListener.bind(win), remove = win.removeEventListener.bind(win);
  win.addEventListener = (type, fn, opts) => { liveListeners.push([type, fn]); return add(type, fn, opts); };
  win.removeEventListener = (type, fn, opts) => {
    const i = liveListeners.findIndex(([t, f]) => t === type && f === fn);
    if (i >= 0) liveListeners.splice(i, 1);
    return remove(type, fn, opts);
  };
}

const src = new URL('../packages/vue/src/', import.meta.url);
const load = async (name) => (await import(new URL(name, src).href)).default;
const ReadingStream = await load('components/reading/ReadingStream.vue');
const { useActiveByLine } = await import(new URL('composables/useActiveByLine.ts', src).href);
const { useScrollAnchor } = await import(new URL('composables/useScrollAnchor.ts', src).href);
const { createApp, h, nextTick, ref, defineComponent } = await import('vue');
const { createMemoryHistory, createRouter } = await import('vue-router');

const settle = async (ms = 30) => { await nextTick(); await new Promise((r) => setTimeout(r, ms)); await nextTick(); await new Promise((r) => setTimeout(r, ms)); };
const items = [
  { id: 'i1', label: 'Eins', group: 'A', segment: 's1' },
  { id: 'i2', label: 'Zwei', group: 'A', segment: 's2' },
  { id: 'i3', label: 'Drei', group: 'A', segment: 's3' },
  { id: 'i4', label: 'Vier', group: 'B', segment: 's4' },
  { id: 'i5', label: 'Fünf', group: 'B', segment: 's5' },
];
const bodyOf = (id) => ({ [id]: { text: `${id} 全文` } });
const itemSlot = ({ item, data }) => h('div', { class: 'body' }, [h('h2', item.label), String(data.text)]);

const rawReplaceState = win.history.replaceState.bind(win.history);
function resetPage() {
  document.body.innerHTML = '';
  rawReplaceState(null, '', '/');
}
function mountStream(props, { slots = { item: itemSlot }, listeners = {} } = {}) {
  resetPage();
  FakeIO.all.length = 0;
  scrollY = 0;
  scrollCalls.length = 0;
  byCalls.length = 0;
  const el = document.createElement('div');
  document.body.appendChild(el);
  const events = { active: [], loaded: [], errors: [], scan: [] };
  const vm = ref();
  const app = createApp({
    render: () => h(ReadingStream, {
      ref: vm,
      onActive: (item) => events.active.push(item?.id ?? null),
      onLoaded: (key) => events.loaded.push(key),
      onSegmentError: (key) => events.errors.push(key),
      onScan: (p) => events.scan.push(p),
      ...listeners,
      ...props,
    }, slots),
  });
  app.mount(el);
  return { el, app, vm, events, unmount: () => { app.unmount(); el.remove(); } };
}
const item = (el, id) => el.querySelector(`[data-stream-id="${id}"]`);

test('active 依視窗基準線切換：細帶 rootMargin 取自 line，帶子落在哪一項就是哪一項', async () => {
  const view = mountStream({
    items,
    loadSegment: async (k) => bodyOf(k),
    peekSegment: (k) => (k === 's1' ? bodyOf('i1') : null),
    initialId: null,
    ssr: { before: 0, after: 0, groups: 'all' },
  });
  await settle();
  const line = lineObserver();
  assert.ok(line, '掛載後建了量線的 observer');
  assert.equal(line.opts.rootMargin, '-120px 0px -678px 0px', '寬螢幕 line 為 120，細帶高 2px');
  assert.deepEqual([...line.targets].map((el) => el.getAttribute('data-stream-id')), ['i1', 'i2', 'i3', 'i4', 'i5']);
  line.fire([[item(view.el, 'i2'), true]]);
  assert.deepEqual(view.events.active, ['i2']);
  line.fire([[item(view.el, 'i2'), false], [item(view.el, 'i3'), true]]);
  assert.deepEqual(view.events.active, ['i2', 'i3']);
  line.fire([[item(view.el, 'i3'), true], [item(view.el, 'i4'), true]]);
  assert.equal(view.events.active.at(-1), 'i4', '帶子跨兩項時取文件中較後的一項');
  line.fire([[item(view.el, 'i3'), false], [item(view.el, 'i4'), false]]);
  assert.equal(view.events.active.at(-1), 'i4', '沒有任何項目在帶子上時維持原值');
  view.unmount();
});

test('line 可由呼叫端指定；useActiveByLine 的 hold 期間不更新，結束後補算', async () => {
  const view = mountStream({
    items,
    line: 77,
    loadSegment: async (k) => bodyOf(k),
    ssr: { before: 0, after: 0, groups: 'all' },
  });
  await settle();
  assert.equal(lineObserver().opts.rootMargin, '-77px 0px -721px 0px');
  view.unmount();

  const root = ref();
  let api;
  resetPage();
  const host = document.createElement('div');
  document.body.appendChild(host);
  FakeIO.all.length = 0;
  const app = createApp(defineComponent({
    setup() {
      api = useActiveByLine(root, { selector: '[data-x]', idAttr: 'data-x' });
      return () => h('div', { ref: root }, [h('p', { 'data-x': 'p' }), h('p', { 'data-x': 'q' })]);
    },
  }));
  app.mount(host);
  await settle();
  const io = lineObserver();
  const [p, q] = [...io.targets];
  api.hold(40);
  io.fire([[p, true]]);
  assert.equal(api.active.value, null, 'hold 期間不更新');
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(api.active.value, 'p', 'hold 結束後以當時在帶子上的項目補算');
  io.fire([[p, false], [q, true]]);
  assert.equal(api.active.value, 'q');
  app.unmount();
  assert.equal(io.dead, true, '卸載時 disconnect');
});

test('捲動補償：視窗上方的骨架換入完整內容後，視窗頂端那一項的位置不變', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const view = mountStream({
    items,
    loadSegment: async (k) => { await gate; return bodyOf(k === 's1' ? 'i1' : k); },
    peekSegment: (k) => (k === 's2' ? bodyOf('i2') : null),
    ssr: { around: 'i2', before: 0, after: 0 },
  });
  await settle();
  scrollY = 300;
  // i1 骨架 200、i2 完整 1000：scrollY 300 時 i1 已在視窗上方，i2 top 為 -100
  assert.equal(item(view.el, 'i2').getBoundingClientRect().top, -100);
  nearObserver().fire([[item(view.el, 'i1'), true]]);
  release();
  await settle(60);
  assert.ok(item(view.el, 'i1').textContent.includes('i1 全文'), 'i1 已換成完整內容');
  assert.deepEqual(byCalls, [800], 'i1 由 200 變 1000，視窗頂端的 i2 被推下 800，補捲 800');
  assert.equal(item(view.el, 'i2').getBoundingClientRect().top, -100, 'i2 回到原位');
  assert.deepEqual(view.events.loaded, ['s1']);
  view.unmount();
});

test('載入失敗：項目留在骨架並顯示重試鈕，不自動重發；按重試後換入內容', async () => {
  let calls = 0;
  const view = mountStream({
    items,
    loadSegment: async (k) => {
      calls += 1;
      if (calls === 1) throw new Error('offline');
      return bodyOf(k === 's3' ? 'i3' : k);
    },
    peekSegment: () => null,
    ssr: { around: 'i1', before: 0, after: 0 },
  });
  await settle();
  nearObserver().fire([[item(view.el, 'i3'), true]]);
  await settle();
  assert.deepEqual(view.events.errors, ['s3']);
  assert.equal(calls, 1);
  assert.match(item(view.el, 'i3').textContent, /載入失敗/);
  const button = item(view.el, 'i3').querySelector('button');
  assert.ok(button, '有重試鈕');
  nearObserver().fire([[item(view.el, 'i3'), true]]);
  await settle();
  assert.equal(calls, 1, '再次進入視窗附近也不自動重發');
  button.click();
  await settle();
  assert.equal(calls, 2);
  assert.ok(item(view.el, 'i3').textContent.includes('i3 全文'));
  assert.equal(item(view.el, 'i3').getAttribute('aria-busy'), null);
  view.unmount();
});

test('scrollTo：群組未展開時先展開、載入並換入，再校正位置；焦點移到標題；reduced-motion 下一步到位', async () => {
  reduce = true;
  const view = mountStream({
    items: items.map((it) => ({ ...it, segment: it.group })),
    loadSegment: async (k) => ({ i4: { text: 'i4 全文' }, i5: { text: 'i5 全文' } }),
    peekSegment: (k) => (k === 'A' ? { i1: { text: 'i1 全文' }, i2: { text: 'i2 全文' }, i3: { text: 'i3 全文' } } : null),
    ssr: { around: 'i1', before: 0, after: 0 },
  });
  await settle();
  assert.ok(view.el.querySelector('[data-stream-group-placeholder="B"]'), 'B 群組先是佔位');
  await view.vm.value.scrollTo('i5');
  await settle();
  assert.ok(!view.el.querySelector('[data-stream-group-placeholder]'), 'B 群組已展開');
  assert.ok(item(view.el, 'i5').textContent.includes('i5 全文'));
  // 版面：i1 完整 1000，i2、i3 骨架各 200（A 段已預載但只有 shown 的 i1 渲染完整），i4 骨架 200
  const expected = 1000 + 200 + 200 + 200;
  assert.equal(scrollCalls[0], expected, 'reduced-motion：第一次捲動就是目標位置，不經動畫的中間值');
  assert.equal(scrollY, expected);
  assert.equal(document.activeElement?.closest('[data-stream-id]')?.getAttribute('data-stream-id'), 'i5', '焦點在該項標題');
  assert.equal(view.events.active.at(-1), 'i5');
  reduce = false;
  view.unmount();
});

test('網址回寫：預設不寫；syncUrl 為 hash 時讀到的項目改變才節流寫入，且不新增歷史紀錄', async () => {
  const replaced = [];
  const pushed = [];
  const origReplace = win.history.replaceState.bind(win.history);
  const origPush = win.history.pushState.bind(win.history);
  win.history.replaceState = (s, t, url) => { replaced.push(url); return origReplace(s, t, url); };
  win.history.pushState = (s, t, url) => { pushed.push(url); return origPush(s, t, url); };
  const common = { items, loadSegment: async (k) => bodyOf(k), ssr: { before: 0, after: 0, groups: 'all' } };

  const off = mountStream(common);
  await settle();
  lineObserver().fire([[item(off.el, 'i2'), true]]);
  await new Promise((r) => setTimeout(r, 260));
  assert.deepEqual(replaced, [], '預設不回寫網址');
  off.unmount();

  const on = mountStream({ ...common, syncUrl: 'hash' });
  await settle();
  lineObserver().fire([[item(on.el, 'i2'), true]]);
  lineObserver().fire([[item(on.el, 'i2'), false], [item(on.el, 'i3'), true]]);
  await new Promise((r) => setTimeout(r, 260));
  assert.deepEqual(replaced, ['/#i3'], '連續換項只寫最後一個');
  assert.deepEqual(pushed, []);
  on.unmount();
  win.history.replaceState = origReplace;
  win.history.pushState = origPush;
});

test('scan 事件在 active 改變與捲動時每個影格一次；卸載後 window 上不留監聽器', async () => {
  const before = liveListeners.length;
  const view = mountStream({ items, loadSegment: async (k) => bodyOf(k), ssr: { before: 0, after: 0, groups: 'all' } });
  await settle();
  lineObserver().fire([[item(view.el, 'i2'), true]]);
  win.dispatchEvent(new win.Event('scroll'));
  win.dispatchEvent(new win.Event('scroll'));
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(view.events.scan.length, 1, '同一影格內多次觸發只發一次');
  assert.equal(view.events.scan[0].item.id, 'i2');
  assert.equal(view.events.scan[0].lineY, 120);
  view.unmount();
  assert.equal(liveListeners.length, before, '卸載後 scroll、resize 監聽器歸零');
});

test('useScrollAnchor.keep：以事後量到的位移補差，位移為零時不捲', async () => {
  resetPage();
  const host = document.createElement('div');
  document.body.appendChild(host);
  const grow = ref(false);
  let anchor;
  const root = ref();
  const app = createApp(defineComponent({
    setup() {
      anchor = useScrollAnchor(root);
      return () => h('div', { ref: root }, [
        h('p', { 'data-stream-item': '', 'data-stream-id': 'x', ...(grow.value ? {} : { 'aria-busy': 'true' }) }),
        h('p', { 'data-stream-item': '', 'data-stream-id': 'y' }),
      ]);
    },
  }));
  app.mount(host);
  scrollY = 250;
  byCalls.length = 0;
  await anchor.keep(() => { grow.value = true; });
  assert.deepEqual(byCalls, [800], 'x 由 200 變 1000，y 被推下 800');
  byCalls.length = 0;
  await anchor.keep(() => 0);
  assert.deepEqual(byCalls, [], '沒有位移就不補');
  app.unmount();
});

test('ArticleLayout：scanHeadings 預設掃正文標題，傳 false 時不掃', async () => {
  const ArticleLayout = await load('components/reading/ArticleLayout.vue');
  const count = async (props) => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] });
    const app = createApp({ render: () => h(ArticleLayout, { title: '題', ...props }, { default: () => [h('h2', { id: 'sec-1' }, '第一節'), h('h2', { id: 'sec-2' }, '第二節')] }) });
    app.use(router);
    await router.push('/');
    await router.isReady();
    app.mount(el);
    await settle();
    const n = (el.textContent.match(/第一節/g) ?? []).length;
    app.unmount();
    el.remove();
    return n;
  };
  assert.equal(await count({}), 2, '預設：正文一次、目次一次');
  assert.equal(await count({ scanHeadings: false }), 1, 'scanHeadings 為 false：沒有掃出來的目次');
  const given = await count({ scanHeadings: false, tocItems: [{ id: 'sec-1', text: '第一節', level: 2 }] });
  assert.equal(given, 2, '仍可由 tocItems 給目次');
});

test('BookTree：linkWithSelect 保留 href，一般點擊發 select，修飾鍵交給瀏覽器；activeId 變動自動展開所在群組', async () => {
  const BookTree = await load('components/reading/BookTree.vue');
  const tree = [
    { id: 'a1', title: '總理遺教', href: '/p/a1', group: '第一部' },
    { id: 'b1', title: '邊疆教育', href: '/p/b1', group: '第二部' },
  ];
  const el = document.createElement('div');
  document.body.appendChild(el);
  const picked = [];
  const activeId = ref('a1');
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] });
  const app = createApp({ render: () => h(BookTree, { items: tree, activeId: activeId.value, linkWithSelect: true, defaultExpanded: 'active', onSelect: (id) => picked.push(id) }) });
  app.use(router);
  await router.push('/');
  await router.isReady();
  app.mount(el);
  await settle();
  assert.equal(el.querySelectorAll('li a').length, 1, 'defaultExpanded 為 active：只有目前群組的葉子');
  assert.equal(el.querySelector('li a').getAttribute('href'), '/p/a1', '葉子是帶 href 的 <a>');
  const plain = new win.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
  el.querySelector('li a').dispatchEvent(plain);
  assert.deepEqual(picked, ['a1']);
  assert.equal(plain.defaultPrevented, true, '一般點擊攔下');
  const meta = new win.MouseEvent('click', { bubbles: true, cancelable: true, button: 0, metaKey: true });
  el.querySelector('li a').dispatchEvent(meta);
  assert.deepEqual(picked, ['a1'], '修飾鍵不發 select');
  assert.equal(meta.defaultPrevented, false);
  activeId.value = 'b1';
  await settle();
  assert.equal(el.querySelectorAll('li a').length, 2, 'activeId 移到第二部，該群組自動展開');
  app.unmount();
});

test('網址帶 hash 時掛載後捲到該項；resolveAnchor 轉換舊網址；初始就位不回寫網址', async () => {
  resetPage();
  win.history.replaceState(null, '', '/#old-2');
  const replaced = [];
  const origReplace = win.history.replaceState.bind(win.history);
  const view = (() => {
    FakeIO.all.length = 0;
    scrollY = 0;
    scrollCalls.length = 0;
    const el = document.createElement('div');
    document.body.appendChild(el);
    const app = createApp({
      render: () => h(ReadingStream, {
        items,
        loadSegment: async (k) => bodyOf(k),
        peekSegment: () => null,
        ssr: { before: 0, after: 0, groups: 'all' },
        syncUrl: 'hash',
        resolveAnchor: (raw) => (raw === 'old-2' ? 'i2' : raw),
      }, { item: itemSlot }),
    });
    app.mount(el);
    return { el, app };
  })();
  reduce = true;
  await settle(60);
  assert.equal(scrollCalls[0], 200, '舊網址 old-2 轉成 i2，i1 骨架高 200，捲到 200');
  win.history.replaceState = (s, t, url) => { replaced.push(url); return origReplace(s, t, url); };
  await new Promise((r) => setTimeout(r, 260));
  assert.deepEqual(replaced, [], '程式捲動期間與就位之後都不回寫');
  win.history.replaceState = origReplace;
  reduce = false;
  view.app.unmount();
});
