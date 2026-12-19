<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import HoverCard from './HoverCard.vue';
/*
 * 條目浮卡：條目、術語、詞條名（預設插槽）滑過、聚焦或點按時開卡，與 PersonCard 同一個 HoverCard。
 * term：{ name, gloss?, counts?: [{ label, n }], links?: [{ label, to?, href? }] }；
 * 還沒載到時給 null，卡內顯示 loadingLabel（呼叫端可在 open 時才載資料：事件 need）。
 * 名字本身要可點換頁時，把連結放進預設插槽並傳 pinnable=false、focusable=false：點按照常換頁，
 * 鍵盤焦點停在連結上。
 */
const props = withDefaults(
  defineProps<{
    term?: any;
    className?: string;
    width?: number;
    loadingLabel?: string;
  }>(),
  { term: null, className: '', width: 280, loadingLabel: '條目資料載入中' },
);
const emit = defineEmits<{ (e: 'need'): void }>();
const footer = computed(() => Boolean(props.term?.counts?.length || props.term?.links?.length));
</script>
<template>
  <HoverCard
    :class-name="className"
    :width="width"
    :label="term?.name ?? undefined"
    @mouseenter="emit('need')"
    @focus="emit('need')"
    @click="emit('need')"
    ><slot /><template #card
      ><div v-if="term" class="space-y-1.5"
        ><p class="font-serif text-token-base font-bold text-ink">{{ term.name }}</p
        ><p v-if="term.gloss" class="text-ink-muted">{{ term.gloss }}</p
        ><p
          v-if="footer"
          class="flex flex-wrap items-baseline gap-x-3 border-t border-line-soft pt-1.5 tabular-nums text-ink-muted"
          ><span v-if="term.counts?.length"
            ><template v-for="(c, i) in term.counts" :key="c.label"
              >{{ i ? '・' : '' }}{{ c.label }} {{ c.n }}</template
            ></span
          ><template v-for="l in term.links ?? []" :key="l.label"
            ><RouterLink v-if="l.to" v-slot="{ href, navigate }" :to="l.to" custom
              ><a :href="href" class="text-accent hover:underline" @click="navigate">{{
                l.label
              }}</a></RouterLink
            ><a v-else :href="l.href" rel="noopener" class="text-accent hover:underline">{{
              l.label
            }}</a></template
          ></p
        ></div
      ><p v-else class="text-ink-faint">{{ loadingLabel }}</p></template
    ></HoverCard
  >
</template>
