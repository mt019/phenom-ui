<script setup lang="ts">
import { ref } from 'vue';
import { Info, Search, X } from 'lucide-vue-next';
import HoverCard from './HoverCard.vue';
/*
 * 頁內檢索框（欄目範圍檢索、檢索頁）。打字稍停即送 search 事件；輸入法組字期間不送
 * （compositionstart 到 compositionend），組字中的 Enter（isComposing、keyCode 229）跳過；
 * Enter 與送出鈕立即送。框旁的 ⓘ 收這一頁的範圍、比對方式與注意事項（插槽 info），滑過、聚焦或
 * 點擊開啟、Esc 關閉，頁面上不留成段說明（站主 12-07 站群全局：檢索頁第一眼就是檢索框）。
 * 頂列的全站檢索與下拉預覽是 HeaderSearch。初版寫於 phenom-zhujiahua 的 ZhuSearchBox.vue。
 */
const props = withDefaults(
  defineProps<{
    value?: string;
    placeholder?: string;
    infoLabel?: string;
    submitLabel?: string;
    delay?: number;
    className?: string;
  }>(),
  { value: '', placeholder: '檢索…', infoLabel: '檢索說明', submitLabel: '檢索', delay: 400 },
);
const emit = defineEmits<{ (e: 'search', value: string): void }>();
const slots = defineSlots<{ info?: () => any }>();
const draft = ref(props.value);
const input = ref<HTMLInputElement>();
let composing = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** 外部改了查詢（網址回上一頁等）時由呼叫端同步進框。 */
defineExpose({ set: (v: string) => (draft.value = v) });
function send(now = false) {
  clearTimeout(timer);
  if (composing) return;
  if (now) emit('search', draft.value);
  else timer = setTimeout(() => emit('search', draft.value), props.delay);
}
function onInput(e: Event) {
  draft.value = (e.target as HTMLInputElement).value;
  send();
}
function onCompositionEnd(e: Event) {
  composing = false;
  draft.value = (e.target as HTMLInputElement).value;
  send();
}
function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
  e.preventDefault();
  send(true);
}
function clear() {
  draft.value = '';
  send(true);
  input.value?.focus();
}
</script>
<template>
  <form
    role="search"
    :class="['flex min-w-0 flex-1 items-center gap-2', className]"
    @submit.prevent="send(true)"
    ><div class="relative min-w-0 flex-1"
      ><Search
        :size="16"
        class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" /><input
        ref="input"
        type="search"
        enterkeyhint="search"
        :value="draft"
        :placeholder="placeholder"
        :aria-label="placeholder"
        class="w-full rounded-token-md border border-line bg-surface-raised py-2 pl-9 pr-9 text-token-sm text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
        @input="onInput"
        @compositionstart="composing = true"
        @compositionend="onCompositionEnd"
        @keydown="onKeydown" /><button
        v-if="draft"
        type="button"
        aria-label="清除"
        class="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint transition-colors duration-fast hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        @click="clear"
        ><X :size="14" /></button></div
    ><button
      type="submit"
      class="shrink-0 rounded-token-md border border-line px-3 py-2 text-token-sm text-ink transition-colors duration-fast hover:border-accent hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >{{ submitLabel }}</button
    ><HoverCard
      v-if="slots.info"
      :label="infoLabel"
      :width="380"
      class-name="shrink-0 cursor-pointer rounded-full p-1 text-ink-muted transition-colors duration-fast hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      ><Info :size="18" aria-hidden="true" /><template #card
        ><div class="space-y-2 text-token-xs leading-relaxed text-ink-muted"
          ><slot name="info" /></div></template></HoverCard
  ></form>
</template>
