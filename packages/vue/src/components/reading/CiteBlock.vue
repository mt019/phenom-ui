<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import MenuButton from './MenuButton.vue';
import SegmentedControl from './SegmentedControl.vue';
/*
 * 「引用」區：所選格式的引註文字（可選取）、一顆複製鈕、一個匯出選單。
 * formats：[{ key, label, text }]，第一項預設顯示；多於一種時以 SegmentedControl 切換。
 * downloads：[{ label, filename, mime, text }]，列在「匯出」選單，點選後以 Blob 與 a[download] 下載；
 * 沒有項目時不畫匯出鈕。title：區塊標題，預設「引用」；傳空字串時不畫標題與上框線，
 * 供放進已有「引用」標題的折疊面板。
 * 複製成功後按鈕字改為「已複製」約 1.5 秒，狀態字放在 aria-live 區。互動層用 ui-vue 既有的 Reka 元件，
 * 不手刻下拉。外觀只用上框線與引文左側細線，不畫整圈外框。
 */
type Format = { key: string; label: string; text: string };
type Download = { label: string; filename: string; mime: string; text: string };
const props = withDefaults(
  defineProps<{ formats: Format[]; downloads?: Download[]; title?: string }>(),
  { downloads: () => [], title: '引用' },
);
const current = ref(props.formats[0]?.key ?? '');
watch(
  () => props.formats,
  (list) => {
    if (!list.some((f) => f.key === current.value)) current.value = list[0]?.key ?? '';
  },
);
const shown = computed(() => props.formats.find((f) => f.key === current.value) ?? props.formats[0]);
const state = ref<'idle' | 'done' | 'failed'>('idle');
let timer: ReturnType<typeof setTimeout> | undefined;
function flash(next: 'done' | 'failed') {
  state.value = next;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    state.value = 'idle';
  }, 1500);
}
async function copy() {
  const text = shown.value?.text;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    flash('done');
  } catch {
    flash('failed');
  }
}
function save(d: Download, close: () => void) {
  const url = URL.createObjectURL(new Blob([d.text], { type: d.mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = d.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  close();
}
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
const BTN =
  'phenom-focusable min-h-8 rounded-token-md border border-line bg-paper px-2.5 py-1.5 text-token-xs text-ink-muted transition-colors duration-fast hover:border-ink-faint';
</script>
<template>
  <section :class="['font-ui', title ? 'border-t border-line-soft pt-3' : '']" :aria-label="title || '引用'">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h2 v-if="title" class="mr-auto text-token-sm font-bold text-ink">{{ title }}</h2>
      <SegmentedControl
        v-if="formats.length > 1"
        v-model="current"
        :options="formats.map((f) => ({ value: f.key, label: f.label }))"
        :aria-label="(title || '引用') + '格式'"
      />
      <button type="button" :class="BTN" data-cite-copy @click="copy">
        {{ state === 'done' ? '已複製' : state === 'failed' ? '無法複製' : '複製' }}
      </button>
      <MenuButton v-if="downloads.length" label="匯出" panel-label="匯出格式">
        <template #default="{ close }">
          <ul class="flex flex-col">
            <li v-for="d in downloads" :key="d.filename">
              <button
                type="button"
                class="phenom-focusable w-full rounded-token-sm px-2.5 py-1.5 text-left text-token-sm text-ink hover:bg-accent-soft"
                @click="save(d, close)"
              >
                {{ d.label }}
              </button>
            </li>
          </ul>
        </template>
      </MenuButton>
    </div>
    <p
      v-if="shown"
      class="mt-3 select-text border-l-2 border-line pl-3 text-token-sm leading-relaxed text-ink"
      data-cite-text
    >
      {{ shown.text }}
    </p>
    <span class="sr-only" aria-live="polite">{{
      state === 'done' ? '已複製引用' : state === 'failed' ? '無法複製引用' : ''
    }}</span>
  </section>
</template>
