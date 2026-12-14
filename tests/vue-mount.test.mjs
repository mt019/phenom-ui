import assert from 'node:assert/strict';
import test from 'node:test';

/*
 * ui-vue 0.4 新補三件的客戶端掛載。DOM 由 happy-dom 提供，必須在 import vue 之前設好全域：
 * runtime-dom 在模組載入時就讀 document。監聽器的計數照 packages/vue-demo/tests/browser.mjs
 * 的做法攔 add／removeEventListener，只記掛在 document 與 window 上的，卸載之後必須歸零。
 * happy-dom 的 window 與 document 不經由 win.EventTarget.prototype 取這兩個方法，所以改包
 * 這兩個實例。
 */
await import('./helpers/vue-sfc-register.mjs');
const { Window } = await import('happy-dom');
const win = new Window({ url: 'http://localhost/', width: 1280, height: 800 });
for (const key of ['window', 'document', 'navigator', 'history', 'location', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'Event', 'KeyboardEvent', 'MouseEvent', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'MutationObserver', 'ResizeObserver', 'HTMLInputElement', 'HTMLButtonElement', 'DocumentFragment', 'CustomEvent', 'FocusEvent', 'PointerEvent', 'NodeFilter', 'HTMLElement', 'DOMRect', 'AbortController']) {
  if (!(key in win) && key !== 'window') continue;
  Object.defineProperty(globalThis, key, { value: key === 'window' ? win : win[key], configurable: true, writable: true });
}
const live = [];
const captureOf = (opts) => (typeof opts === 'boolean' ? opts : !!opts?.capture);
for (const target of [win, win.document]) {
  const add = target.addEventListener.bind(target), remove = target.removeEventListener.bind(target);
  target.addEventListener = (type, fn, opts) => {
    live.push({ target, type, fn, capture: captureOf(opts) });
    return add(type, fn, opts);
  };
  target.removeEventListener = (type, fn, opts) => {
    const i = live.findIndex((r) => r.target === target && r.type === type && r.fn === fn && r.capture === captureOf(opts));
    if (i >= 0) live.splice(i, 1);
    return remove(type, fn, opts);
  };
}
// 計數器本身要先證明看得到東西，否則歸零的斷言什麼都沒驗到。
{
  const probe = () => {};
  document.addEventListener('keydown', probe);
  window.addEventListener('scroll', probe, true);
  assert.equal(live.length, 2);
  document.removeEventListener('keydown', probe);
  window.removeEventListener('scroll', probe, true);
  assert.equal(live.length, 0);
}

const src = new URL('../packages/vue/src/components/reading/', import.meta.url);
const load = async (name) => (await import(new URL(name, src).href)).default;
const { createApp, h, nextTick } = await import('vue');
const { createMemoryHistory, createRouter } = await import('vue-router');

async function mount(component, props, slots) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] });
  const app = createApp({ render: () => h(component, props, slots) });
  app.use(router);
  await router.push('/');
  await router.isReady();
  app.mount(el);
  await nextTick();
  return { el, app, unmount: () => { app.unmount(); el.remove(); } };
}
const settle = async () => { await nextTick(); await new Promise((r) => setTimeout(r, 0)); await nextTick(); };

const items = [
  { id: 'a1', title: '總理遺教', href: '/p/a1', group: '第一部', subgroup: '甲', lead: 3 },
  { id: 'a2', title: '教育方針', href: '/p/a2', group: '第一部', subgroup: '甲', lead: 9 },
  { id: 'b1', title: '邊疆教育', href: '/p/b1', group: '第二部', lead: 40 },
];

test('BookTree：選篇、搜尋、收合部次，卸載後不留監聽器', async () => {
  const BookTree = await load('BookTree.vue');
  const picked = [];
  const view = await mount(BookTree, { items, activeId: 'a1', onSelect: (id) => picked.push(id) });
  const leaves = view.el.querySelectorAll('li button');
  assert.equal(leaves.length, 3);
  leaves[2].click();
  assert.deepEqual(picked, ['b1'], 'onSelect 收到該篇的 id');

  const input = view.el.querySelector('input[type="search"]');
  input.value = '教育';
  input.dispatchEvent(new win.Event('input'));
  await settle();
  assert.match(view.el.textContent, /2 篇符合/);
  assert.equal(view.el.querySelectorAll('section').length, 0, '搜尋時不顯示分組');
  input.value = '  ';
  input.dispatchEvent(new win.Event('input'));
  await settle();

  const head = view.el.querySelector('section button');
  head.click();
  await settle();
  assert.equal(head.getAttribute('aria-expanded'), 'false');
  assert.equal(view.el.querySelectorAll('section')[0].querySelectorAll('li').length, 0);
  head.click();
  await settle();
  assert.equal(view.el.querySelectorAll('section')[0].querySelectorAll('li').length, 2);

  view.unmount();
  assert.equal(live.length, 0, JSON.stringify(live.map((r) => r.type)));
});

test('HoverCard：聚焦即開、Esc 關閉、同時只開一張，卸載後監聽器歸零', async () => {
  const HoverCard = await load('HoverCard.vue');
  const Pair = {
    render: () => h('p', [
      h(HoverCard, { label: '甲', card: h('b', { class: 'card-a' }, '甲卡') }, { default: () => '甲' }),
      '，',
      h(HoverCard, { label: '乙' }, { default: () => '乙', card: () => h('b', { class: 'card-b' }, '乙卡') }),
    ]),
  };
  const view = await mount(Pair);
  const [a, b] = view.el.querySelectorAll('[role="button"]');
  a.dispatchEvent(new win.FocusEvent('focus'));
  await settle();
  assert.equal(a.getAttribute('aria-expanded'), 'true');
  const card = document.body.querySelector('[role="tooltip"]');
  assert.ok(card?.querySelector('.card-a'), '卡片 Teleport 到 body');
  assert.equal(a.getAttribute('aria-describedby'), card.id);
  assert.equal(live.length, 4, '開啟時掛 keydown、pointerdown、scroll、resize');

  document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape' }));
  await settle();
  assert.equal(a.getAttribute('aria-expanded'), 'false');
  assert.equal(document.body.querySelector('[role="tooltip"]'), null);
  assert.equal(live.length, 0, '關閉後監聽器歸零');

  a.click();
  await settle();
  b.click();
  await settle();
  assert.equal(a.getAttribute('aria-expanded'), 'false', '開乙卡時關掉甲卡');
  assert.ok(document.body.querySelector('.card-b'));
  assert.equal(document.body.querySelectorAll('[role="tooltip"]').length, 1);

  view.unmount();
  await settle();
  assert.equal(document.body.querySelector('[role="tooltip"]'), null, '卸載時卡片一併移除');
  assert.equal(live.length, 0, JSON.stringify(live.map((r) => r.type)));
});

test('Math：區塊公式掛載為 div，行內為 span', async () => {
  const MathComponent = await load('Math.vue');
  const view = await mount({ render: () => [h(MathComponent, { tex: 'a+b', display: true }), h(MathComponent, { tex: 'c' })] });
  assert.ok(view.el.querySelector('div > .katex-display'));
  assert.ok(view.el.querySelector('span > .katex'));
  view.unmount();
  assert.equal(live.length, 0);
});

test('RailBrand：掛載後目前頁帶 aria-current，換到帶 query 的分頁即移除', async () => {
  const RailBrand = (await import(new URL('../packages/vue/src/components/RailBrand.vue', import.meta.url).href)).default;
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] });
  const app = createApp({ render: () => h(RailBrand, { title: '站名', to: '/g' }) });
  app.use(router);
  await router.push('/g');
  await router.isReady();
  const host = document.createElement('div');
  document.body.append(host);
  app.mount(host);
  await nextTick();
  assert.equal(host.querySelector('a').getAttribute('aria-current'), 'page');
  await router.push('/g?tab=texts');
  await nextTick();
  assert.equal(host.querySelector('a').getAttribute('aria-current'), null);
  app.unmount();
  host.remove();
});

test('PageIdentity：眉標連結掛載在路徑相同的分頁上不帶 aria-current，點擊走 router', async () => {
  const PageIdentity = (await import(new URL('../packages/vue/src/components/reading/PageIdentity.vue', import.meta.url).href)).default;
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] });
  const app = createApp({ render: () => h(PageIdentity, { eyebrow: 'GU ZHUN', eyebrowBack: { href: '/g', label: '顧準研究室' } }) });
  app.use(router);
  await router.push('/g?tab=works');
  await router.isReady();
  const host = document.createElement('div');
  document.body.append(host);
  app.mount(host);
  await nextTick();
  const a = host.querySelector('a');
  assert.equal(a.getAttribute('href'), '/g');
  assert.equal(a.getAttribute('aria-current'), null);
  a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
  await new Promise((resolve) => setTimeout(resolve, 20));
  await nextTick();
  assert.equal(router.currentRoute.value.fullPath, '/g');
  app.unmount();
  host.remove();
});

test('SiteHeader：預設吸頂、字級在外觀選單內、sticky=false 維持舊行為', async () => {
  const SiteHeader = await load('SiteHeader.vue');
  const scales = [];
  const view = await mount(SiteHeader, { back: { href: '/', label: '' }, scale: 1, onScaleChange: (v) => scales.push(v) });
  const root = view.el.firstElementChild;
  assert.ok(root.classList.contains('phenom-site-header--sticky'), '預設帶吸頂 class');
  assert.match(root.className, /(^|\s)lg:sticky/);
  assert.match(root.firstElementChild.className, /\bh-12\b/);
  assert.match(root.className, /(^|\s)bg-paper(\s|$)/, '頂列底色為實色紙底');
  assert.doesNotMatch(root.className, /backdrop-blur|bg-paper\//, '不用半透明加模糊');
  assert.equal(view.el.querySelectorAll('[aria-label="Font size"]').length, 0, '頂列本身不再單獨畫字級');
  [...view.el.querySelectorAll('button')].find((b) => /外觀/.test(b.textContent)).click();
  await settle();
  await new Promise((r) => setTimeout(r, 120));
  const menu = document.body.querySelector('[role="dialog"][aria-label="外觀"]');
  assert.ok(menu, '外觀選單開啟');
  assert.equal(document.body.querySelector('[role="menu"]'), null, '內容是按鈕組，不標 role=menu');
  assert.match(menu.textContent, /字級/);
  menu.querySelector('[aria-label="Larger text"]').click();
  assert.equal(scales.length, 1);
  view.unmount();
  await settle();

  // 標題捲出後頂列顯示篇名、外觀鈕淡出；currentTitle 覆寫
  const main = document.createElement('main');
  main.innerHTML = '<h1>第三篇　某某</h1>';
  document.body.append(main);
  let bottom = 300;
  main.firstChild.getBoundingClientRect = () => ({ left: 120, right: 720, width: 600, top: bottom - 40, bottom, height: 40 });
  const titled = await mount(SiteHeader, {});
  const tspan = () => titled.el.querySelector('span[aria-hidden="true"]');
  const appear = () => [...titled.el.querySelectorAll('button')].find((b) => /外觀/.test(b.textContent)).closest('[class*="transition-opacity"]');
  assert.match(tspan().className, /opacity-0/, '標題在視窗內時篇名隱藏');
  assert.doesNotMatch(appear().className, /opacity-0/);
  bottom = 10;
  window.dispatchEvent(new win.Event('scroll'));
  await new Promise((r) => setTimeout(r, 50));
  await nextTick();
  assert.match(tspan().className, /opacity-100/, 'h1 捲出後篇名出現');
  assert.equal(tspan().textContent, '第三篇　某某');
  assert.match(tspan().className, /(^|\s)max-lg:hidden(\s|$)/, '手機寬度不顯示篇名');
  assert.match(appear().className, /opacity-0/);
  assert.equal(appear().getAttribute('aria-hidden'), 'true');
  titled.unmount();
  const over = await mount(SiteHeader, { currentTitle: '覆寫篇名' });
  window.dispatchEvent(new win.Event('scroll'));
  await new Promise((r) => setTimeout(r, 50));
  await nextTick();
  assert.equal(over.el.querySelector('span[aria-hidden="true"]').textContent, '覆寫篇名');
  over.unmount();
  main.remove();
  await settle();

  const plain = await mount(SiteHeader, { sticky: false });
  const r2 = plain.el.firstElementChild;
  assert.ok(!r2.classList.contains('phenom-site-header--sticky'));
  assert.doesNotMatch(r2.className, /(^|\s)lg:sticky/);
  assert.match(r2.className, /max-lg:sticky/);
  plain.unmount();
  await settle();
  assert.equal(live.length, 0, JSON.stringify(live.map((r) => r.type)));
});

const lib = new URL('../packages/vue/src/', import.meta.url);
const loadLib = (name) => import(new URL(name, lib).href);

test('shellPadding：三個內距常數與 React 版 shellPadding.js 逐字一致', async () => {
  const vue = await loadLib('composables/shellPadding.ts');
  const react = await import(new URL('../src/components/shellPadding.js', import.meta.url).href);
  for (const key of ['SHELL_PAD_X', 'SHELL_PAD_X_RAIL', 'SHELL_PAD_X_TIGHT']) {
    assert.equal(vue[key], react[key]);
  }
});

test('useStickyTop：掛載後量高寫進 CSS 變數，卸載後停止觀察', async () => {
  const { useStickyTop } = await loadLib('composables/sticky.ts');
  const { ref } = await import('vue');
  let observed = 0, disconnected = 0, fire;
  globalThis.ResizeObserver = class { constructor(fn) { fire = fn; } observe() { observed++; } disconnect() { disconnected++; } };
  const bar = document.createElement('div');
  bar.getBoundingClientRect = () => ({ height: 48.4, top: 0 });
  document.body.appendChild(bar);
  let height;
  const view = await mount({ setup() { height = useStickyTop(ref(bar)); return () => null; } });
  assert.equal(height.value, 48);
  assert.equal(document.documentElement.style.getPropertyValue('--lab-sticky-top'), '48px');
  assert.equal(observed, 1);
  bar.getBoundingClientRect = () => ({ height: 60, top: 0 });
  fire();
  assert.equal(height.value, 60);
  view.unmount();
  bar.remove();
  assert.equal(disconnected, 1);
});

test('useStuckToTop：貼齊位置時為 true，卸載後監聽器歸零', async () => {
  const { useStuckToTop } = await loadLib('composables/sticky.ts');
  const { ref } = await import('vue');
  const bar = document.createElement('div');
  bar.style.top = '10px';
  bar.getBoundingClientRect = () => ({ top: 10, height: 20 });
  document.body.appendChild(bar);
  const before = live.length;
  let stuck;
  const view = await mount({ setup() { stuck = useStuckToTop(ref(bar)); return () => null; } });
  assert.equal(stuck.value, true);
  assert.ok(live.length > before);
  view.unmount();
  bar.remove();
  assert.equal(live.length, before);
});

test('SeoHead：依路由與 page 改寫 title、canonical、JSON-LD，不輸出 DOM', async () => {
  const { SeoHead } = await loadLib('index.ts');
  const view = await mount(SeoHead, {
    page: { title: '測試頁', description: '說明', type: 'Article', keywords: 'a,b' },
    site: { url: 'https://example.test/', name: '測試站' },
  });
  await settle();
  assert.equal(document.title, '測試頁');
  assert.equal(document.head.querySelector('link[rel="canonical"]').getAttribute('href'), 'https://example.test/');
  assert.equal(document.head.querySelector('meta[name="keywords"]').getAttribute('content'), 'a,b');
  const graph = JSON.parse(document.head.querySelector('script[data-seo-schema]').textContent)['@graph'];
  assert.deepEqual(graph.map((n) => n['@type']), ['Organization', 'WebSite', 'Article', 'BreadcrumbList']);
  view.unmount();
});

test('SegmentedControl：點選與方向鍵、再按已選項不發事件、卸載後監聽器歸零', async () => {
  const Seg = await load('SegmentedControl.vue');
  const picked = [];
  const before = live.length;
  const view = await mount(Seg, {
    modelValue: 'a',
    ariaLabel: '範圍',
    options: [{ value: 'a', label: '甲' }, { value: 'b', label: '乙' }, { value: 'c', label: '丙' }],
    'onUpdate:modelValue': (v) => picked.push(v),
  });
  const items = [...view.el.querySelectorAll('button')];
  assert.equal(items.length, 3);
  assert.equal(view.el.querySelector('[aria-label="範圍"]') !== null, true);
  items[0].click();
  await settle();
  assert.deepEqual(picked, [], '再按已選的那一項不發事件');
  items[1].click();
  await settle();
  assert.deepEqual(picked, ['b']);
  // 方向鍵：焦點移到下一項（roving focus）。
  items[0].focus();
  items[0].dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  await settle();
  assert.equal(document.activeElement, items[1], '右鍵把焦點移到下一項');
  view.unmount();
  assert.equal(live.length, before, '卸載後監聽器歸零');
});

test('MenuButton：點按鈕開、面板放在 body 底下、Esc 關閉並把焦點還給按鈕', async () => {
  const Menu = await load('MenuButton.vue');
  const view = await mount(Menu, { label: '匯出' }, { default: () => h('button', { id: 'inside' }, '內容') });
  const trigger = view.el.querySelector('button');
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  trigger.focus();
  trigger.click();
  await settle();
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  const inside = document.getElementById('inside');
  assert.ok(inside, '面板內容出現');
  assert.equal(view.el.contains(inside), false, '面板經 Portal 放在掛載點之外');
  assert.equal(inside.closest('[role="dialog"]')?.getAttribute('aria-label'), '匯出');
  document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await settle();
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(document.getElementById('inside'), null, '收合後面板移除');
  assert.equal(document.activeElement, trigger, '焦點回到按鈕');
  view.unmount();
});
