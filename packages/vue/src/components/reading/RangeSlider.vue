<script setup lang="ts">
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui';
/*
 * 單值滑桿（「查某年在任者」選年份這類）。站端不得用原生 <input type="range">：它的軌道與
 * 拇指吃瀏覽器預設色（Chrome 為藍），不走站上色票（2026-12-14 站主看到 cc 任期頁的藍色滑桿）。
 * 互動層用 Reka UI 的 Slider：方向鍵、Home／End、PageUp／PageDown、拖曳與點軌道跳值都由它負責，
 * aria-valuenow 等屬性也由它帶。
 * modelValue 為 null 時拇指停在 max（「未選」的顯示位置），但不發事件。
 * trackClass、rangeClass、thumbClass：給了就取代預設外觀。
 */
const props = withDefaults(
  defineProps<{
    modelValue: number | null;
    min: number;
    max: number;
    step?: number;
    ariaLabel: string;
    rootClass?: string;
    trackClass?: string;
    rangeClass?: string;
    thumbClass?: string;
  }>(),
  { step: 1 },
);
const emit = defineEmits<{ (e: 'update:modelValue', value: number): void }>();
function pick(v: number[] | undefined) {
  const n = v?.[0];
  if (typeof n === 'number' && n !== props.modelValue) emit('update:modelValue', n);
}
const TRACK = 'relative h-1 grow rounded-full bg-line';
const RANGE = 'absolute h-full rounded-full bg-accent';
const THUMB =
  'phenom-focusable block h-4 w-4 rounded-full border-2 border-accent bg-paper transition-transform duration-fast hover:scale-110';
</script>
<template>
  <SliderRoot
    :model-value="[modelValue ?? max]"
    :min="min"
    :max="max"
    :step="step"
    :class="['relative flex h-6 touch-none select-none items-center', props.rootClass ?? 'w-full']"
    @update:model-value="pick"
    ><SliderTrack :class="props.trackClass ?? TRACK"
      ><SliderRange :class="props.rangeClass ?? RANGE" /></SliderTrack
    ><SliderThumb :aria-label="ariaLabel" :class="props.thumbClass ?? THUMB"
  /></SliderRoot>
</template>
