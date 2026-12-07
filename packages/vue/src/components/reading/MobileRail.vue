<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { List, PanelRight, X } from 'lucide-vue-next';
import VNodeOutlet from './VNodeOutlet';
const props = withDefaults(defineProps<{ panels?: any[] }>(), { panels: () => [] }),
  openKey = ref<string | null>(null),
  panel = ref<HTMLElement>(),
  dialog = ref<HTMLElement>();
// 工具列鈕進 SiteHeader 右側的 [data-phenom-mobile-rail-slot]；頁面沒有 SiteHeader 時，
// 掛載後在正文頂端放一排普通文字鈕。伺服器端與水合前都不輸出，畫面底部沒有浮動元素。
const slot = ref<HTMLElement | null>(null),
  mounted = ref(false),
  combined = ref(false);
const list = computed(() => props.panels.filter((p) => p && p.content)),
  open = computed(() => list.value.find((p) => p.key === openKey.value));
let cleanup = () => {};
function density(event?: any) {
  const value = event?.detail?.density ?? slot.value?.closest('[data-header-density]')?.getAttribute('data-header-density');
  combined.value = Number(value ?? 0) >= 2 && list.value.length > 1;
}
function announce() {
  slot.value?.setAttribute('data-rail-count', String(list.value.length));
  window.dispatchEvent(new window.CustomEvent('phenom-rail-change', { detail: { count: list.value.length } }));
}
onMounted(() => {
  slot.value = document.querySelector('[data-phenom-mobile-rail-slot]');
  mounted.value = true;
  window.addEventListener('phenom-header-change', density);
  announce();
  density();
  watch(() => list.value.length, () => { announce(); density(); });
});
onBeforeUnmount(() => {
  window.removeEventListener('phenom-header-change', density);
  slot.value?.removeAttribute('data-rail-count');
  if (typeof window !== 'undefined') window.dispatchEvent(new window.CustomEvent('phenom-rail-change', { detail: { count: 0 } }));
});
watch(open, async (value) => {
  cleanup();
  cleanup = () => {};
  if (!value) return;
  const previous = document.body.style.overflow,
    focus = document.activeElement as HTMLElement;
  document.body.style.overflow = 'hidden';
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') openKey.value = null;
    else if (e.key === 'Tab') {
      const nodes = Array.from(
        dialog.value?.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input, [tabindex="0"]',
        ) ?? [],
      ).filter((el) => el.getClientRects().length);
      const first = nodes[0],
        last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  }
  document.addEventListener('keydown', key);
  let frame = 0;
  cleanup = () => {
    cancelAnimationFrame(frame);
    document.body.style.overflow = previous;
    document.removeEventListener('keydown', key);
    focus?.focus();
  };
  await nextTick();
  frame = requestAnimationFrame(() => {
    if (panel.value) panel.value.scrollTop = 0;
    dialog.value?.querySelector<HTMLElement>('button[aria-label="關閉"]')?.focus();
  });
});
onBeforeUnmount(() => cleanup());
function click(e: MouseEvent) {
  if ((e.target as Element)?.closest('a')) openKey.value = null;
}
</script>
<template>
  <template v-if="list.length"
    ><Teleport v-if="slot" :to="slot"
      ><button
        v-if="combined"
        type="button"
        class="phenom-rail-button inline-flex h-11 w-11 items-center justify-center text-ink-muted transition-colors duration-fast hover:text-accent"
        :aria-label="list.map((p) => p.label).join('、')"
        :aria-expanded="!!open"
        @click="openKey = list[0].key"
        ><List :size="20" aria-hidden="true" /></button
      ><template v-else
        ><button
          v-for="p in list"
          :key="p.key"
          type="button"
          class="phenom-rail-button inline-flex h-11 w-11 items-center justify-center text-ink-muted transition-colors duration-fast hover:text-accent"
          :aria-label="p.label"
          :title="p.label"
          :aria-expanded="openKey === p.key"
          @click="openKey = p.key"
          ><component :is="p.side === 'right' ? PanelRight : List" :size="20" aria-hidden="true" /></button></template></Teleport
    ><div
      v-else-if="mounted"
      class="mb-4 flex gap-5 text-token-sm text-ink-muted lg:hidden"
      role="toolbar"
      aria-label="頁面導覽"
      ><button
        v-for="p in list"
        :key="p.key"
        type="button"
        class="inline-flex min-h-11 items-center transition-colors duration-fast hover:text-accent"
        :aria-expanded="openKey === p.key"
        @click="openKey = p.key"
        >{{ p.label }}</button
      ></div
    ><div
      v-if="open"
      ref="dialog"
      class="fixed inset-0 z-50 lg:hidden"
      role="dialog"
      aria-modal="true"
      :aria-label="open.label"
      ><button
        type="button"
        aria-label="關閉"
        class="absolute inset-0 h-full w-full cursor-default"
        :style="{ background: 'color-mix(in srgb, var(--c-ink) 32%, transparent)' }"
        @click="openKey = null" /><div
        @click="click"
        :class="[
          'absolute inset-y-0 flex w-[min(22rem,86vw)] flex-col bg-paper shadow-token-sm',
          open.side === 'right' ? 'right-0 border-l' : 'left-0 border-r',
          'border-line-soft',
        ]"
        ><div
          class="flex shrink-0 items-center justify-between border-b border-line-soft px-4 py-2.5"
          ><span v-if="!combined" class="text-token-sm text-ink-muted">{{ open.label }}</span
          ><div v-else class="flex gap-4" role="group" aria-label="導覽範圍"
            ><button
              v-for="p in list"
              :key="p.key"
              type="button"
              :aria-pressed="openKey === p.key"
              :class="['min-h-11 text-token-sm transition-colors duration-fast', openKey === p.key ? 'text-accent' : 'text-ink-muted hover:text-accent']"
              @click="openKey = p.key"
              >{{ p.label }}</button></div
          ><button
            type="button"
            @click="openKey = null"
            aria-label="關閉"
            class="-mr-2 inline-flex h-9 w-9 items-center justify-center text-ink-muted hover:text-accent"
            ><X :size="18" aria-hidden="true" /></button></div
        ><div v-if="open.head" class="shrink-0 px-4 pt-4"><VNodeOutlet :content="open.head" /></div
        ><div
          ref="panel"
          class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4"
          ><VNodeOutlet :content="open.content" /></div></div></div
  ></template>
</template>
