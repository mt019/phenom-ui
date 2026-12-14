<script setup lang="ts">
import { ref } from 'vue';
import { Info, Search, X } from 'lucide-vue-next';
import HoverCard from './HoverCard.vue';
/*
 * 頁內檢索框（欄目範圍檢索、檢索頁）。打字稍停即送 search 事件；輸入法組字期間不送
 * （compositionstart 到 compositionend），組字中的 Enter（isComposing、keyCode 229）跳過；
 * Enter 與送出鈕立即送。框旁的 ⓘ 收這一頁的範圍、比對方式與注意事項（插槽 info），滑過、聚焦或
 * 點擊開啟、Esc 關閉，頁面上不留成段說明（站主 12-07 站群全局：檢索頁第一眼就是檢索框）。
 * token：查詢不是字而是一個對象（如人物）時，以標籤顯示在框內（{ label, tag? }），旁有 ×（事件
 * clear-token）；框內不留空白（站主 12-07）。框、檢索鈕、ⓘ 同高 h-9（36px），以 items-center 共用一條中線（站主 12-08）。標籤的 × 讀作「清除人物」（tag），框內清除鈕讀作「清除檢索」。頂列的全站檢索與下拉預覽是 HeaderSearch。初版寫於 phenom-zhujiahua 的 ZhuSearchBox.vue。
 */
const props = withDefaults(
  defineProps<{
    value?: string;
    placeholder?: string;
    infoLabel?: string;
    submitLabel?: string;
    delay?: number;
    className?: string;
    token?: { label: string; tag?: string } | null;
  }>(),
  { value: '', placeholder: '檢索…', infoLabel: '檢索說明', submitLabel: '檢索', delay: 400 },
);
const emit = defineEmits<{ (e: 'search', value: string): void; (e: 'clear-token'): void }>();
const slots = defineSlots<{ info?: () => any }>();
const draft = ref(props.value);
const input = ref<HTMLInputElement>();
let composing = false as boolean;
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
    ><div
      class="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-token-md border border-line bg-surface-raised px-3 focus-within:border-accent"
      ><Search :size="16" class="pointer-events-none shrink-0 text-ink-faint" /><span
        v-if="token"
        class="flex shrink-0 items-center gap-1 rounded-token-sm bg-accent-soft py-0.5 pl-1.5 pr-1 text-token-xs text-accent"
        ><span v-if="token.tag" class="text-ink-muted">{{ token.tag }}</span
        ><span class="font-bold">{{ token.label }}</span
        ><button
          type="button"
          :aria-label="`清除${token.tag ?? '檢索'}`"
          class="rounded-full p-0.5 transition-colors duration-fast hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          @click="emit('clear-token')"
          ><X :size="12" /></button></span
      ><input
        ref="input"
        type="search"
        enterkeyhint="search"
        :value="draft"
        :placeholder="token ? '' : placeholder"
        :aria-label="placeholder"
        class="h-full min-w-0 flex-1 border-0 bg-transparent py-0 text-token-sm text-ink placeholder:text-ink-faint focus:outline-none focus-visible:outline-none focus:ring-0"
        @input="onInput"
        @compositionstart="composing = true"
        @compositionend="onCompositionEnd"
        @keydown="onKeydown" /><button
        v-if="draft"
        type="button"
        aria-label="清除檢索"
        class="shrink-0 text-ink-faint transition-colors duration-fast hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        @click="clear"
        ><X :size="14" /></button></div
    ><button
      type="submit"
      class="h-9 shrink-0 rounded-token-md border border-line px-3 text-token-sm text-ink transition-colors duration-fast hover:border-accent hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >{{ submitLabel }}</button
    ><HoverCard
      v-if="slots.info"
      :label="infoLabel"
      :width="380"
      class-name="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-colors duration-fast hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      ><Info :size="18" aria-hidden="true" /><template #card
        ><div class="space-y-2 text-token-xs leading-relaxed text-ink-muted"
          ><slot name="info" /></div></template></HoverCard
  ></form>
</template>
