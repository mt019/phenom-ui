<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { ArrowLeft, ArrowRight } from 'lucide-vue-next';
// 上一篇／下一篇。兩則一律靠左；第一行小字標籤，第二行標題，可帶前綴（如集號）。
// href 為絕對網址時輸出 a，否則交給 RouterLink。
type Item = { to?: string; href?: string; label?: string; prefix?: string; title: string };
withDefaults(
  defineProps<{ prev?: Item | null; next?: Item | null; ariaLabel?: string }>(),
  { prev: null, next: null, ariaLabel: '上下篇' },
);
const absolute = (h?: string) => !!h && (/^[a-z][a-z\d+.-]*:/i.test(h) || h.startsWith('//'));
</script>
<template>
  <nav
    v-if="prev || next"
    :aria-label="ariaLabel"
    class="phenom-article-pager mt-14 grid grid-cols-1 gap-6 border-t border-line-soft pt-5 text-left text-token-sm sm:grid-cols-2"
    ><template v-for="(item, i) in [prev, next]" :key="i"
      ><component
        :is="absolute(item?.href) ? 'a' : RouterLink"
        v-if="item"
        v-bind="absolute(item.href) ? { href: item.href } : { to: item.to ?? item.href }"
        :class="['group block min-w-0 text-left text-ink-muted transition-colors duration-fast hover:text-accent', i === 1 ? 'sm:col-start-2' : '']"
        :rel="i === 0 ? 'prev' : 'next'"
        ><span class="mb-1 flex items-center gap-1.5 text-token-xs text-ink-faint group-hover:text-accent"
          ><component :is="i === 0 ? ArrowLeft : ArrowRight" :size="14" aria-hidden="true" />{{
            item.label ?? (i === 0 ? '上一篇' : '下一篇')
          }}</span
        ><span class="phenom-article-pager__title block leading-snug"
          ><span v-if="item.prefix" class="mr-2 whitespace-nowrap font-accent">{{ item.prefix }}</span
          >{{ item.title }}</span
        ></component
      ></template
    ></nav
  >
</template>
<style>
.phenom-article-pager__title { text-wrap: balance; text-wrap: pretty; }
</style>
