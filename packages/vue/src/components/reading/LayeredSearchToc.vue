<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { scrollToAnchor } from '../../composables/anchorScroll.js';
/*
 * 檢索結果頁的右欄：結果的目次（來源類型 → 層次，各帶筆數），點了跳到該組，捲動時高亮目前所在組
 * （站主 12-07）。toc 取 LayeredSearchResults 的 outline 事件。查人物時頂端列本名、前幾個稱呼與
 * 外部識別連結（person.links，資料有才列）。放進 ArticleLayout 的 aside，窄螢幕隨 aside 收進抽屜。
 */
const props = withDefaults(
  defineProps<{
    toc: Array<{
      id: string;
      label: string;
      count: number;
      children: Array<{ id: string; label: string; count: number }>;
    }>;
    person?: {
      name: string;
      forms?: string[];
      links?: Array<{ label: string; href: string }>;
    } | null;
    title?: string;
    formsShown?: number;
    line?: number;
  }>(),
  { person: null, title: '檢索結果', formsShown: 4, line: 180 },
);
const active = ref<string | null>(null);
let frame = 0;
function scan() {
  frame = 0;
  let current: string | null = null;
  for (const g of props.toc)
    for (const id of [g.id, ...g.children.map((c) => c.id)]) {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= props.line) current = id;
    }
  active.value = current ?? props.toc[0]?.children[0]?.id ?? props.toc[0]?.id ?? null;
}
const onScroll = () => {
  if (!frame) frame = requestAnimationFrame(scan);
};
function go(id: string, e: Event) {
  const el = document.getElementById(id);
  if (!el) return;
  e.preventDefault();
  scrollToAnchor(id);
  active.value = id;
}
onMounted(() => {
  scan();
  window.addEventListener('scroll', onScroll, { passive: true });
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
  cancelAnimationFrame(frame);
});
watch(
  () => props.toc,
  () => requestAnimationFrame(scan),
);
const ROW = 'flex items-baseline gap-2 border-l-2 py-0.5 pl-2.5 transition-colors duration-fast';
const on = (id: string) =>
  active.value === id ? 'border-accent text-accent' : 'border-transparent hover:text-accent';
</script>
<template>
  <div class="text-token-xs"
    ><section v-if="person" class="mb-5 border-b border-line-soft pb-4"
      ><p class="font-serif text-token-base font-bold text-ink">{{ person.name }}</p
      ><p v-if="person.forms?.length" class="mt-1 leading-relaxed text-ink-muted"
        >{{
          person.forms
            .filter((f) => f !== person!.name)
            .slice(0, formsShown)
            .join('、')
        }}<template v-if="person.forms.length - 1 > formsShown"
          >等 {{ person.forms.length - 1 }} 個稱呼</template
        ></p
      ><ul v-if="person.links?.length" class="mt-2 space-y-1"
        ><li v-for="l in person.links" :key="l.href"
          ><a
            :href="l.href"
            rel="noopener"
            class="border-b border-transparent text-ink-muted transition-colors duration-fast hover:border-accent hover:text-accent"
            >{{ l.label }}</a
          ></li
        ></ul
      ></section
    ><p class="mb-2 font-serif text-token-sm font-bold text-ink">{{ title }}</p
    ><nav :aria-label="`${title}目次`"
      ><ul class="space-y-3"
        ><li v-for="g in toc" :key="g.id"
          ><a
            :href="`#${g.id}`"
            :class="[ROW, 'font-bold text-ink', on(g.id)]"
            @click="go(g.id, $event)"
            ><span class="min-w-0 flex-1">{{ g.label }}</span
            ><span class="shrink-0 font-normal tabular-nums text-ink-faint">{{ g.count }}</span></a
          ><ul class="mt-0.5"
            ><li v-for="c in g.children" :key="c.id"
              ><a
                :href="`#${c.id}`"
                :class="[ROW, 'pl-5 text-ink-muted', on(c.id)]"
                @click="go(c.id, $event)"
                ><span class="min-w-0 flex-1">{{ c.label }}</span
                ><span class="shrink-0 tabular-nums text-ink-faint">{{ c.count }}</span></a
              ></li
            ></ul
          ></li
        ></ul
      ></nav
    ></div
  >
</template>
