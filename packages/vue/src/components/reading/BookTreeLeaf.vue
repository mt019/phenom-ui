<script setup lang="ts">
import { RouterLink } from 'vue-router';
const props = defineProps<{
  item: any;
  active: boolean;
  onSelect?: (id: any) => void;
  linkWithSelect?: boolean;
}>();
// linkWithSelect：保留 <a href>，一般左鍵點擊攔下改發 select；修飾鍵與中鍵交給瀏覽器開新分頁。
function pick(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  props.onSelect?.(props.item.id);
}
// 連結版自己畫 <a>：RouterLink 判斷目前頁只比路徑不比 query，分頁與各篇全在同一路徑底下的站
// （guzhun 的 ?tab= 與 &text=）會讓每一條都帶 aria-current。目前頁以呼叫端算好的 active 為準。
const LEAF =
  'block border-l-2 py-1 pl-3 pr-2 text-token-xs leading-snug transition-colors duration-fast';
const ACTIVE = 'border-accent bg-accent-soft font-bold text-accent';
const IDLE = 'border-transparent text-ink-muted hover:border-line hover:text-accent';
</script>
<template>
  <li
    ><button
      v-if="onSelect && !linkWithSelect"
      type="button"
      @click="onSelect(item.id)"
      :aria-current="active ? 'page' : undefined"
      :data-leaf-active="active ? '' : undefined"
      :class="[LEAF, active ? ACTIVE : IDLE, 'w-full text-left']"
      ><span class="flex items-baseline gap-2"
        ><span v-if="item.lead != null" class="w-7 shrink-0 tabular-nums text-ink-faint">{{
          item.lead
        }}</span
        ><span class="min-w-0 flex-1">{{ item.title }}</span
        ><span v-if="item.badge" class="shrink-0 text-accent">{{ item.badge }}</span></span
      ></button
    ><RouterLink v-else v-slot="{ href, navigate }" :to="item.href" custom
      ><a
        :href="href"
        @click="onSelect && linkWithSelect ? pick($event) : navigate($event)"
        :aria-current="active ? 'page' : undefined"
        :data-leaf-active="active ? '' : undefined"
        :title="item.hint || undefined"
        :class="[LEAF, active ? ACTIVE : IDLE]"
        ><span class="flex items-baseline gap-2"
          ><span v-if="item.lead != null" class="w-7 shrink-0 tabular-nums text-ink-faint">{{
            item.lead
          }}</span
          ><span class="min-w-0 flex-1">{{ item.title }}</span
          ><span v-if="item.badge" class="shrink-0 text-accent">{{ item.badge }}</span></span
        ></a
      ></RouterLink
    ></li
  >
</template>
