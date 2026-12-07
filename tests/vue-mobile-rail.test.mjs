import assert from 'node:assert/strict';
import test from 'node:test';
await import('./helpers/vue-sfc-register.mjs');
const { Window } = await import('happy-dom');
const win = new Window({ url: 'http://localhost/', width: 390, height: 844 });
for (const key of ['window', 'document', 'navigator', 'history', 'location', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'Event', 'KeyboardEvent', 'MouseEvent', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle']) {
  Object.defineProperty(globalThis, key, { value: key === 'window' ? win : win[key], configurable: true, writable: true });
}
let height = 52;
Object.defineProperty(win.HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return this.classList.contains('phenom-mobile-rail') ? height : 0; } });
const live = [];
for (const target of [win, win.document]) {
  const add = target.addEventListener.bind(target), remove = target.removeEventListener.bind(target);
  target.addEventListener = (type, fn, opts) => { live.push({ target, type, fn }); return add(type, fn, opts); };
  target.removeEventListener = (type, fn, opts) => { const i = live.findIndex((r) => r.target === target && r.type === type && r.fn === fn); if (i >= 0) live.splice(i, 1); return remove(type, fn, opts); };
}
const { createApp, h, nextTick } = await import('vue');
const MobileRail = (await import('../packages/vue/src/components/reading/MobileRail.vue')).default;
const settle = async () => { await nextTick(); await new Promise((r) => setTimeout(r, 35)); await nextTick(); };

test('flat navigation measures real height, preserves drawer Escape/focus, and cleans up', async () => {
  const before = live.length;
  const el = document.createElement('div');document.body.appendChild(el);
  const app = createApp({ render: () => h(MobileRail, { panels: [
    { key: 'nav', side: 'left', label: '全部音軌', content: h('a', { href: '#track' }, 'Piste 001') },
    { key: 'toc', side: 'right', label: '本軌段落', content: h('a', { href: '#part' }, '第一段') },
  ] }) });
  app.mount(el);await settle();
  const bar = el.querySelector('[role="toolbar"]');
  assert.ok(bar.classList.contains('inset-x-0'));
  assert.doesNotMatch(bar.className, /rounded|shadow|blur/);
  assert.equal(bar.children.length, 2);
  assert.equal(document.documentElement.style.getPropertyValue('--mobile-rail-h'), '52px');
  height = 0;window.dispatchEvent(new win.Event('resize'));await settle();
  assert.equal(document.documentElement.style.getPropertyValue('--mobile-rail-h'), '0px');
  height = 52;window.dispatchEvent(new win.Event('resize'));
  const button = bar.querySelector('button');button.focus();button.click();await settle();
  assert.equal(el.querySelector('[role="dialog"]').getAttribute('aria-label'), '全部音軌');
  assert.equal(document.body.style.overflow, 'hidden');
  document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));await settle();
  assert.equal(el.querySelector('[role="dialog"]'), null);
  assert.equal(document.activeElement, button);
  assert.equal(document.body.style.overflow, '');
  app.unmount();el.remove();await settle();
  assert.equal(document.documentElement.style.getPropertyValue('--mobile-rail-h'), '');
  assert.equal(live.length, before);
});
