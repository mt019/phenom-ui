<script setup lang="ts">
import { computed, onBeforeUnmount, onUnmounted, ref } from 'vue';
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui';
import { Dices, ExternalLink, X } from 'lucide-vue-next';
const props = defineProps<{
  src: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
  roll?: { onReroll?: () => void; threads?: any[] } | null;
}>();
// 焦點圈限、Esc、捲動鎖定與背景 aria-hidden 由 Reka UI Dialog 處理（疊著別的浮層時 Esc 只關最上層）。
// 父層以 v-if 卸載本元件，所以先讓 Dialog 播完出場動畫再呼叫 onClose。
const threads = computed(() => (props.roll?.threads ?? []).filter(Boolean)),
  open = ref(true),
  closeButton = ref<HTMLElement>();
let timer = 0;
// 沒有 DialogTrigger，回焦自己做：記下開啟前的焦點，卸載時還給它。
const opener = typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);
function requestClose() {
  if (!open.value) return;
  open.value = false;
  const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  timer = window.setTimeout(props.onClose, still ? 0 : 170);
}
onBeforeUnmount(() => window.clearTimeout(timer));
onUnmounted(() => {
  if (opener?.isConnected) opener.focus();
});
function focusClose(e: Event) {
  e.preventDefault();
  closeButton.value?.focus();
}
const control =
  'phenom-focusable inline-flex items-center gap-1 rounded-token-md border border-line px-2 py-1 text-token-xs font-semibold text-ink-muted transition-colors duration-fast hover:border-accent hover:text-accent';
</script>
<template>
  <DialogRoot :open="open" @update:open="(v) => !v && requestClose()"
    ><DialogPortal
      ><DialogOverlay class="phenom-motion-overlay fixed inset-0 z-50 bg-ink/70" /><DialogContent
        :aria-describedby="undefined"
        class="phenom-motion-sheet fixed inset-x-3 bottom-3 top-2 z-50 mx-auto flex max-w-5xl flex-col overflow-hidden rounded-token-lg border border-line bg-paper shadow-xl focus:outline-none sm:inset-x-8 sm:bottom-6"
        @open-auto-focus="focusClose"
        ><DialogTitle class="sr-only">{{ title }}</DialogTitle
        ><div class="flex items-center gap-3 border-b border-line-soft px-4 py-1.5"
          ><div class="min-w-0 flex-1 truncate" aria-hidden="true"
            ><span class="text-token-sm font-semibold text-ink">{{ title }}</span
            ><span v-if="subtitle" class="ml-2 text-token-xs text-ink-muted">{{
              subtitle
            }}</span></div
          ><div
            v-if="threads.length"
            class="hidden shrink-0 items-center gap-2.5 border-l border-line-soft pl-3 text-token-xs text-ink-muted lg:flex"
            ><button
              v-for="(t, i) in threads"
              :key="i"
              type="button"
              @click="t.run"
              class="phenom-focusable whitespace-nowrap transition-colors duration-fast hover:text-accent"
              >{{ t.label }}</button
            ></div
          ><div class="flex shrink-0 items-center gap-1.5"
            ><button
              v-if="roll?.onReroll"
              type="button"
              @click="roll.onReroll"
              title="換一篇（隨機）"
              :class="control"
              ><Dices :size="12" />換一篇</button
            ><a :href="src" target="_blank" rel="noreferrer" title="新分頁開啟" :class="control"
              >新分頁<ExternalLink :size="12" /></a
            ><button
              ref="closeButton"
              type="button"
              @click="requestClose"
              title="關閉（Esc）"
              aria-label="關閉"
              :class="control"
              >關閉<X :size="12" /></button></div></div
        ><div
          v-if="threads.length"
          class="flex items-center gap-3 overflow-x-auto border-b border-line-soft px-4 py-1.5 text-token-xs text-ink-muted lg:hidden"
          ><button
            v-for="(t, i) in threads"
            :key="i"
            type="button"
            @click="t.run"
            class="phenom-focusable shrink-0 whitespace-nowrap transition-colors duration-fast hover:text-accent"
            >{{ t.label }}</button
          ></div
        ><iframe :title="title" :src="src" class="min-h-0 flex-1 bg-surface" /></DialogContent></DialogPortal
  ></DialogRoot>
</template>
