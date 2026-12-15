<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { ChevronRight } from 'lucide-vue-next';
import SearchField from './SearchField.vue';
import BookTreeLeaf from './BookTreeLeaf.vue';
import VNodeOutlet from './VNodeOutlet';
import { buildBookTree, centerActiveLeaf, searchBookTree } from './bookTree.js';
/*
 * 一整本書的目次，放進 ArticleLayout 的 nav。items 由呼叫端攤平：
 * [{ id, title, href, group, subgroup?, lead?, badge?, hint? }]；lead 是每列左側的定值
 * （原書頁碼），badge 是少數狀態的標記。傳 onSelect（或 @select）時葉子是按鈕，
 * 否則是 RouterLink。
 * linkWithSelect：連同 onSelect 一起傳時，葉子仍是帶 href 的 <a>（沒有 JavaScript 與搜尋引擎
 * 可到達），一般點擊攔下改發 select，修飾鍵與中鍵照瀏覽器預設開新分頁。
 * defaultExpanded：'all'（預設）全部展開；'active' 只展開 activeId 所在群組；字串陣列依群組名。
 * 之後 activeId 變動，所在群組一律自動展開；讀者自己收起的群組不受預設影響。
 * 'active' 與陣列以掛載時的清單為準，清單之後才到的群組依「讀者未動過」展開。
 */
const props = withDefaults(
  defineProps<{
    items: any[];
    activeId?: any;
    label?: string;
    searchPlaceholder?: string;
    header?: any;
    onSelect?: (id: any) => void;
    linkWithSelect?: boolean;
    defaultExpanded?: 'all' | 'active' | string[];
  }>(),
  {
    label: '全書目次',
    searchPlaceholder: '搜尋篇名…',
    linkWithSelect: false,
    defaultExpanded: 'all',
  },
);
const query = ref(''),
  root = ref<HTMLElement>(),
  // 讀者與自動展開留下的覆寫（群組名 → 是否展開）；沒有覆寫的群組依 defaultExpanded。
  overrides = shallowRef(new Map<string, boolean>());
const tree = computed(() => buildBookTree(props.items));
const hits = computed(() => searchBookTree(props.items, query.value));
const defaultOpen = (name: string) =>
  props.defaultExpanded === 'all' ||
  (Array.isArray(props.defaultExpanded) && props.defaultExpanded.includes(name));
const isOpen = (name: string) => overrides.value.get(name) ?? defaultOpen(name);
function setOpen(name: string, value: boolean) {
  const next = new Map(overrides.value);
  next.set(name, value);
  overrides.value = next;
}
const toggle = (name: string) => setOpen(name, !isOpen(name));
// 目前項所在群組自動展開；immediate 讓伺服器端第一次渲染就帶出目前群組
watch(
  () => props.activeId,
  (id) => {
    const hit = props.items.find((it) => it.id === id);
    if (hit && !isOpen(hit.group)) setOpen(hit.group, true);
  },
  { immediate: true },
);
const center = () => centerActiveLeaf(root.value);
onMounted(center);
watch(
  () => props.activeId,
  () => nextTick(center),
);
</script>
<template>
  <div ref="root"
    ><VNodeOutlet :content="header"><slot name="header" /></VNodeOutlet
    ><SearchField
      :value="query"
      :on-change="(v) => (query = v)"
      :placeholder="searchPlaceholder"
      class-name="w-full" /><nav :aria-label="label" class="mt-3"
      ><template v-if="hits"
        ><p class="px-2 pb-2 text-token-xs tabular-nums text-ink-faint">{{ hits.length }} 篇符合</p
        ><ul
          ><BookTreeLeaf
            v-for="it in hits"
            :key="it.id"
            :item="it"
            :active="it.id === activeId"
            :on-select="onSelect"
            :link-with-select="linkWithSelect" /></ul></template
      ><template v-else
        ><section v-for="group in tree" :key="group.name" class="mb-1"
          ><button
            type="button"
            @click="toggle(group.name)"
            :aria-expanded="isOpen(group.name)"
            class="flex w-full items-center gap-1.5 px-1 py-1.5 text-left text-token-sm font-bold text-ink transition-colors duration-fast hover:text-accent"
            ><ChevronRight
              :size="13"
              :class="[
                'shrink-0 text-ink-faint transition-transform duration-fast',
                isOpen(group.name) ? 'rotate-90' : '',
              ]"
            /><span class="min-w-0 flex-1">{{ group.name }}</span
            ><span class="shrink-0 text-token-xs font-normal tabular-nums text-ink-faint">{{
              group.count
            }}</span></button
          ><template v-if="isOpen(group.name)"
            ><div v-for="(block, bi) in group.blocks" :key="block.label ?? `b${bi}`" class="mb-1"
              ><p v-if="block.label" class="px-1 pb-0.5 pl-5 pt-1 text-token-xs text-ink-faint">{{
                block.label
              }}</p
              ><ul class="pl-3"
                ><BookTreeLeaf
                  v-for="it in block.items"
                  :key="it.id"
                  :item="it"
                  :active="it.id === activeId"
                  :on-select="onSelect"
                  :link-with-select="
                    linkWithSelect
                  " /></ul></div></template></section></template></nav
  ></div>
</template>
