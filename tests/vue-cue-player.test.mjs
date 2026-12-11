import assert from 'node:assert/strict';
import test from 'node:test';
await import('./helpers/vue-sfc-register.mjs');
const { Window } = await import('happy-dom');
const win = new Window({ url: 'http://localhost/b1/001/?t=5.125#c1', width: 1280, height: 800 });
for (const key of ['window', 'document', 'navigator', 'history', 'location', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'Event', 'KeyboardEvent', 'MouseEvent', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle']) {
  Object.defineProperty(globalThis, key, { value: key === 'window' ? win : win[key], configurable: true, writable: true });
}
win.HTMLElement.prototype.scrollIntoView = () => {};
const { installRekaGlobals, pickMode, modeOf, modeOptions } = await import('./helpers/cue-mode.mjs');
installRekaGlobals(win);
const live = [];
for (const target of [win, win.document]) {
  const add = target.addEventListener.bind(target), remove = target.removeEventListener.bind(target);
  target.addEventListener = (type, fn, opts) => { live.push({ target, type, fn }); return add(type, fn, opts); };
  target.removeEventListener = (type, fn, opts) => {
    const i = live.findIndex((r) => r.target === target && r.type === type && r.fn === fn);
    if (i >= 0) live.splice(i, 1);
    return remove(type, fn, opts);
  };
}
Object.defineProperty(win.HTMLMediaElement.prototype, 'readyState', { configurable:true, get(){return 4;} });
let plays = 0;
win.HTMLMediaElement.prototype.play = async function () { plays++; };
win.HTMLMediaElement.prototype.pause = function () {};
const { createApp, h, nextTick, ref } = await import('vue');
const Player = (await import('../packages/vue/src/components/transcript/CuePlayer.vue')).default;
const settle = async () => { await nextTick(); await new Promise((r) => setTimeout(r, 0)); await nextTick(); };

test('deep links seek silently, interval highlights end, and interrupted drags clean up', async () => {
  const before = live.length;
  Object.defineProperty(win, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
  const el = document.createElement('main');
  el.id = 'transcript-root';
  el.innerHTML = '<p id="c1" data-cue>Bonjour.</p><p id="c2" data-cue>Au revoir.</p>';
  document.body.appendChild(el);
  const mount = document.createElement('div');el.appendChild(mount);
  const handle = ref();
  const topInset = ref(0);
  const app = createApp({ render: () => h(Player, { ref: handle, topInset: topInset.value, src: '/never-played.mp3', cues: [{ id: '1', anchor: 'c1', start: 5.125, end: 6 }, { id: '2', anchor: 'c2', start: 10, end: 12 }], duration: 15, respectCueEnd: true, scope: '#transcript-root' }) });
  app.mount(mount);await settle();
  assert.equal(plays, 0, 'opening a timed link never plays by default');
  assert.equal(el.querySelector('audio').currentTime, 5.125);
  assert.ok(el.querySelector('#c1').classList.contains('cue-active'));
  handle.value.seek(7);await settle();
  assert.equal(el.querySelectorAll('.cue-active').length, 0, 'silence between cues has no false active sentence');
  handle.value.seek(10);await settle();
  assert.ok(el.querySelector('#c2').classList.contains('cue-active'));
  // Short landscape viewport: followed text must fit above both fixed strips.
  Object.defineProperty(win, 'innerHeight', { configurable: true, value: 300 });
  document.documentElement.style.setProperty('--cue-player-h', '100px');
  document.documentElement.style.setProperty('--mobile-rail-h', '52px');
  let cueTop = 240;
  const cueTwo = el.querySelector('#c2');
  cueTwo.getBoundingClientRect = () => ({ top: cueTop, bottom: cueTop + 40, height: 40 });
  win.scrollBy = ({ top }) => { cueTop -= top; };
  handle.value.seek(10, { instant: true });await settle();
  assert.ok(cueTop >= 60, 'sentence clears the header in short landscape');
  assert.ok(cueTop + 40 <= 132, 'sentence clears the combined player/navigation stack');
  // A consumer's sticky language row can extend below the default header inset.
  Object.defineProperty(win, 'innerHeight', { configurable: true, value: 400 });
  topInset.value = 112;await settle();
  cueTop = 102;
  handle.value.seek(10, { instant: true });await settle();
  assert.ok(cueTop >= 112, 'sentence clears the measured sticky toolbar bottom');
  assert.ok(cueTop + 40 <= 232, 'sentence still clears both bottom strips');
  const track = el.querySelector('[role="slider"]');
  track.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 10 }));
  assert.ok(live.some((r) => r.type === 'pointermove'));
  app.unmount();el.remove();await settle();
  assert.equal(live.length, before, 'all global listeners, including the unfinished drag, are removed');
});

test('learning playback uses measured pauses, stops one sentence, advances and repeats without leaking timers', async () => {
  history.replaceState(null, '', '/b1/001/');
  let pauses=0;
  win.HTMLMediaElement.prototype.play=async function(){ plays++; this.dispatchEvent(new win.Event('play')); };
  win.HTMLMediaElement.prototype.pause=function(){ pauses++; this.dispatchEvent(new win.Event('pause')); };
  const root=document.createElement('main');root.id='learning-root';root.innerHTML='<span id="c1" data-cue>Bonjour.</span><span id="c2" data-cue>Au revoir.</span>';
  document.body.appendChild(root);const mount=document.createElement('div');root.appendChild(mount);const handle=ref();
  const app=createApp({render:()=>h(Player,{ref:handle,src:'/silent.mp3',duration:20,learning:true,initialMode:'single',scope:'#learning-root',cues:[{id:'1',anchor:'c1',start:5.125,end:6,seekStart:4.9,stopAt:9.6},{id:'2',anchor:'c2',start:10,end:12,seekStart:9.6,stopAt:12.1}]})});
  app.mount(mount);await settle();const audio=root.querySelector('audio');
  handle.value.selectCue(0,{autoplay:true,scroll:false});await settle();
  assert.equal(audio.currentTime,4.9,'sentence click starts inside the measured preceding pause');
  audio.currentTime=9.64;audio.dispatchEvent(new win.Event('timeupdate'));await settle();
  assert.ok(pauses>0,'single sentence stops at its end');assert.equal(audio.currentTime,9.6);
  handle.value.toggle();await settle();assert.equal(audio.currentTime,9.6,'primary play advances after a completed single sentence');
  assert.equal(modeOf(root),'single');assert.equal(await pickMode(win,root,'repeat',settle),'repeat','Reka Select switches the mode');
  const before=plays;audio.currentTime=12.2;audio.dispatchEvent(new win.Event('timeupdate'));await settle();
  assert.equal(audio.currentTime,9.6,'repeat returns to selected sentence at its measured pause');assert.ok(plays>before,'repeat resumes after the precise seek settles');
  app.unmount();root.remove();await settle();
});

test('whole recordings retain their tail and use native EOF for single, repeat and continuous modes', async () => {
  history.replaceState(null, '', '/fsi/001/');
  for (const mode of ['single', 'repeat', 'continuous']) {
    let pauses = 0;
    win.HTMLMediaElement.prototype.play = async function () { plays++; this.dispatchEvent(new win.Event('play')); };
    win.HTMLMediaElement.prototype.pause = function () { pauses++; this.dispatchEvent(new win.Event('pause')); };
    const root = document.createElement('main');
    root.id = 'whole-file-root';
    root.innerHTML = '<span id="full-recording" data-cue>Recording.</span>';
    document.body.appendChild(root);
    const mount = document.createElement('div');root.appendChild(mount);
    const handle = ref();
    // The catalog duration/cue boundary is deliberately shorter than native media.
    const app = createApp({ render: () => h(Player, {
      ref: handle, src: '/full-recording.mp3', duration: 5, learning: true,
      wholeFile: true, singleLabel: '單項', initialMode: mode, scope: '#whole-file-root',
      cues: [{ id: 'full', anchor: 'full-recording', start: 0, end: 5, stopAt: 5 }],
    }) });
    app.mount(mount);await settle();
    const audio = root.querySelector('audio');
    Object.defineProperty(audio, 'duration', { configurable: true, value: 9.25 });
    audio.dispatchEvent(new win.Event('loadedmetadata'));await settle();
    assert.equal(Object.fromEntries(await modeOptions(win, root, settle, { labels: true })).single, '單項');
    await handle.value.selectCue(0, { autoplay: true, scroll: false });await settle();
    const before = plays;
    for (const time of [4.99, 5.1, 9.25]) {
      audio.currentTime = time;
      audio.dispatchEvent(new win.Event('timeupdate'));await settle();
      assert.equal(audio.currentTime, time, `${mode} preserves the full recording through timeupdate ${time}`);
      assert.equal(pauses, 0, `${mode} does not use the 25ms cue cutoff`);
      assert.equal(plays, before, `${mode} does not repeat before EOF`);
    }
    audio.dispatchEvent(new win.Event('ended'));await settle();
    if (mode === 'repeat') {
      assert.equal(audio.currentTime, 0, 'native EOF repeats the full recording from zero');
      assert.equal(plays, before + 1);
      assert.ok(root.querySelector('[aria-label="暫停"]'));
    } else {
      assert.equal(audio.currentTime, 9.25, 'EOF retains the final media position');
      assert.equal(plays, before, 'EOF leaves single and continuous playback stopped');
      assert.ok(root.querySelector('[aria-label="播放"]'));
      if (mode === 'single') {
        handle.value.toggle();await settle();
        assert.equal(audio.currentTime, 0, 'completed single recording replays from zero');
        assert.equal(plays, before + 1);
      }
    }
    app.unmount();root.remove();await settle();
  }
});

test('bounded PCM playback retains source offsets and repeats only after its native EOF', async () => {
  history.replaceState(null, '', '/b1/002/');
  win.HTMLMediaElement.prototype.load = function () { queueMicrotask(() => this.dispatchEvent(new win.Event('loadedmetadata'))); };
  win.HTMLMediaElement.prototype.play = async function () { plays++; this.dispatchEvent(new win.Event('play')); };
  win.HTMLMediaElement.prototype.pause = function () { this.dispatchEvent(new win.Event('pause')); };
  const root = document.createElement('main');root.id = 'pcm-root';
  root.innerHTML = '<span id="pcm-cue" data-cue>Bonjour.</span>';
  document.body.appendChild(root);const mount = document.createElement('div');root.appendChild(mount);const handle = ref();
  const app = createApp({ render: () => h(Player, {
    ref: handle, src: '/source.mp3', clipBaseUrl: '/clip.wav', duration: 20,
    learning: true, initialMode: 'repeat', scope: '#pcm-root',
    cues: [{ id: '1', anchor: 'pcm-cue', start: 5.125, end: 6, seekStart: 4.9, stopAt: 9.6 }],
  }) });
  app.mount(mount);await settle();
  assert.equal(Object.fromEntries(await modeOptions(win, root, settle, { labels: true })).single, '單句', 'default label stays unchanged');
  await handle.value.selectCue(0, { autoplay: true, scroll: false });await settle();
  const audio = root.querySelector('audio');
  const url = new URL(audio.src);
  assert.equal(url.pathname, '/clip.wav');assert.equal(url.searchParams.get('start'), '4.9');assert.equal(url.searchParams.get('end'), '9.6');
  assert.equal(root.querySelector('.cue-player').dataset.sourceOffset, '4.9');
  const before = plays;
  audio.currentTime = 4.7;audio.dispatchEvent(new win.Event('timeupdate'));await settle();
  assert.equal(plays, before, 'bounded PCM does not restart at a timer boundary');
  audio.currentTime = 0; // Browser resets currentTime as the bounded file reloads.
  audio.dispatchEvent(new win.Event('ended'));await settle();
  assert.equal(plays, before + 1);assert.equal(root.querySelector('.cue-player').dataset.sourceOffset, '4.9');
  app.unmount();root.remove();await settle();
});
