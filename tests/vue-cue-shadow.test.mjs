import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
await import('./helpers/vue-sfc-register.mjs');
const { Window } = await import('happy-dom');
const {
  SHADOW_GAP, SHADOW_PLAY_COUNTS, cuePlaySeconds, shadowGapSeconds,
} = await import('../packages/vue/src/components/transcript/cueTime.js');

const win = new Window({ url: 'http://localhost/b1/003/', width: 390, height: 844 });
for (const key of ['window', 'document', 'navigator', 'history', 'location', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'Event', 'KeyboardEvent', 'MouseEvent', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle']) {
  Object.defineProperty(globalThis, key, { value: key === 'window' ? win : win[key], configurable: true, writable: true });
}
win.HTMLElement.prototype.scrollIntoView = () => {};
const { installRekaGlobals, modeOptions, modeOf } = await import('./helpers/cue-mode.mjs');
installRekaGlobals(win);
win.scrollBy = () => {};
Object.defineProperty(win.HTMLMediaElement.prototype, 'readyState', { configurable: true, get() { return 4; } });
let plays = 0;
let rejectNext = false;
win.HTMLMediaElement.prototype.play = async function () {
  if (rejectNext) { rejectNext = false; throw Object.assign(new Error('blocked'), { name: 'NotAllowedError' }); }
  plays++; this.dispatchEvent(new win.Event('play'));
};
win.HTMLMediaElement.prototype.pause = function () { this.dispatchEvent(new win.Event('pause')); };
win.HTMLMediaElement.prototype.load = function () { queueMicrotask(() => this.dispatchEvent(new win.Event('loadedmetadata'))); };

const { createApp, h, nextTick, ref } = await import('vue');
const Player = (await import('../packages/vue/src/components/transcript/CuePlayer.vue')).default;
// Timers are mocked, so settle only drains microtasks and Vue's queue.
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); await nextTick(); };

// Segment lengths: cue 1 is 2 s (gap 3 s), cue 2 is 0.4 s (gap floor 1.5 s).
const CUES = [
  { id: '1', anchor: 'c1', start: 5.125, end: 6.8, seekStart: 4.9, stopAt: 6.9 },
  { id: '2', anchor: 'c2', start: 7.1, end: 7.3, seekStart: 6.9, stopAt: 7.3 },
  { id: '3', anchor: 'c3', start: 7.5, end: 9, seekStart: 7.3, stopAt: 9.1 },
];

let mounts = 0;
function mountShadow(extra = {}) {
  const root = document.createElement('main');
  root.id = `shadow-root-${++mounts}`;
  root.innerHTML = CUES.map((c) => `<span data-cue-group><span id="${c.anchor}" data-cue>Phrase ${c.id}.</span><span data-cue-translation>第 ${c.id} 句。</span></span>`).join('');
  document.body.appendChild(root);
  const mount = document.createElement('div');
  root.appendChild(mount);
  const handle = ref();
  const app = createApp({ render: () => h(Player, {
    ref: handle, src: '/source.mp3', clipBaseUrl: '/clip.wav', duration: 20, learning: true,
    initialMode: 'shadow', scope: `#${root.id}`, cues: CUES, ...extra,
  }) });
  app.mount(mount);
  const audio = root.querySelector('audio');
  const player = root.querySelector('.cue-player');
  const clip = () => { const u = new URL(audio.src); return { start: Number(u.searchParams.get('start')), end: Number(u.searchParams.get('end')) }; };
  const eof = async () => { audio.dispatchEvent(new win.Event('pause')); audio.dispatchEvent(new win.Event('ended')); await settle(); };
  const gapShown = () => !!root.querySelector('[data-shadow-gap]');
  const playLabel = () => root.querySelector('.cue-player button').getAttribute('aria-label');
  const done = async () => { app.unmount(); root.remove(); await settle(); };
  return { root, audio, player, handle, clip, eof, gapShown, playLabel, done };
}

test('shadow gap constants live in one place and follow the measured segment length', () => {
  assert.deepEqual({ ...SHADOW_GAP }, { factor: 1.5, min: 1.5, max: 12 });
  assert.deepEqual([...SHADOW_PLAY_COUNTS], [1, 2]);
  assert.ok(Object.isFrozen(SHADOW_GAP) && Object.isFrozen(SHADOW_PLAY_COUNTS));
  const twoSeconds = { start: 5, end: 6.5, seekStart: 4.9, stopAt: 6.9 };
  assert.equal(cuePlaySeconds(twoSeconds), 2, 'uses stopAt − seekStart, not the text interval');
  assert.equal(shadowGapSeconds(twoSeconds, 1), 3);
  assert.equal(shadowGapSeconds(twoSeconds, 0.5), 6, 'slow playback lengthens the real time and the gap');
  assert.equal(shadowGapSeconds(twoSeconds, 2), 1.5);
  assert.equal(shadowGapSeconds({ start: 1, end: 1.2 }, 1), 1.5, 'floor');
  assert.equal(shadowGapSeconds({ start: 0, end: 30 }, 1), 12, 'ceiling');
  assert.equal(shadowGapSeconds({ start: 0, end: 4 }, 'x'), 6, 'invalid rate falls back to 1');
  assert.equal(shadowGapSeconds(null), 1.5);
});

test('shadow gap begins only after native EOF, repeats the segment from zero, then advances', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  try {
    const p = mountShadow();
    await settle();
    assert.equal(modeOf(p.root), 'shadow');
    assert.equal(p.root.querySelector('[aria-label="每句播放 2 次"]').textContent.trim(), '2×');
    await p.handle.value.selectCue(0, { autoplay: true, scroll: false }); await settle();
    assert.deepEqual(p.clip(), { start: 4.9, end: 6.9 });
    const before = plays;
    // Reaching the text end or the segment end through timeupdate is not EOF.
    for (const t of [1.9, 2.0, 2.05]) { p.audio.currentTime = t; p.audio.dispatchEvent(new win.Event('timeupdate')); await settle(); }
    mock.timers.tick(20000); await settle();
    assert.equal(p.gapShown(), false, 'no gap before EOF');
    assert.equal(plays, before, 'no timer cuts or restarts the segment');
    await p.eof();
    assert.equal(p.gapShown(), true, 'gap starts at EOF');
    assert.equal(p.playLabel(), '暫停', 'gap counts as active practice');
    mock.timers.tick(2999); await settle();
    assert.equal(plays, before, 'gap lasts 1.5 × 2 s');
    mock.timers.tick(1); await settle();
    assert.equal(plays, before + 1, 'second pass starts after the gap');
    assert.deepEqual(p.clip(), { start: 4.9, end: 6.9 }, 'second pass reloads the same segment from its zero');
    assert.equal(p.player.dataset.sourceOffset, '4.9');
    assert.equal(p.gapShown(), false);
    await p.eof();
    mock.timers.tick(3000); await settle();
    assert.equal(plays, before + 2);
    assert.deepEqual(p.clip(), { start: 6.9, end: 7.3 }, 'after two passes the next sentence plays');
    // One play per sentence: cue 2 → gap floor 1.5 s → cue 3.
    p.root.querySelector('.cue-shadow-count').click(); await settle();
    assert.ok(p.root.querySelector('[aria-label="每句播放 1 次"]'));
    await p.eof();
    mock.timers.tick(1499); await settle();
    assert.equal(plays, before + 2);
    mock.timers.tick(1); await settle();
    assert.deepEqual(p.clip(), { start: 7.3, end: 9.1 });
    await p.eof();
    mock.timers.tick(12000); await settle();
    assert.equal(plays, before + 3, 'the last sentence stops after its gap');
    assert.equal(p.playLabel(), '播放');
    await p.done();
  } finally { mock.timers.reset(); }
});

test('pause, sentence click, mode change, seeking, next, track drag and unmount cancel the gap', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  try {
    const actions = {
      spacePauses: async (p) => { window.dispatchEvent(new win.KeyboardEvent('keydown', { key: ' ', bubbles: true })); await settle(); assert.equal(p.playLabel(), '繼續跟讀'); },
      clickOther: async (p) => { p.root.querySelector('#c3').click(); await settle(); assert.deepEqual(p.clip(), { start: 7.3, end: 9.1 }); },
      modeChange: async (p) => { p.handle.value.setMode('single'); await settle(); assert.equal(modeOf(p.root), 'single'); },
      arrowSeek: async () => { window.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await settle(); },
      nextButton: async (p) => { p.root.querySelector('[aria-label="下一句"]').click(); await settle(); assert.deepEqual(p.clip(), { start: 6.9, end: 7.3 }); },
      trackDrag: async (p) => {
        const track = p.root.querySelector('[role="slider"]');
        track.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 16 });
        track.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 50 }));
        window.dispatchEvent(new win.MouseEvent('pointerup')); await settle();
      },
      unmount: async (p) => { await p.done(); },
    };
    for (const [name, act] of Object.entries(actions)) {
      const p = mountShadow();
      await settle();
      await p.handle.value.selectCue(0, { autoplay: true, scroll: false }); await settle();
      await p.eof();
      assert.equal(p.gapShown(), true, name);
      await act(p);
      if (name !== 'spacePauses') assert.equal(p.gapShown(), false, `${name} clears the gap indicator`);
      const after = plays;
      mock.timers.tick(30000); await settle();
      assert.equal(plays, after, `${name} leaves no gap timer behind`);
      if (name !== 'unmount') await p.done();
    }
    // Space during the gap pauses and resumes the remaining time.
    const p = mountShadow();
    await settle();
    await p.handle.value.selectCue(0, { autoplay: true, scroll: false }); await settle();
    await p.eof();
    const before = plays;
    mock.timers.tick(1000);
    window.dispatchEvent(new win.KeyboardEvent('keydown', { key: ' ', bubbles: true })); await settle();
    mock.timers.tick(30000); await settle();
    assert.equal(plays, before, 'paused gap does not advance');
    window.dispatchEvent(new win.KeyboardEvent('keydown', { key: ' ', bubbles: true })); await settle();
    assert.equal(p.playLabel(), '暫停');
    mock.timers.tick(1999); await settle();
    assert.equal(plays, before, 'resume keeps only the remaining 2 s');
    mock.timers.tick(1); await settle();
    assert.equal(plays, before + 1);
    await p.done();
    // A blocked autoplay after the gap leaves a plain paused player, not a stale gap.
    const q = mountShadow();
    await settle();
    await q.handle.value.selectCue(0, { autoplay: true, scroll: false }); await settle();
    await q.eof();
    rejectNext = true;
    mock.timers.tick(3000); await settle();
    assert.equal(q.gapShown(), false);
    assert.equal(q.playLabel(), '播放');
    await q.done();
  } finally { mock.timers.reset(); }
});

test('listen-first hides only the current sentence and its translation until its first EOF', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  try {
    const p = mountShadow();
    await settle();
    const toggle = p.root.querySelector('[aria-label="先聽後看"]');
    assert.equal(toggle.getAttribute('aria-pressed'), 'false');
    toggle.click(); await settle();
    assert.equal(toggle.getAttribute('aria-pressed'), 'true');
    await p.handle.value.selectCue(0, { autoplay: true, scroll: false }); await settle();
    const c1 = p.root.querySelector('#c1');
    assert.ok(c1.classList.contains('cue-veiled'));
    assert.ok(c1.closest('[data-cue-group]').classList.contains('cue-veiled'), 'translation group is veiled with it');
    assert.equal(p.root.querySelectorAll('.cue-veiled').length, 2, 'other sentences stay visible');
    await p.eof();
    assert.equal(p.root.querySelectorAll('.cue-veiled').length, 0, 'revealed after the first play');
    mock.timers.tick(3000); await settle();
    assert.equal(p.root.querySelectorAll('.cue-veiled').length, 0, 'second pass stays revealed');
    await p.eof(); mock.timers.tick(3000); await settle();
    assert.ok(p.root.querySelector('#c2').classList.contains('cue-veiled'), 'next sentence is hidden until heard');
    toggle.click(); await settle();
    assert.equal(p.root.querySelectorAll('.cue-veiled').length, 0);
    await p.done();
    assert.equal(document.querySelectorAll('.cue-veiled').length, 0);
  } finally { mock.timers.reset(); }
});

test('whole recordings and non-learning players do not offer shadowing; default modes unchanged', async () => {
  for (const extra of [{ wholeFile: true, initialMode: 'shadow' }, { learning: false, initialMode: 'shadow' }, { initialMode: 'single' }]) {
    const p = mountShadow(extra);
    await settle();
    const options = await modeOptions(win, p.root, settle);
    if (extra.initialMode === 'single') {
      assert.equal(modeOf(p.root), 'single');
      assert.deepEqual(options, ['continuous', 'single', 'repeat', 'shadow']);
      assert.equal(p.root.querySelector('.cue-shadow-count'), null, 'shadow controls only appear in shadow mode');
    } else if (options) {
      assert.ok(!options.includes('shadow'));
      assert.notEqual(modeOf(p.root), 'shadow');
    }
    assert.equal(p.root.querySelector('.cue-listen-first'), null);
    await p.done();
  }
});
