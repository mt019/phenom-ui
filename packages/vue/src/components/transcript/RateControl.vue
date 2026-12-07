<script setup>
// 播放速度控制：按鈕顯示目前速度，點開浮層（桌面錨在按鈕上方，窄螢幕與觸控裝置為底部面板）。
// 只認 modelValue（倍速）並回報 update:modelValue；儲存與套用到 <audio> 由 CuePlayer 處理。
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { Minus, Plus } from 'lucide-vue-next';
import {
  RATE_MAX,
  RATE_MIN,
  RATE_PRESETS,
  RATE_STEP,
  clampRate,
  formatRate,
  stepRate,
} from './cueTime.js';

const props = defineProps({ modelValue: { type: Number, default: 1 }, presets: { type: Array, default: () => RATE_PRESETS } });
const emit = defineEmits(['update:modelValue']);

const open = ref(false);
const root = ref();
const trigger = ref();
const panel = ref();

const label = (rate) => formatRate(rate);

function set(value) {
  emit('update:modelValue', clampRate(value));
}

function onRange(event) {
  set(event.target.value);
}

async function show() {
  open.value = true;
  await nextTick();
  panel.value?.querySelector('button, input')?.focus();
}

function close({ refocus = true } = {}) {
  if (!open.value) return;
  open.value = false;
  if (refocus) trigger.value?.focus();
}

function toggle() {
  if (open.value) close();
  else show();
}

function onPanelKey(event) {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    close();
  }
}

function onOutside(event) {
  if (root.value && !root.value.contains(event.target)) close({ refocus: false });
}

function onFocusOut(event) {
  const next = event.relatedTarget;
  if (open.value && next instanceof Node && !root.value.contains(next)) close({ refocus: false });
}

watch(open, (value) => {
  if (typeof document === 'undefined') return;
  if (value) document.addEventListener('pointerdown', onOutside, true);
  else document.removeEventListener('pointerdown', onOutside, true);
});

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') document.removeEventListener('pointerdown', onOutside, true);
});
</script>

<template>
  <div ref="root" class="rate-control" @keydown="onPanelKey" @focusout="onFocusOut">
    <button
      ref="trigger"
      type="button"
      class="cue-btn font-accent text-token-xs tabular-nums"
      :aria-label="`播放速度 ${label(props.modelValue)} 倍`"
      aria-haspopup="dialog"
      :aria-expanded="open"
      @click="toggle"
      >{{ label(props.modelValue) }}×</button
    >
    <Transition name="rate-pop">
      <div v-if="open" ref="panel" class="rate-panel" role="dialog" aria-label="播放速度">
        <div class="rate-presets" role="group" aria-label="常用速度">
          <button
            v-for="preset in props.presets"
            :key="preset"
            type="button"
            class="rate-chip"
            :aria-pressed="props.modelValue === preset"
            @click="set(preset)"
            >{{ label(preset) }}×</button
          >
        </div>
        <div class="rate-fine">
          <button
            type="button"
            class="rate-step"
            aria-label="減慢 0.05 倍"
            :disabled="props.modelValue <= RATE_MIN"
            @click="set(stepRate(props.modelValue, -RATE_STEP))"
            ><Minus :size="16"
          /></button>
          <button
            type="button"
            class="rate-value font-accent tabular-nums"
            aria-label="回到 1 倍"
            @click="set(1)"
            >{{ label(props.modelValue) }}×</button
          >
          <button
            type="button"
            class="rate-step"
            aria-label="加快 0.05 倍"
            :disabled="props.modelValue >= RATE_MAX"
            @click="set(stepRate(props.modelValue, RATE_STEP))"
            ><Plus :size="16"
          /></button>
        </div>
        <input
          class="rate-range"
          type="range"
          :min="RATE_MIN"
          :max="RATE_MAX"
          :step="RATE_STEP"
          :value="props.modelValue"
          aria-label="播放速度"
          :aria-valuetext="`${label(props.modelValue)} 倍`"
          @input="onRange"
        />
        <p class="rate-hint font-accent">快捷鍵 &lt; 減慢，&gt; 加快</p>
      </div>
    </Transition>
  </div>
</template>

<style>
.rate-control {
  position: relative;
  flex-shrink: 0;
}
.cue-player .rate-panel {
  position: absolute;
  right: 0;
  bottom: calc(100% + 0.75rem);
  z-index: 50;
  width: 18rem;
  padding: 0.75rem 0.875rem 0.625rem;
  background: var(--c-surface-raised, var(--c-paper));
  border-left: 3px solid var(--c-accent);
  border-radius: var(--radius-sm, 4px);
  color: var(--c-ink);
}
.cue-player .rate-presets {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 0.25rem;
}
.cue-player .rate-chip,
.cue-player .rate-step,
.cue-player .rate-value {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2rem;
  font-size: 0.8125rem;
  color: var(--c-ink-muted);
  border-radius: var(--radius-sm, 4px);
  transition:
    color 150ms cubic-bezier(0.2, 0, 0, 1),
    background-color 150ms cubic-bezier(0.2, 0, 0, 1);
}
.cue-player .rate-chip:hover,
.cue-player .rate-step:hover:not(:disabled),
.cue-player .rate-value:hover {
  color: var(--c-accent);
  background: var(--c-accent-soft);
}
.cue-player .rate-chip[aria-pressed='true'] {
  color: var(--c-accent);
  background: var(--c-accent-soft);
  font-weight: 600;
}
.cue-player .rate-chip:focus-visible,
.cue-player .rate-step:focus-visible,
.cue-player .rate-value:focus-visible,
.cue-player .rate-range:focus-visible {
  outline: 2px solid var(--c-accent);
  outline-offset: 2px;
}
.cue-player .rate-step:disabled {
  color: var(--c-ink-faint);
  cursor: default;
}
.cue-player .rate-fine {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 0.5rem;
}
.cue-player .rate-step {
  width: 2rem;
}
.cue-player .rate-value {
  min-width: 4rem;
  font-size: 0.9375rem;
}
.cue-player .rate-range {
  display: block;
  width: 100%;
  margin: 0.25rem 0 0;
  accent-color: var(--c-accent);
  cursor: pointer;
}
.cue-player .rate-hint {
  margin: 0.375rem 0 0;
  font-size: var(--text-xs, 0.75rem);
  color: var(--c-ink-faint);
}

/* 桌面進出：200ms，MD3 標準曲線，自按鈕上方 6px 淡入。 */
.rate-pop-enter-active,
.rate-pop-leave-active {
  transition:
    opacity 200ms cubic-bezier(0.2, 0, 0, 1),
    transform 200ms cubic-bezier(0.2, 0, 0, 1);
}
.rate-pop-enter-from,
.rate-pop-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

/* 窄螢幕與觸控：底部面板，觸控目標至少 44px，上緣一條細線代替框。 */
@media (max-width: 639px), (pointer: coarse) {
  .cue-player .rate-panel {
    position: fixed;
    inset: auto 0 0 0;
    width: auto;
    padding: 1rem 1rem calc(1rem + env(safe-area-inset-bottom, 0px));
    border-left: 0;
    border-top: 2px solid var(--c-accent);
    border-radius: 0;
    background: var(--c-paper);
  }
  .cue-player .rate-presets {
    grid-template-columns: repeat(3, 1fr);
    gap: 0.375rem;
  }
  .cue-player .rate-chip,
  .cue-player .rate-step,
  .cue-player .rate-value {
    min-height: 2.75rem;
    font-size: 0.9375rem;
  }
  .cue-player .rate-step {
    width: 2.75rem;
  }
  .cue-player .rate-range {
    height: 2.75rem;
  }
  .cue-player .rate-hint {
    display: none;
  }
  .rate-pop-enter-active,
  .rate-pop-leave-active {
    transition-duration: 280ms;
  }
  .rate-pop-enter-from,
  .rate-pop-leave-to {
    transform: translateY(100%);
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rate-pop-enter-active,
  .rate-pop-leave-active {
    transition: opacity 120ms linear;
  }
  .rate-pop-enter-from,
  .rate-pop-leave-to,
  .rate-pop-enter-from,
  .rate-pop-leave-to {
    transform: none;
    opacity: 0;
  }
}
</style>
