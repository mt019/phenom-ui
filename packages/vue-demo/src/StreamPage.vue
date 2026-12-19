<script setup lang="ts">
import { computed, h, ref } from 'vue';
import {
  ArticleLayout,
  BookTree,
  ReadingStream,
  RunningHead,
  type StreamItem,
} from '@phenomcanvas/ui-vue';
/*
 * ReadingStream 示範：三個字母群組、十二個詞，內容按字母分段延遲載入（300 ms），
 * 左欄 BookTree 以 linkWithSelect 保留連結，書眉不是 live region，網址以 hash 回寫。
 */
const words: Record<string, string[]> = {
  A: ['Abwägung', 'Auslegung', 'Analogie', 'Anspruch'],
  G: ['Gesetz', 'Gewaltenteilung', 'Gleichheit', 'Grundrecht'],
  V: ['Verfassung', 'Verhältnismäßigkeit', 'Vertrauensschutz', 'Vorrang'],
};
const items: StreamItem[] = Object.entries(words).flatMap(([group, list]) =>
  list.map((label) => ({ id: label.toLowerCase(), label, group, href: `#${label.toLowerCase()}` })),
);
const loadSegment = (key: string) =>
  new Promise<Record<string, { text: string }>>((resolve) =>
    setTimeout(
      () =>
        resolve(
          Object.fromEntries(
            words[key].map((label) => [
              label.toLowerCase(),
              { text: `${label} 的釋義。`.repeat(40) },
            ]),
          ),
        ),
      300,
    ),
  );
const stream = ref<InstanceType<typeof ReadingStream>>();
const activeId = ref<string | null>(null);
const head = computed(() => {
  const item = items.find((it) => it.id === activeId.value);
  return item ? [{ label: item.group ?? '' }, { label: item.label }] : [{ label: '詞條' }];
});
const treeItems = items.map((it) => ({ id: it.id, title: it.label, href: it.href, group: it.group }));
// ArticleLayout 的 nav 是 prop（VNode），桌機左欄與手機抽屜各複製一份
const nav = computed(() =>
  h(BookTree, {
    items: treeItems,
    activeId: activeId.value,
    linkWithSelect: true,
    defaultExpanded: 'active',
    onSelect: (id: string) => stream.value?.scrollTo(id),
  }),
);
</script>
<template>
  <ArticleLayout reading-nav :nav="nav" :scan-headings="false" :hide-toc="true">
    <RunningHead :items="head" :live="false" />
    <ReadingStream
      ref="stream"
      v-model:active-id="activeId"
      :items="items"
      :load-segment="loadSegment"
      sync-url="hash"
    >
      <template #item="{ item, data }">
        <h2 class="mb-2 mt-8 font-serif text-token-lg font-bold">{{ item.label }}</h2>
        <p class="leading-[1.85]">{{ (data as { text: string }).text }}</p>
      </template>
    </ReadingStream>
  </ArticleLayout>
</template>
