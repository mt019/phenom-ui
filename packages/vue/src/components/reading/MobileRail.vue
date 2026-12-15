<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui';
import { List, PanelRight, X } from 'lucide-vue-next';
import VNodeOutlet from './VNodeOutlet';
// bottomOffset：頁面底部固定元件（CuePlayer 播放列）佔的高度，抽屜與遮罩讓出這段，播放列不被蓋住。
const props = withDefaults(defineProps<{ panels?: any[]; bottomOffset?: string }>(), {
    panels: () => [],
    bottomOffset: 'var(--cue-player-h, 0px)',
  }),
  openKey = ref<string | null>(null),
  panel = ref<HTMLElement>(),
  closeButton = ref<HTMLElement>();
// 工具列鈕進 SiteHeader 右側的 [data-phenom-mobile-rail-slot]；頁面沒有 SiteHeader 時，
// 掛載後在正文頂端放一排普通文字鈕。伺服器端與水合前都不輸出，畫面底部沒有浮動元素。
const slot = ref<HTMLElement | null>(null),
  mounted = ref(false),
  combined = ref(false);
const list = computed(() => props.panels.filter((p) => p && p.content)),
  open = computed(() => list.value.find((p) => p.key === openKey.value));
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
// 抽屜的焦點圈限、Esc、點擊外部關閉、捲動鎖定、背景 aria-hidden 與開合時機由 Reka UI Dialog 處理。
// 關閉動畫期間 open 已經是空的，面板內容靠 last 留到卸載。
const last = shallowRef<any>(null);
watch(open, (value) => { if (value) last.value = value; }, { immediate: true, flush: 'sync' });
const shown = computed(() => open.value ?? last.value);
let trigger: HTMLElement | null = null;
function openPanel(key: string, e?: Event) {
  if (!openKey.value) trigger = (e?.currentTarget as HTMLElement) ?? null;
  openKey.value = key;
}
function onOpenChange(value: boolean) {
  if (!value) openKey.value = null;
}
function focusClose(e: Event) {
  e.preventDefault();
  closeButton.value?.focus();
}
function restoreFocus(e: Event) {
  e.preventDefault();
  if (trigger?.isConnected) trigger.focus();
}
watch(open, async (value, old) => {
  if (!value || !old) return;
  await nextTick();
  if (panel.value) panel.value.scrollTop = 0;
});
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
        class="phenom-rail-button phenom-focusable inline-flex h-11 w-11 items-center justify-center text-ink-muted transition-colors duration-fast hover:text-accent"
        :aria-label="list.map((p) => p.label).join('、')"
        :aria-expanded="!!open"
        @click="openPanel(list[0].key, $event)"
        ><List :size="20" aria-hidden="true" /></button
      ><template v-else
        ><button
          v-for="p in list"
          :key="p.key"
          type="button"
          class="phenom-rail-button phenom-focusable inline-flex h-11 w-11 items-center justify-center text-ink-muted transition-colors duration-fast hover:text-accent"
          :aria-label="p.label"
          :title="p.label"
          :aria-expanded="openKey === p.key"
          @click="openPanel(p.key, $event)"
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
        class="phenom-focusable inline-flex min-h-11 items-center transition-colors duration-fast hover:text-accent"
        :aria-expanded="openKey === p.key"
        @click="openPanel(p.key, $event)"
        >{{ p.label }}</button
      ></div
    ><DialogRoot :open="!!open" @update:open="onOpenChange"
      ><DialogPortal
        ><DialogOverlay
          class="phenom-motion-overlay fixed inset-x-0 top-0 z-50 lg:hidden"
          :style="{ bottom: bottomOffset, background: 'color-mix(in srgb, var(--c-ink) 32%, transparent)' }" /><DialogContent
          v-if="shown"
          :aria-describedby="undefined"
          :data-side="shown.side === 'right' ? 'right' : 'left'"
          :class="[
            'phenom-motion-drawer fixed top-0 z-50 flex w-[min(22rem,86vw)] flex-col bg-paper shadow-token-sm focus:outline-none lg:hidden',
            shown.side === 'right' ? 'right-0 border-l' : 'left-0 border-r',
            'border-line-soft',
          ]"
          :style="{ bottom: bottomOffset }"
          @open-auto-focus="focusClose"
          @close-auto-focus="restoreFocus"
          @click="click"
          ><div
            class="flex shrink-0 items-center justify-between border-b border-line-soft px-4 py-2.5"
            ><DialogTitle :class="combined ? 'sr-only' : 'text-token-sm font-normal text-ink-muted'">{{
              shown.label
            }}</DialogTitle
            ><div v-if="combined" class="flex gap-4" role="group" aria-label="導覽範圍"
              ><button
                v-for="p in list"
                :key="p.key"
                type="button"
                :aria-pressed="openKey === p.key"
                :class="['phenom-focusable min-h-11 text-token-sm transition-colors duration-fast', openKey === p.key ? 'text-accent' : 'text-ink-muted hover:text-accent']"
                @click="openPanel(p.key, $event)"
                >{{ p.label }}</button></div
            ><button
              ref="closeButton"
              type="button"
              @click="openKey = null"
              aria-label="關閉"
              class="phenom-focusable -mr-2 ml-auto inline-flex h-9 w-9 items-center justify-center text-ink-muted hover:text-accent"
              ><X :size="18" aria-hidden="true" /></button></div
          ><details
            v-if="shown.head && shown.headLabel"
            class="group mx-4 mt-3 shrink-0 border-b border-line-soft pb-2 text-token-xs"
            ><summary
              class="flex min-h-11 cursor-pointer list-none items-center gap-2 text-ink-muted transition-colors duration-fast hover:text-accent [&::-webkit-details-marker]:hidden"
              ><span class="min-w-0 flex-1 truncate">{{ shown.headLabel }}</span
              ><span class="shrink-0 text-ink-faint group-open:text-accent">本站</span></summary
            ><div class="max-h-[50vh] overflow-y-auto overscroll-contain pb-2"><VNodeOutlet :content="shown.head" /></div></details
          ><div v-else-if="shown.head" class="shrink-0 px-4 pt-4"><VNodeOutlet :content="shown.head" /></div
          ><div
            ref="panel"
            class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4"
            ><VNodeOutlet :content="shown.content" /></div></DialogContent></DialogPortal></DialogRoot
  ></template>
</template>
