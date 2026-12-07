import assert from 'node:assert/strict';
import test from 'node:test';

/*
 * SiteHeader 的 search 槽放輸入框時，414–1023 寬主執行緒卡死（phenom-tax 2026-12-07 回報）。
 * 成因：量寬讀搜尋欄的 scrollWidth，收合（display:none）後歸零、展開後回到輸入框的固有寬度，
 * density 在 0 與 1 之間來回翻，每翻一次就再觸發量寬。happy-dom 沒有排版，這裡用 getter 重現
 * 同一個關係：搜尋欄的 scrollWidth 隨 data-header-density 變動。量寬收斂的判準是
 * 「同一個寬度連續量多次，density 不變」；掃 360–1100 寬，並限制事件數量上限。
 */
await import('./helpers/vue-sfc-register.mjs');
const { Window } = await import('happy-dom');
const win = new Window({ url: 'http://localhost/', width: 1280, height: 800 });
for (const key of ['window', 'document', 'navigator', 'history', 'location', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'Event', 'KeyboardEvent', 'MouseEvent', 'CustomEvent', 'MutationObserver', 'DocumentFragment', 'NodeFilter', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle']) {
  if (!(key in win) && key !== 'window') continue;
  Object.defineProperty(globalThis, key, { value: key === 'window' ? win : win[key], configurable: true, writable: true });
}
let rowWidth = 1280;
Object.defineProperty(win.HTMLElement.prototype, 'clientWidth', {
  configurable: true,
  get() { return this.classList?.contains('phenom-header-row') ? rowWidth : 0; },
});
// 搜尋欄的內容寬：展開時是輸入框固有寬度 320，收合時 display:none 讀到 0。
Object.defineProperty(win.HTMLElement.prototype, 'scrollWidth', {
  configurable: true,
  get() {
    if (!this.classList?.contains('max-w-xl')) return 0;
    const density = this.closest('[data-header-density]')?.getAttribute('data-header-density');
    return density === '0' ? 320 : 0;
  },
});
const { createApp, h, nextTick } = await import('vue');
const { createMemoryHistory, createRouter } = await import('vue-router');
const SiteHeader = (await import('../packages/vue/src/components/reading/SiteHeader.vue')).default;
const settle = async () => { await nextTick(); await new Promise((r) => setTimeout(r, 0)); await nextTick(); };

test('SiteHeader 搜尋槽：414–1023 寬量寬收斂，density 不來回翻', async () => {
  const events = [];
  window.addEventListener('phenom-header-change', (e) => events.push(e.detail?.density));
  const el = document.createElement('div');
  document.body.appendChild(el);
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] });
  const app = createApp({ render: () => h(SiteHeader, { back: { href: '/', label: '' }, home: { href: '/', label: '稅法專題' }, search: h('input', { type: 'search', placeholder: '搜尋' }) }) });
  app.use(router);
  await router.push('/');
  await router.isReady();
  app.mount(el);
  await settle();
  const root = el.querySelector('[data-header-density]');
  const seen = new Set();
  for (let w = 360; w <= 1100; w += 7) {
    rowWidth = w;
    const sequence = [];
    for (let i = 0; i < 6; i++) {
      window.dispatchEvent(new win.Event('resize'));
      await settle();
      sequence.push(root.getAttribute('data-header-density'));
    }
    assert.equal(new Set(sequence).size, 1, `寬 ${w} 連續量寬 density 翻動：${sequence.join(',')}`);
    seen.add(sequence[0]);
  }
  assert.ok(seen.has('0') && seen.has('1'), `掃描範圍應同時涵蓋展開與收合：${[...seen]}`);
  // 每次 resize 發一次高度事件，density 變動時多發一次；翻動迴圈會把次數推到數倍以上。
  assert.ok(events.length < 106 * 6 * 2, `phenom-header-change 次數 ${events.length}`);
  app.unmount();
  el.remove();
});
