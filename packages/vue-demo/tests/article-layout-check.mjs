import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const tocItems = [{ id: 'chapter', text: '建置期章名', level: 2, full: '建置期章名全文' }];

if (!process.argv.includes('--dom')) {
  const { createSSRApp, h } = await import('vue');
  const { renderToString } = await import('@vue/server-renderer');
  const { ArticleLayout } = await import('../.article-layout-tests/entry.js');
  assert.equal(typeof document, 'undefined');
  const render = (props) => renderToString(createSSRApp({
    render: () => h(ArticleLayout, { title: 'Article', ...props }, {
      default: () => h('h2', { id: 'chapter' }, '正文章名'),
    }),
  }));
  const html = await render({ tocItems });
  assert.match(html, /href="#chapter"/);
  assert.match(html, /title="建置期章名全文"/);
  assert.match(html, /建置期章名<\/a>/);
  assert.match(html, /pb-20 lg:pb-0/); // Existing 0.5.3 mobile layout is preserved.
  assert.doesNotMatch(await render({ tocItems, hideToc: true }), /href="#chapter"/);
  assert.doesNotMatch(await render({ tocItems, aside: h('p', 'custom aside') }), /href="#chapter"/);
  assert.doesNotMatch(await render({ tocItems: [] }), /href="#chapter"/);
  assert.doesNotMatch(await render({}), /href="#chapter"/); // Legacy DOM-derived mode.
  console.log('PASS ArticleLayout SSR: supplied headings, full labels, hide/aside/empty behavior');
  execFileSync(process.execPath, [new URL(import.meta.url).pathname, '--dom'], { stdio: 'inherit' });
} else {
  // Happy DOM checks lifecycle behavior only; it is not a viewport or visual acceptance test.
  const requireVue = createRequire(new URL('../../vue/package.json', import.meta.url));
  const { Window } = await import(pathToFileURL(requireVue.resolve('happy-dom')).href);
  const window = new Window({ url: 'https://example.test/article/' });
  for (const key of ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'MutationObserver', 'getComputedStyle', 'history', 'CSS']) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: key === 'window' ? window : window[key] });
  }
  const mutations = new Set(), intersections = new Set(), frames = new Map(), listeners = new Set();
  const NativeMutation = window.MutationObserver;
  globalThis.MutationObserver = class extends NativeMutation {
    observe(...args) { mutations.add(this); return super.observe(...args); }
    disconnect() { mutations.delete(this); return super.disconnect(); }
  };
  let lastSpy;
  globalThis.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; this.nodes = []; lastSpy = this; }
    observe(node) { this.nodes.push(node); intersections.add(this); }
    disconnect() { intersections.delete(this); }
  };
  let frameId = 0;
  globalThis.requestAnimationFrame = (fn) => { frames.set(++frameId, fn); return frameId; };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  const add = document.addEventListener.bind(document), remove = document.removeEventListener.bind(document);
  document.addEventListener = (type, callback, options) => { if (['click', 'keydown'].includes(type)) listeners.add(callback); add(type, callback, options); };
  document.removeEventListener = (type, callback, options) => { listeners.delete(callback); remove(type, callback, options); };
  const { createApp, h, nextTick, reactive } = await import('vue');
  const { ArticleLayout } = await import('../.article-layout-tests/entry.js');
  const props = reactive({ tocItems });
  const root = document.createElement('div'); document.body.append(root);
  const app = createApp({ render: () => h(ArticleLayout, props, { default: () => h('h2', { id: 'chapter' }, '正文章名') }) });
  app.mount(root); await nextTick();
  let link = root.querySelector('a[href="#chapter"]');
  assert.equal(link.textContent, '建置期章名');
  lastSpy.callback([{ isIntersecting: true, target: lastSpy.nodes[0] }]); await nextTick();
  assert.equal(root.querySelector('a[href="#chapter"]').getAttribute('aria-current'), 'location');
  root.querySelector('[role="toolbar"] button').click(); await nextTick();
  assert.equal(document.body.style.overflow, 'hidden');
  assert.ok(listeners.size >= 2); // Anchor delegation and open drawer keyboard handling.
  assert.ok(mutations.size > 0 && intersections.size > 0);
  app.unmount(); await nextTick();
  assert.equal(document.body.style.overflow, '');
  assert.equal(mutations.size, 0); assert.equal(intersections.size, 0);
  assert.equal(frames.size, 0); assert.equal(listeners.size, 0);

  // Opening then closing before the watcher's await resumes must not queue stale work.
  for (const settled of [false, true]) {
    const drawer = createApp({ render: () => h(ArticleLayout, { tocItems }, { default: () => h('h2', { id: 'chapter' }, '正文章名') }) });
    drawer.mount(root); await nextTick();
    root.querySelector('[role="toolbar"] button').click(); await nextTick();
    if (settled) {
      await nextTick();
      assert.ok(frames.size > 0);
    } else {
      document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick(); await nextTick();
      assert.equal(root.querySelector('[role="dialog"]'), null);
      assert.equal(document.body.style.overflow, '');
      assert.equal(frames.size, 0);
    }
    drawer.unmount(); await nextTick();
    assert.deepEqual({ mutations: mutations.size, intersections: intersections.size, frames: frames.size, listeners: listeners.size }, { mutations: 0, intersections: 0, frames: 0, listeners: 0 });
  }

  // Unprovided tocItems retains the old DOM-heading fallback; [] explicitly suppresses it.
  const fallbackProps = reactive({});
  const fallback = createApp({ render: () => h(ArticleLayout, fallbackProps, { default: () => h('h2', { id: 'legacy' }, 'DOM章名') }) });
  fallback.mount(root); await nextTick();
  assert.equal(root.querySelector('a[href="#legacy"]').textContent, 'DOM章名');
  fallbackProps.tocItems = []; await nextTick();
  assert.equal(root.querySelector('a[href="#legacy"]'), null);
  fallback.unmount();
  assert.deepEqual({ mutations: mutations.size, intersections: intersections.size, frames: frames.size, listeners: listeners.size }, { mutations: 0, intersections: 0, frames: 0, listeners: 0 });
  window.happyDOM.abort();
  console.log('PASS ArticleLayout DOM lifecycle: static label, highlight, fallback, immediate unmount, rapid close, settled cleanup');
}
