import assert from 'node:assert/strict';
import test from 'node:test';
await import('./helpers/vue-sfc-register.mjs');
const { createSSRApp, h } = await import('vue');
const { renderToString } = await import('vue/server-renderer');
const Player = (await import('../packages/vue/src/components/transcript/CuePlayer.vue')).default;
test('CuePlayer renders without browser globals and never preloads or autoplays', async () => {
  const html = await renderToString(createSSRApp({ render: () => h(Player, { src: '/track.mp3', cues: [], duration: 60 }) }));
  assert.match(html, /preload="none"/);
  assert.doesNotMatch(html, / autoplay/);
  assert.match(html, /aria-label="播放位置"/);
});
const MobileRail = (await import('../packages/vue/src/components/reading/MobileRail.vue')).default;
test('MobileRail 伺服器端不輸出畫面底部的固定列，目錄鈕待掛載後才進頂列插槽', async () => {
  const html = await renderToString(createSSRApp({ render: () => h(MobileRail, { panels: [
    { key: 'nav', label: '全部音軌', side: 'left', content: h('span', 'Piste 001') },
    { key: 'toc', label: '本軌段落', side: 'right', content: h('span', 'Premier passage') },
  ] }) }));
  assert.doesNotMatch(html, /fixed|role="toolbar"|Piste 001/);
});
test('CuePlayer 學習模式的播放模式選單以 Reka UI Select 渲染：伺服器端只有觸發鈕，不輸出原生 select 與選項浮層', async () => {
  const cues = [{ id: '1', anchor: 'c1', start: 0, end: 2 }];
  const html = await renderToString(createSSRApp({ render: () => h(Player, { src: '/track.mp3', cues, duration: 60, learning: true, initialMode: 'single' }) }));
  assert.match(html, /role="combobox"[^>]*aria-label="播放模式"|aria-label="播放模式"[^>]*role="combobox"/);
  assert.match(html, /data-mode="single"/);
  assert.doesNotMatch(html, /<select|<option|role="listbox"|role="option"/);
});
