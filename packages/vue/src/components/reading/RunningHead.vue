<script setup lang="ts">
import { computed } from 'vue';
/*
 * 書與長文的目前位置列（書眉）：主欄頂端吸頂的一條細列，寫讀者正在讀的位置，各層以 › 接，
 * 例如「第 781 函　傅斯年致西北科學考察團理事 › 附　傅斯年致袁復禮（1940 年 8 月 25 日）」。
 * 列高固定（h-9），過長單行截斷，滑過以 title 顯示全文；內容切換不改列高，正文不跳。
 * 位置由呼叫端算（正文段落與小標的 IntersectionObserver），這裡只畫。吸頂位置 top 由呼叫端給，
 * 要排在頂列（與頁內吸頂的檢索列）之下，不蓋住它們。不鋪色塊：紙色底只為遮住捲過的正文，下緣一條細線。
 */
const props = withDefaults(
  defineProps<{
    items: Array<{ label: string; sub?: string }>;
    top?: string;
    label?: string;
  }>(),
  { top: 'top-0 lg:top-12', label: '目前位置' },
);
const full = computed(() =>
  props.items.map((it) => (it.sub ? `${it.label}（${it.sub}）` : it.label)).join(' › '),
);
</script>
<template>
  <div
    :class="[
      'sticky z-20 -mx-1 flex h-9 items-center border-b border-line-soft bg-paper px-1',
      top,
    ]"
    role="status"
    :aria-label="label"
    :title="full"
    ><p class="min-w-0 flex-1 truncate text-token-xs text-ink-muted"
      ><template v-for="(it, i) in items" :key="i"
        ><span v-if="i" class="mx-1.5 text-ink-faint" aria-hidden="true">›</span
        ><span :class="i === items.length - 1 ? 'text-ink' : ''">{{ it.label }}</span
        ><span v-if="it.sub" class="ml-1 tabular-nums text-ink-faint"
          >（{{ it.sub }}）</span
        ></template
      ></p
    ></div
  >
</template>
