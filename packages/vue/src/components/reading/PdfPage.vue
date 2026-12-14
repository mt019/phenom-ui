<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-vue-next';
// 整頁閱讀 PDF：頂端一條細列，其餘整個視窗給 PDF。用在「點篇名就讀」的場合，取代 PdfViewer 的對話框；
// 它是一個路由頁，網址可分享、可加書籤，瀏覽器上一頁即回原處。
// 上一篇、下一篇以 replace 導覽，Esc 或瀏覽器上一頁一步回到進來之前的頁面。
// Esc＝onClose，← →＝上一篇、下一篇。焦點在 PDF 內時鍵盤歸瀏覽器的 PDF 檢視器，這三個鍵不經過本頁。
type Step = { label: string; to: string } | null;
const props = defineProps<{
  src: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
  closeLabel?: string;
  prev?: Step;
  next?: Step;
  links?: { label: string; to: string }[];
  onStep?: (to: string) => void;
}>();
function key(e: KeyboardEvent) {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target as HTMLElement | null;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    props.onClose();
  } else if (e.key === 'ArrowLeft' && props.prev && props.onStep) {
    e.preventDefault();
    props.onStep(props.prev.to);
  } else if (e.key === 'ArrowRight' && props.next && props.onStep) {
    e.preventDefault();
    props.onStep(props.next.to);
  }
}
onMounted(() => window.addEventListener('keydown', key));
onBeforeUnmount(() => window.removeEventListener('keydown', key));
const control =
  'phenom-focusable inline-flex items-center gap-1 rounded-token-md border border-line px-2 py-1 text-token-xs font-semibold text-ink-muted transition-colors duration-fast hover:border-accent hover:text-accent';
const step =
  'phenom-focusable inline-flex max-w-[14rem] items-center gap-0.5 truncate text-token-xs text-ink-muted transition-colors duration-fast hover:text-accent';
</script>
<template>
  <main id="main-content" class="flex h-dvh flex-col bg-paper text-ink"
    ><header class="flex items-center gap-3 border-b border-line-soft px-4 py-1.5"
      ><div class="min-w-0 flex-1 truncate"
        ><h1 class="inline text-token-sm font-semibold text-ink">{{ title }}</h1
        ><span v-if="subtitle" class="ml-2 text-token-xs text-ink-muted">{{ subtitle }}</span></div
      ><nav class="hidden shrink-0 items-center gap-3 md:flex" aria-label="同一本的上一篇與下一篇"
        ><RouterLink v-if="prev" replace :to="prev.to" :class="step" :title="`上一篇（←）：${prev.label}`"
          ><ChevronLeft :size="13" class="shrink-0" /><span class="truncate">{{
            prev.label
          }}</span></RouterLink
        ><RouterLink v-if="next" replace :to="next.to" :class="step" :title="`下一篇（→）：${next.label}`"
          ><span class="truncate">{{ next.label }}</span
          ><ChevronRight :size="13" class="shrink-0" /></RouterLink></nav
      ><div class="flex shrink-0 items-center gap-1.5"
        ><RouterLink v-for="l in links || []" :key="l.to" :to="l.to" :class="control">{{
          l.label
        }}</RouterLink
        ><a :href="src" target="_blank" rel="noreferrer" title="新分頁開啟" :class="control"
          >新分頁<ExternalLink :size="12" /></a
        ><button
          type="button"
          @click="onClose"
          :title="`${closeLabel || '關閉'}（Esc）`"
          :class="control"
          >{{ closeLabel || '關閉' }}<X :size="12" /></button></div></header
    ><nav
      v-if="prev || next"
      class="flex items-center justify-between gap-3 border-b border-line-soft px-4 py-1 md:hidden"
      aria-label="同一本的上一篇與下一篇"
      ><RouterLink v-if="prev" replace :to="prev.to" :class="step"
        ><ChevronLeft :size="13" class="shrink-0" /><span class="truncate">{{
          prev.label
        }}</span></RouterLink
      ><span v-else /><RouterLink v-if="next" replace :to="next.to" :class="step"
        ><span class="truncate">{{ next.label }}</span
        ><ChevronRight :size="13" class="shrink-0" /></RouterLink></nav
    ><iframe :key="src" :title="title" :src="src" class="min-h-0 w-full flex-1 border-0 bg-surface"
  /></main>
</template>
