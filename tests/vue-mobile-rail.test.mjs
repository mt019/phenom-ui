import assert from 'node:assert/strict';
import test from 'node:test';
await import('./helpers/vue-sfc-register.mjs');
const { Window } = await import('happy-dom');
const win = new Window({ url: 'http://localhost/', width: 390, height: 844 });
for (const key of ['window', 'document', 'navigator', 'history', 'location', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'Event', 'KeyboardEvent', 'MouseEvent', 'CustomEvent', 'FocusEvent', 'PointerEvent', 'MutationObserver', 'DocumentFragment', 'NodeFilter', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle']) {
  if (!(key in win) && key !== 'window') continue;
  Object.defineProperty(globalThis, key, { value: key === 'window' ? win : win[key], configurable: true, writable: true });
}
const { createApp, h, nextTick } = await import('vue');
const MobileRail = (await import('../packages/vue/src/components/reading/MobileRail.vue')).default;
const CuePlayer = (await import('../packages/vue/src/components/transcript/CuePlayer.vue')).default;
const settle = async () => { await nextTick(); await new Promise((r) => setTimeout(r, 35)); await nextTick(); };
const panels = () => [
  { key: 'nav', side: 'left', label: '全部音軌', content: h('a', { href: '#track' }, 'Piste 001') },
  { key: 'toc', side: 'right', label: '本軌段落', content: h('a', { href: '#part' }, '第一段') },
];

test('MobileRail 與 CuePlayer 並存：目錄鈕進頂列插槽，抽屜與遮罩讓出播放列高度，Esc 關閉並回焦', async () => {
  const slot = document.createElement('span');
  slot.setAttribute('data-phenom-mobile-rail-slot', '');
  document.body.appendChild(slot);
  document.documentElement.style.setProperty('--cue-player-h', '64px');
  const el = document.createElement('div');
  document.body.appendChild(el);
  const app = createApp({ render: () => h('div', [h(MobileRail, { panels: panels() }), h(CuePlayer, { src: '/never-played.mp3', cues: [], duration: 60 })]) });
  app.mount(el);
  await settle();
  assert.equal(el.querySelector('[role="toolbar"]'), null, '頁面底部沒有浮動列');
  const buttons = slot.querySelectorAll('button');
  assert.equal(buttons.length, 2, '兩顆目錄鈕進頂列插槽');
  assert.equal(slot.getAttribute('data-rail-count'), '2');
  buttons[0].focus();
  buttons[0].click();
  await settle();
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog, '抽屜開啟');
  assert.equal(dialog.getAttribute('data-side'), 'left');
  assert.equal(dialog.style.bottom, 'var(--cue-player-h, 0px)', '抽屜底緣讓出播放列');
  assert.match(document.querySelector('.phenom-motion-overlay').getAttribute('style'), /bottom: var\(--cue-player-h, 0px\)/);
  document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await settle();
  assert.equal(document.querySelector('[role="dialog"]'), null, 'Esc 關閉');
  app.unmount();
  el.remove();
  slot.remove();
  document.documentElement.style.removeProperty('--cue-player-h');
  await settle();
  assert.equal(slot.getAttribute('data-rail-count'), null, '卸載後插槽不留計數');
});

test('MobileRail 的 bottomOffset 可由呼叫端覆寫', async () => {
  const slot = document.createElement('span');
  slot.setAttribute('data-phenom-mobile-rail-slot', '');
  document.body.appendChild(slot);
  const el = document.createElement('div');
  document.body.appendChild(el);
  const app = createApp({ render: () => h(MobileRail, { panels: panels(), bottomOffset: '3rem' }) });
  app.mount(el);
  await settle();
  slot.querySelector('button').click();
  await settle();
  assert.equal(document.querySelector('[role="dialog"]').style.bottom, '3rem');
  app.unmount();
  el.remove();
  slot.remove();
  await settle();
});
