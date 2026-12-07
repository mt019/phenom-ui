<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { List, PanelRight, X } from 'lucide-vue-next';
import VNodeOutlet from './VNodeOutlet';
const props = withDefaults(defineProps<{ panels?: any[]; bottomOffset?: string }>(), {
    panels: () => [],
    bottomOffset: 'var(--cue-player-h, 0px)',
  }),
  openKey = ref<string | null>(null),
  panel = ref<HTMLElement>(),
  dialog = ref<HTMLElement>(),
  toolbar = ref<HTMLElement>();
const headerTarget = ref<HTMLElement | null>(null), combined = ref(false);
function densityChanged(event: any) { combined.value = Number(event.detail?.density ?? 0) >= 2; }
const list = computed(() => props.panels.filter((p) => p && p.content)),
  open = computed(() => list.value.find((p) => p.key === openKey.value));
let opener: HTMLElement | null = null;
let cleanup = () => {};
let resize: ResizeObserver | undefined;
let mounted = false;
function measureToolbar() {
  document.documentElement.style.setProperty(
    '--mobile-rail-h',
    `${headerTarget.value ? 0 : (toolbar.value?.offsetHeight ?? 0)}px`,
  );
}
onMounted(() => {
  mounted = true;
  headerTarget.value = document.querySelector('[data-phenom-mobile-rail-slot]');
  combined.value = Number(headerTarget.value?.closest('[data-header-density]')?.getAttribute('data-header-density') ?? 0) >= 2;
  window.addEventListener('phenom-header-change', densityChanged);
  watch(
    () => list.value.length,
    async () => {
      await nextTick();
      if (!mounted) return;
      resize?.disconnect();
      measureToolbar();
      if (toolbar.value && typeof ResizeObserver !== 'undefined') {
        resize = new ResizeObserver(measureToolbar);
        resize.observe(toolbar.value);
      }
    },
    { immediate: true },
  );
  window.addEventListener('resize', measureToolbar);
});
watch(open, async (value, previousOpen) => {
  if (value && !previousOpen) opener = document.activeElement as HTMLElement;
  cleanup();
  cleanup = () => {};
  if (!value) return;
  const previous = document.body.style.overflow,
    focus = opener ?? document.activeElement as HTMLElement;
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
onBeforeUnmount(() => {
  mounted = false;
  cleanup();
  resize?.disconnect();
  window.removeEventListener('resize', measureToolbar);
  window.removeEventListener('phenom-header-change', densityChanged);
  document.documentElement.style.removeProperty('--mobile-rail-h');
});
function click(e: MouseEvent) {
  if ((e.target as Element)?.closest('a')) openKey.value = null;
}
</script>
<template>
  <template v-if="list.length"
    ><Teleport :to="headerTarget || 'body'" :disabled="!headerTarget"><div
      ref="toolbar"
      :class="['phenom-mobile-rail bg-paper text-token-sm text-ink lg:hidden', headerTarget ? 'flex items-center' : 'fixed inset-x-0 z-30 grid auto-cols-fr grid-flow-col border-t border-line']"
      :style="{
        bottom: headerTarget ? undefined : bottomOffset,
        paddingBottom:
          'max(0px, calc(env(safe-area-inset-bottom, 0px) - var(--cue-player-h, 0px)))',
      }"
      :data-rail-count="list.length"
      role="toolbar"
      aria-label="頁面導覽"
      ><button v-if="headerTarget && combined" type="button" class="flex h-11 w-11 items-center justify-center" aria-label="音軌與段落" :aria-expanded="!!open" @click="openKey=list[0]?.key"><List :size="18" /></button><button
        v-show="!combined"
        v-for="(p, i) in list"
        :key="p.key"
        type="button"
        @click="openKey = p.key"
        :aria-expanded="openKey === p.key"
        :aria-label="p.label" :title="p.label"
        :class="[
          'flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center gap-2 px-2 py-1 text-token-sm transition-colors duration-fast hover:text-accent focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-accent',
          !headerTarget && i > 0 ? 'border-l border-line-soft' : '',
        ]"
        ><component :is="p.side === 'right' ? PanelRight : List" :size="18" aria-hidden="true" /><span v-if="!headerTarget">{{ p.label }}</span></button
      ></div></Teleport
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
          ><span v-if="!combined" class="text-token-sm text-ink-muted">{{ open.label }}</span><div v-else class="flex gap-3" role="group" aria-label="導覽範圍"><button v-for="p in list" :key="p.key" type="button" :aria-pressed="openKey===p.key" @click="openKey=p.key" class="min-h-11 text-token-sm" :class="openKey===p.key ? 'text-accent' : 'text-ink-muted'">{{p.label}}</button></div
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
