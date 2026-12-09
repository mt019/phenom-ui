<script setup>
// 逐字稿對音訊的播放列。與本站資料無關，只認兩件事：
//   props.cues：[{ id, start, end, anchor }]，依 start 遞增；anchor 是頁上該 cue 元素的 id。
//   頁面標記：cue 元素帶 id＝anchor 與 data-cue；跳轉連結帶 data-cue-link＝anchor（href 可為 ?t=…#…）。
// SSR 時只輸出靜態的播放列與 <audio preload="none">，window、document、audio 都在 onMounted 之後才碰。
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { Link2, LocateFixed, Pause, Play, SkipForward } from 'lucide-vue-next';
import RateControl from './RateControl.vue';
import {
  RATE_STORAGE_KEY,
  anchorFromHash,
  browserStorage,
  clampRate,
  cueIndexAt,
  cueShareUrl,
  formatClock,
  isTypingTarget,
  parseTimeParam,
  rateKeyDelta,
  readStoredRate,
  stepRate,
  writeStoredRate,
} from './cueTime.js';

const props = defineProps({
  src: { type: String, required: true },
  cues: { type: Array, required: true },
  duration: { type: Number, default: 0 },
  title: { type: String, default: '' },
  scope: { type: String, default: 'main' },
  seekStep: { type: Number, default: 5 },
  // 呼叫端可傳入黏附工具列的實測底緣，播放跟隨避開它。
  topInset: { type: Number, default: 0 },
  // 記住速度用的 localStorage 鍵；同一站的所有集共用一個值，站上可加站別前綴。
  rateKey: { type: String, default: RATE_STORAGE_KEY },
  // 保留人文來風的換氣高亮；語言聽讀頁可按實際句末清除。
  respectCueEnd: { type: Boolean, default: false },
  // 開啟深連結只定位；播放仍由讀者按下按鈕。
  autoplayFromUrl: { type: Boolean, default: false },
  learning: { type: Boolean, default: false },
  // Full recordings finish at native EOF, including their trailing silence.
  wholeFile: { type: Boolean, default: false },
  singleLabel: { type: String, default: '單句' },
  clipBaseUrl: { type: String, default: '' },
  initialMode: { type: String, default: 'continuous' },
});

const audio = ref();
const playing = ref(false);
const mode = ref(['continuous','single','repeat'].includes(props.initialMode) ? props.initialMode : 'continuous');
const selectedIndex = ref(-1);
const completed = ref(false);
let boundaryTimer;
let seekGeneration = 0;
let cancelMediaWait = () => {};
let changingBoundary = false;
const position = ref(0);
const sourceOffset = ref(0);
let resumeSeekIntent = false;
const knownDuration = ref(props.duration);
const rate = ref(1);
const activeIndex = ref(-1);
const following = ref(true);
const copied = ref(false);
const blocked = ref(false);
const track = ref();
const activeEl = shallowRef(null);
const root = ref();
let resize;
let endDrag = () => {};

const total = computed(() => knownDuration.value || props.duration || 0);
const progress = computed(() => (total.value ? Math.min(1, position.value / total.value) : 0));
const activeCue = computed(() => props.cues[activeIndex.value] ?? null);
const showReturn = computed(
  () => !following.value && activeCue.value && (playing.value || position.value > 0),
);
const indexByAnchor = computed(() => new Map(props.cues.map((cue, i) => [cue.anchor, i])));

let frame = 0;
let copiedTimer;
let programmaticUntil = 0;

function setActive(index, { scroll = following.value && playing.value, instant = false } = {}) {
  if (index !== activeIndex.value) {
    activeEl.value?.classList.remove('cue-active');
    activeIndex.value = index;
    const cue = props.cues[index];
    const el = cue ? document.getElementById(cue.anchor) : null;
    activeEl.value = el;
    el?.classList.add('cue-active');
  }
  if (scroll && activeEl.value) scrollToActive(instant);
}

function scrollToActive(instant = false) {
  const el = activeEl.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight;
  const styles = window.getComputedStyle(document.documentElement);
  const occupied = ['--cue-player-h', '--mobile-rail-h'].reduce(
    (sum, name) => sum + (Number.parseFloat(styles.getPropertyValue(name)) || 0),
    0,
  );
  const measuredTop = Number.isFinite(props.topInset) ? Math.max(0, props.topInset) : 0;
  const top = Math.max(measuredTop, Math.min(vh * 0.2, 96));
  const bottom = Math.max(top + 40, vh - occupied - 16);
  if (!instant && rect.top > top && rect.bottom < bottom) return;
  programmaticUntil = Date.now() + 900;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const delta =
    rect.height > bottom - top ? rect.top - top : rect.top + rect.height / 2 - (top + bottom) / 2;
  window.scrollBy({ top: delta, behavior: instant || reduce ? 'auto' : 'smooth' });
}

function clearBoundary() { clearTimeout(boundaryTimer); }
function checkBoundary() {
  if (props.wholeFile || props.clipBaseUrl) return; // Native EOF owns full recordings and bounded PCM files.
  const el = audio.value;
  const cue = props.cues[selectedIndex.value];
  if (!props.learning || mode.value === 'continuous' || !cue || !el || !playing.value || changingBoundary) return;
  const stop = Number.isFinite(cue.stopAt) ? cue.stopAt : cue.end;
  const remaining = stop - (el.currentTime + sourceOffset.value);
  if (remaining > 0.025) {
    clearBoundary();
    boundaryTimer = setTimeout(checkBoundary, Math.max(10, remaining / (el.playbackRate || 1) * 1000));
    return;
  }
  changingBoundary = true;
  if (mode.value === 'repeat') {
    const wasFollowing = following.value;
    seek(Math.max(0, Number.isFinite(cue.seekStart) ? cue.seekStart : cue.start), { scroll: wasFollowing, accurate: true, autoplay: true });
    following.value = wasFollowing;
    clearBoundary();
    boundaryTimer = setTimeout(() => { changingBoundary = false; checkBoundary(); }, 20);
  } else {
    completed.value = true;
    el.pause();
    el.currentTime = Math.max(0, stop - sourceOffset.value);
    changingBoundary = false;
  }
}
function selectCue(index, options = {}) {
  if (!props.cues[index]) return;
  selectedIndex.value = index;
  completed.value = false;
  clearBoundary();
  return seek(props.wholeFile ? 0 : Math.max(0, Number.isFinite(props.cues[index].seekStart) ? props.cues[index].seekStart : props.cues[index].start), { ...options, accurate: true });
}
function nextCue() {
  const current = mode.value === 'continuous' ? Math.max(0, cueIndexAt(props.cues, position.value)) : selectedIndex.value >= 0 ? selectedIndex.value : Math.max(0, activeIndex.value);
  selectCue(Math.min(current + 1, props.cues.length - 1), { autoplay: true });
}
function setMode(event) {
  mode.value = event.target.value;
  completed.value = false;
  clearBoundary();
  const t = audio.value ? audio.value.currentTime + sourceOffset.value : position.value;
  const at = props.cues.findIndex(c => t >= (c.seekStart ?? c.start) && t < (c.stopAt ?? c.end));
  selectedIndex.value = at >= 0 ? at : Math.max(0, cueIndexAt(props.cues, t));
  if (props.clipBaseUrl) { seek(t, { autoplay: playing.value, scroll: false }); return; }
  checkBoundary();
}
function sync() {
  const el = audio.value;
  if (!el) return;
  position.value = el.currentTime + sourceOffset.value;
  const index = cueIndexAt(props.cues, el.currentTime, { respectEnd: props.respectCueEnd });
  if (index !== activeIndex.value) setActive(index);
  checkBoundary();
}

function loop() {
  sync();
  frame = playing.value ? requestAnimationFrame(loop) : 0;
}

async function play() {
  const el = audio.value;
  if (!el) return;
  if (props.learning && mode.value !== 'continuous' && (completed.value || selectedIndex.value < 0)) {
    return selectCue(selectedIndex.value >= 0 ? selectedIndex.value : Math.max(0, activeIndex.value), { scroll: false, autoplay: true });
  }
  try {
    await el.play();
    blocked.value = false;
  } catch (error) {
    // 瀏覽器不讓自動播放時停在原處，等讀者按播放。
    if (error?.name === 'NotAllowedError') blocked.value = true;
  }
}

function pause() {
  resumeSeekIntent = false;
  clearBoundary();
  audio.value?.pause();
}

function toggle() {
  if (playing.value) pause();
  else if (props.learning && completed.value && mode.value === 'single' && selectedIndex.value < props.cues.length - 1) nextCue();
  else play();
}

function waitForMedia(el, type, generation) {
  return new Promise(resolve => {
    let timer;
    const finish = ok => {
      clearTimeout(timer);
      el.removeEventListener(type, ready);
      el.removeEventListener('error', failed);
      if (cancelMediaWait === cancel) cancelMediaWait = () => {};
      resolve(ok && generation === seekGeneration);
    };
    const ready = () => finish(true), failed = () => finish(false), cancel = () => finish(false);
    cancelMediaWait = cancel;
    el.addEventListener(type, ready, {once:true});
    el.addEventListener('error', failed, {once:true});
    timer = setTimeout(failed, 10000);
  });
}
function seek(seconds, { autoplay = false, scroll = true, instant = false, accurate = false } = {}) {
  const el = audio.value;
  const t = Math.max(0, Math.min(seconds, total.value || seconds));
  const generation = ++seekGeneration;
  cancelMediaWait();
  position.value = t;
  following.value = true;
  setActive(cueIndexAt(props.cues, t, { respectEnd: props.respectCueEnd }), { scroll, instant });
  if (!el) return Promise.resolve(false);
  if (!accurate && !props.clipBaseUrl) { el.currentTime = t; if (autoplay) play(); return Promise.resolve(true); }
  const resume = autoplay || playing.value || resumeSeekIntent;
  resumeSeekIntent = resume;
  if (playing.value) el.pause();
  return (async () => {
    if (props.clipBaseUrl) {
      const cue=props.cues[selectedIndex.value];
      const end=mode.value === 'continuous' ? total.value : Math.max(t+.001,cue?.stopAt ?? cue?.end ?? total.value);
      const url=new URL(props.clipBaseUrl,window.location.href);url.searchParams.set('start',String(t));url.searchParams.set('end',String(end));
      sourceOffset.value=t;
      const loaded=waitForMedia(el,'loadedmetadata',generation);
      el.src=url.href;el.load();
      if(!await loaded)return false;
      if(el.readyState<3 && !await waitForMedia(el,'canplay',generation))return false;
      if(generation!==seekGeneration)return false;
      resumeSeekIntent=false;
      if(resume)await play();
      return true;
    }
    if (el.readyState < 1) {
      const loaded = waitForMedia(el, 'loadedmetadata', generation);
      el.load();
      if (!await loaded) return false;
    }
    if (generation !== seekGeneration) return false;
    const moved = Math.abs(el.currentTime - t) > 0.00001;
    if (moved) {
      const settled = waitForMedia(el, 'seeked', generation);
      el.currentTime = t;
      if (el.seeking) { if (!await settled) return false; }
      else cancelMediaWait();
    }
    if (generation !== seekGeneration) return false;
    resumeSeekIntent=false;
    if (resume) await play();
    return true;
  })();
}

function seekBy(delta) {
  seek(position.value + delta, { scroll: following.value });
}

function applyRate() {
  const el = audio.value;
  if (!el) return;
  // defaultPlaybackRate 一併設：媒體重新載入時 playbackRate 會被重設成它。
  el.defaultPlaybackRate = rate.value;
  el.playbackRate = rate.value;
  el.preservesPitch = true;
  clearBoundary();
  if (playing.value) checkBoundary();
}

function setRate(value, { persist = true } = {}) {
  rate.value = clampRate(value);
  if (persist) writeStoredRate(browserStorage(window), rate.value, props.rateKey);
}

watch(rate, applyRate);

async function copyLink() {
  const cue = activeCue.value ?? props.cues[0];
  if (!cue) return;
  const text = cueShareUrl(window.location.href, cue);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    window.prompt('本句連結', text);
  }
  copied.value = true;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copied.value = false;
  }, 1800);
}

function returnToPlayback() {
  following.value = true;
  scrollToActive(false);
}

function onTrackPointer(event) {
  const rect = track.value?.getBoundingClientRect();
  if (!rect || !total.value) return;
  const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  const seconds = ratio * total.value;
  if (props.learning && mode.value !== 'continuous') {
    selectedIndex.value = Math.max(0, cueIndexAt(props.cues, seconds));
    completed.value = false;
  }
  seek(seconds, { scroll: true });
  clearBoundary();
  if (playing.value) checkBoundary();
}

function onTrackDown(event) {
  endDrag();
  onTrackPointer(event);
  const move = (e) => onTrackPointer(e);
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    endDrag = () => {};
  };
  endDrag = up;
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}

function onTrackKey(event) {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') return; // 交給全頁快捷鍵
  if (event.key === 'Home') {
    event.preventDefault();
    seek(0);
  }
  if (event.key === 'End') {
    event.preventDefault();
    seek(total.value - 1);
  }
}

// 點 cue 或時間碼就跳到該 cue 開頭並播放。選取文字時不跳，編註浮卡的標記也不跳。
function onClick(event) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  const link = target.closest('[data-cue-link]');
  if (link) {
    const index = indexByAnchor.value.get(link.getAttribute('data-cue-link'));
    if (index === undefined) return;
    event.preventDefault();
    selectCue(index, { autoplay: true, scroll: false });
    return;
  }
  if (target.closest('[role="button"], a, button, [data-no-seek]')) return;
  const cueEl = target.closest('[data-cue]');
  if (!cueEl) return;
  const selection = window.getSelection?.();
  if (selection && !selection.isCollapsed && selection.toString().trim()) return;
  const index = indexByAnchor.value.get(cueEl.id);
  if (index === undefined) return;
  selectCue(index, { autoplay: true, scroll: false });
}

function onKey(event) {
  if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
  const rateDelta = rateKeyDelta(event);
  if (rateDelta) {
    event.preventDefault();
    setRate(stepRate(rate.value, rateDelta));
    return;
  }
  const onControl =
    event.target instanceof Element && event.target.closest('button, a, [role="button"]');
  if (event.key === ' ' || event.code === 'Space') {
    if (onControl) return;
    event.preventDefault();
    toggle();
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    seekBy(-props.seekStep);
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    seekBy(props.seekStep);
  } else if (['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
    stopFollowing();
  }
}

// 讀者自己捲動（滾輪、觸控、鍵盤捲頁）就停止跟隨；程式捲動不算。
function stopFollowing() {
  if (playing.value || position.value > 0) following.value = false;
}

const media = {
  play: () => {
    playing.value = true;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(loop);
    checkBoundary();
  },
  pause: () => {
    clearBoundary();
    playing.value = false;
    sync();
  },
  ended: () => {
    if ((props.wholeFile || props.clipBaseUrl) && mode.value === 'repeat' && selectedIndex.value>=0) { playing.value=false; cancelAnimationFrame(frame); selectCue(selectedIndex.value,{autoplay:true,scroll:following.value}); return; }
    if(props.learning && mode.value === 'single')completed.value=true;
    clearBoundary();
    playing.value = false;
    cancelAnimationFrame(frame);
    sync();
  },
  loadedmetadata: () => {
    if (props.clipBaseUrl) knownDuration.value = props.duration;
    else if (Number.isFinite(audio.value.duration)) knownDuration.value = audio.value.duration;
    applyRate();
  },
  timeupdate: () => {
    checkBoundary();
    if (!playing.value) sync();
  },
};

let scopeEl = null;
onMounted(async () => {
  const el = audio.value;
  for (const [name, fn] of Object.entries(media)) el.addEventListener(name, fn);
  const stored = readStoredRate(browserStorage(window), props.rateKey);
  if (stored !== null) rate.value = stored;
  applyRate();
  scopeEl = document.querySelector(props.scope) ?? document.body;
  scopeEl.addEventListener('click', onClick);
  window.addEventListener('keydown', onKey);
  window.addEventListener('wheel', stopFollowing, { passive: true });
  window.addEventListener('touchmove', stopFollowing, { passive: true });

  // 播放列的實際高度寫成 --cue-player-h，頁面據此留底部空白、把其他固定在底部的元件往上移。
  if (typeof ResizeObserver !== 'undefined') {
    resize = new ResizeObserver(() =>
      document.documentElement.style.setProperty('--cue-player-h', `${root.value.offsetHeight}px`),
    );
    resize.observe(root.value);
  }
  await nextTick();
  const params = new URLSearchParams(window.location.search);
  const t = parseTimeParam(params.get('t'));
  const hashAnchor = anchorFromHash(window.location.hash);
  if (t !== null) {
    const index = hashAnchor ? indexByAnchor.value.get(hashAnchor) : undefined;
    if (index !== undefined) selectCue(index, { autoplay: props.autoplayFromUrl, scroll: true, instant: true });
    else seek(t, { autoplay: props.autoplayFromUrl, scroll: true, instant: true });
  } else if (hashAnchor && indexByAnchor.value.has(hashAnchor)) {
    const cue = props.cues[indexByAnchor.value.get(hashAnchor)];
    selectCue(indexByAnchor.value.get(hashAnchor), { scroll: true, instant: true });
  }
});

onBeforeUnmount(() => {
  seekGeneration++;
  cancelMediaWait();
  clearBoundary();
  endDrag();
  audio.value?.pause();
  cancelAnimationFrame(frame);
  clearTimeout(copiedTimer);
  const el = audio.value;
  if (el) for (const [name, fn] of Object.entries(media)) el.removeEventListener(name, fn);
  scopeEl?.removeEventListener('click', onClick);
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('wheel', stopFollowing);
  window.removeEventListener('touchmove', stopFollowing);
  activeEl.value?.classList.remove('cue-active');
  resize?.disconnect();
  document.documentElement.style.removeProperty('--cue-player-h');
});

defineExpose({ seek, play, pause, toggle, selectCue, nextCue, mode });
</script>

<template>
  <div
    ref="root"
    :data-source-offset="sourceOffset"
    :data-position="position"
    class="cue-player fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper"
    role="region"
    aria-label="音訊播放"
  >
    <audio ref="audio" :src="src" preload="none" />
    <div
      class="mx-auto flex max-w-[86rem] flex-wrap items-center gap-x-1 gap-y-0 px-4 py-1 sm:flex-nowrap sm:px-6 lg:px-10 xl:px-16"
    >
      <div
        ref="track"
        class="cue-track order-first h-4 w-full cursor-pointer sm:order-none sm:w-auto sm:flex-1"
        role="slider"
        tabindex="0"
        aria-label="播放位置"
        :aria-valuemin="0"
        :aria-valuemax="Math.round(total)"
        :aria-valuenow="Math.round(position)"
        :aria-valuetext="`${formatClock(position)}／${formatClock(total)}`"
        @pointerdown="onTrackDown"
        @keydown="onTrackKey"
        ><div class="cue-track-rail"
          ><div class="cue-track-fill" :style="{ width: `${progress * 100}%` }" /></div
      ></div>
      <button
        type="button"
        class="cue-btn order-first sm:order-first"
        :aria-label="playing ? '暫停' : learning && completed && mode === 'single' && selectedIndex < cues.length - 1 ? '播放下一句' : '播放'"
        @click="toggle"
        ><Pause v-if="playing" :size="18" /><Play v-else :size="18"
      /></button>
      <button v-if="learning" type="button" class="cue-btn" aria-label="下一句" :disabled="selectedIndex >= cues.length - 1" @click="nextCue"><SkipForward :size="18" /></button>
      <label v-if="learning" class="cue-mode-wrap"><span>模式</span><select :value="mode" class="cue-mode" aria-label="播放模式" @change="setMode"><option value="continuous">連播</option><option value="single">{{ singleLabel }}</option><option value="repeat">重複</option></select></label>
      <span class="shrink-0 font-accent text-token-xs tabular-nums text-ink-muted"
        >{{ formatClock(position) }}<span class="max-sm:hidden">／{{ formatClock(total) }}</span></span
      >
      <span class="flex-1 sm:hidden" />
      <RateControl :presets="learning ? [0.5, 0.65, 0.75, 0.9, 1, 1.25] : undefined" :model-value="rate" @update:model-value="setRate" />
      <button
        type="button"
        class="cue-btn cue-share text-token-xs max-sm:hidden"
        aria-label="複製本句連結"
        @click="copyLink"
        ><Link2 :size="15" /><span class="ml-1 max-sm:hidden">{{
          copied ? '已複製' : '本句連結'
        }}</span
        ><span v-if="copied" class="ml-1 sm:hidden">已複製</span></button
      >
      <button
        type="button"
        :style="{ visibility: showReturn ? 'visible' : 'hidden' }"
        :disabled="!showReturn"
        :tabindex="showReturn ? 0 : -1"
        :aria-hidden="!showReturn"
        class="cue-btn cue-return text-token-xs text-accent"
        aria-label="回到播放位置"
        @click="returnToPlayback"
        ><LocateFixed :size="18" /></button
      >
    </div>
    <p v-if="blocked" class="sr-only" aria-live="polite">瀏覽器未允許自動播放，請按播放鍵。</p>
  </div>
</template>

<style>
.cue-mode-wrap { display:inline-flex; align-items:center; gap:.25rem; flex-shrink:0; }
.cue-mode-wrap > span { font-size:.6875rem; color:var(--c-ink-faint); }
.cue-mode { background: var(--c-paper); color: var(--c-ink-muted); font: inherit; font-size: .8125rem; min-height: 44px; max-width: 4rem; }
.cue-player .cue-btn {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  min-height: 2.75rem;
  padding: 0 0.4rem;
  color: var(--c-ink-muted);
  border-radius: var(--radius-sm, 4px);
  transition: color 120ms ease;
}
.cue-player .cue-btn:hover,
.cue-player .cue-btn:focus-visible {
  color: var(--c-accent);
}
.cue-player .cue-track {
  display: flex;
  align-items: center;
  touch-action: none;
}
.cue-player .cue-track-rail {
  position: relative;
  height: 3px;
  width: 100%;
  background: var(--c-line);
  border-radius: 2px;
}
.cue-player .cue-track-fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: var(--c-accent);
  border-radius: 2px;
}
.cue-player .cue-track:focus-visible {
  outline: 2px solid var(--c-accent);
  outline-offset: 2px;
}
[data-cue] {
  cursor: pointer;
  scroll-margin: 6rem 0 8rem;
  border-radius: 2px;
  transition: background-color 160ms ease;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
[data-cue]:hover {
  background: var(--c-accent-soft);
}
[data-cue].cue-active {
  background: var(--tone-rose-bg);
}
.cue-player .cue-return { justify-content:center; width:2.5rem; flex:0 0 2.5rem; padding:0; }
@media(max-width:639px) { .cue-player .cue-share { display:none; } }
</style>
