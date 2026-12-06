<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { Info } from 'lucide-vue-next';
import HoverCard from './HoverCard.vue';
/*
 * 側邊的小時間軸：一年一格，縱向均分（每格間距封頂），刻度長度依該年件數（對數，少的也看得見），
 * 點一下或沿軸拖曳到某年放開即跳到該年；activeKey 標出目前讀到的年；滑過顯示「1938 年　72 封」。
 * 鍵盤：上下鍵逐格、PageUp／PageDown 十格、Home／End 兩端，Enter 跳轉。
 * items：[{ key, label, count, href }]，依顯示次序；跳轉發 jump 事件（呼叫端決定換頁或捲動）。
 * 參照 phenom-court 的 TimeRail.jsx（案件索引右欄）：同為均分縱軸、對數刻度、焦點圓點與浮標；
 * 差在不畫時代淡色帶（大塊底色）、焦點不做阻尼滑動（由 activeKey 決定）、件數單位可換（unit）、
 * 滑鼠也可拖曳。色只用 tokens（ink、line、accent）。
 * caption：軸上方的標示（寫清楚數的是什麼，例如「《遺札》所收函數」）；插槽 info 放進旁邊的 ⓘ。
 * 對照軌：items 帶 compare（另一來源的件數，例如他處所藏）時，在脊柱左側另畫一組刻度；
 * 沒有任何一項帶 compare 就不畫。compareLabel 是浮標上對照數的名稱。
 */
const props = withDefaults(
  defineProps<{
    items: Array<{ key: string; label: string; count: number; href?: string; compare?: number }>;
    caption?: string;
    compareLabel?: string;
    activeKey?: string | null;
    unit?: string;
    label?: string;
    compact?: boolean;
  }>(),
  { activeKey: null, unit: '件', label: '時間軸', compact: false, caption: '', compareLabel: '' },
);
const emit = defineEmits<{ (e: 'jump', item: any): void }>();
const PAD = 8;
const MAX_STEP = 14;
const wrap = ref<HTMLElement>();
const height = ref(0);
const hover = ref<number | null>(null);
let dragging = false;
let ro: ResizeObserver | undefined;
onMounted(() => {
  const measure = () => (height.value = wrap.value?.clientHeight ?? 0);
  ro = new ResizeObserver(measure);
  if (wrap.value) ro.observe(wrap.value);
  measure();
});
onBeforeUnmount(() => ro?.disconnect());

const n = computed(() => props.items.length);
const step = computed(() => (n.value ? Math.min((height.value - 2 * PAD) / n.value, MAX_STEP) : 0));
const yFor = (i: number) => PAD + (i + 0.5) * step.value;
const max = computed(() => Math.max(1, ...props.items.map((it) => it.count)));
const tick = (c: number) => {
  const lo = Math.log10(0.72);
  const hi = Math.log10(max.value) + 0.04;
  const f = Math.max(0, Math.min(1, (Math.log10(Math.max(1, c)) - lo) / (hi - lo)));
  return (props.compact ? 3 : 4) + (props.compact ? 15 : 22) * f;
};
const activeIdx = computed(() => props.items.findIndex((it) => it.key === props.activeKey));
const shownIdx = computed(() =>
  hover.value != null ? hover.value : activeIdx.value >= 0 ? activeIdx.value : null,
);
const shown = computed(() => (shownIdx.value != null ? props.items[shownIdx.value] : null));

const idxAt = (e: PointerEvent | MouseEvent) => {
  const r = wrap.value!.getBoundingClientRect();
  return Math.max(
    0,
    Math.min(n.value - 1, Math.round((e.clientY - r.top - PAD) / step.value - 0.5)),
  );
};
function down(e: PointerEvent) {
  dragging = true;
  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  hover.value = idxAt(e);
}
function move(e: PointerEvent) {
  if (dragging || e.pointerType !== 'touch') hover.value = idxAt(e);
}
function up(e: PointerEvent) {
  if (!dragging) return;
  dragging = false;
  const i = idxAt(e);
  hover.value = e.pointerType === 'touch' ? null : i;
  emit('jump', props.items[i]);
}
function leave(e: PointerEvent) {
  if (!dragging && e.pointerType !== 'touch') hover.value = null;
}
function key(e: KeyboardEvent) {
  const cur = hover.value ?? (activeIdx.value >= 0 ? activeIdx.value : 0);
  const d = ({ ArrowUp: -1, ArrowDown: 1, PageUp: -10, PageDown: 10 } as Record<string, number>)[
    e.key
  ];
  let next: number | null = null;
  if (d != null) next = Math.max(0, Math.min(n.value - 1, cur + d));
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = n.value - 1;
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    emit('jump', props.items[cur]);
    return;
  }
  if (next == null) return;
  e.preventDefault();
  hover.value = next;
}
const SPINE = 10;
const slots = defineSlots<{ info?: () => any }>();
const hasCompare = computed(() => props.items.some((it) => typeof it.compare === 'number'));
const LEFT = computed(() => (hasCompare.value ? 30 : 0));
</script>
<template>
  <div class="flex h-full w-full flex-col"
    ><p v-if="caption" class="mb-1 flex items-center gap-1 text-token-xs text-ink-muted"
      ><span>{{ caption }}</span
      ><HoverCard
        v-if="slots.info"
        :label="`${caption}的說明`"
        :width="300"
        class-name="cursor-pointer rounded-full p-0.5 text-ink-faint transition-colors duration-fast hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        ><Info :size="13" aria-hidden="true" /><template #card
          ><div class="text-token-xs leading-relaxed text-ink-muted"
            ><slot name="info" /></div></template></HoverCard></p
    ><div
      ref="wrap"
      class="relative min-h-0 w-full flex-1 cursor-pointer touch-none select-none rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-accent"
      role="slider"
      tabindex="0"
      :aria-label="label"
      :aria-valuetext="shown ? `${shown.label}　${shown.count} ${unit}` : undefined"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointerleave="leave"
      @pointercancel="hover = null"
      @keydown="key"
      @blur="hover = null"
      ><template v-if="step > 0"
        ><div
          aria-hidden="true"
          class="absolute bottom-0 top-0 w-px bg-line"
          :style="{ right: `${SPINE}px` }"
        ></div
        ><div
          v-for="(it, i) in items"
          :key="it.key"
          aria-hidden="true"
          :class="[
            'absolute -translate-y-1/2 rounded-[2px]',
            i === shownIdx ? 'h-[2.5px] bg-accent' : 'h-[1.5px] bg-ink-muted opacity-60',
          ]"
          :style="{ right: `${SPINE}px`, top: `${yFor(i)}px`, width: `${tick(it.count)}px` }"
        ></div
        ><template v-if="hasCompare"
          ><div
            v-for="(it, i) in items"
            :key="`c-${it.key}`"
            v-show="typeof it.compare === 'number' && it.compare > 0"
            aria-hidden="true"
            class="absolute h-[1.5px] -translate-y-1/2 rounded-[2px] bg-ink-faint opacity-60"
            :style="{
              left: `${LEFT - tick(it.compare ?? 0)}px`,
              top: `${yFor(i)}px`,
              width: `${tick(it.compare ?? 0)}px`,
            }"
          ></div></template
        ><span
          v-for="(it, i) in items"
          v-show="i % 10 === 0 && !compact"
          :key="`l-${it.key}`"
          aria-hidden="true"
          class="absolute -translate-y-1/2 text-[10px] tabular-nums text-ink-faint"
          :style="{ right: `${SPINE + 30}px`, top: `${yFor(i)}px` }"
          >{{ it.label }}</span
        ><template v-if="shown"
          ><div
            aria-hidden="true"
            class="pointer-events-none absolute h-[7px] w-[7px] -translate-y-1/2 rounded-full bg-accent ring-2 ring-paper"
            :style="{ right: `${SPINE - 3}px`, top: `${yFor(shownIdx!)}px` }"
          ></div
          ><div
            v-if="hover != null"
            class="pointer-events-none absolute z-20 flex -translate-y-1/2 items-baseline gap-1.5 whitespace-nowrap rounded-token-sm border border-line bg-surface-raised px-2 py-0.5 shadow-token-md"
            :style="{ right: `${SPINE + 12}px`, top: `${yFor(shownIdx!)}px` }"
            ><span class="text-token-xs font-bold tabular-nums text-ink">{{ shown.label }}</span
            ><span class="text-[10.5px] tabular-nums text-ink-muted"
              >{{ shown.count }} {{ unit }}</span
            ><span
              v-if="hasCompare && typeof shown.compare === 'number'"
              class="text-[10.5px] tabular-nums text-ink-faint"
              >{{ compareLabel }} {{ shown.compare }}</span
            ></div
          ></template
        ></template
      ></div
    ></div
  >
</template>
