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
test('mobile navigation SSR uses a solid full-width strip with balanced targets', async () => {
  const html = await renderToString(createSSRApp({ render: () => h(MobileRail, { panels: [
    { key: 'nav', label: '全部音軌', side: 'left', content: h('span', 'Piste 001') },
    { key: 'toc', label: '本軌段落', side: 'right', content: h('span', 'Premier passage') },
  ] }) }));
  assert.match(html, /phenom-mobile-rail[^"]*fixed inset-x-0/);
  assert.match(html, /grid-flow-col/);
  assert.match(html, /min-h-\[2\.75rem\]/);
  assert.doesNotMatch(html, /rounded-full|backdrop-blur|bg-paper\/95/);
});
