<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import HoverCard from './HoverCard.vue';
/*
 * 人名浮卡：正文裡的人名（預設插槽）滑過、聚焦或點按時開卡，與註號同一個 HoverCard。觸控裝置
 * 沒有滑過，點按即開（HoverCard 的固定）；卡內連結可點。卡寬固定，長的別稱截斷。
 * person：{ name, aliases?, years?, counts?: [{ label, n }], links?: [{ label, to?, href? }] }；
 * 還沒載到時給 null，卡內顯示 loadingLabel（呼叫端可在 open 時才載資料：事件 need）。
 */
const props = withDefaults(
  defineProps<{
    person?: any;
    className?: string;
    width?: number;
    aliasesShown?: number;
    loadingLabel?: string;
  }>(),
  { person: null, className: '', width: 280, aliasesShown: 3, loadingLabel: '人物資料載入中' },
);
const emit = defineEmits<{ (e: 'need'): void }>();
const aliases = computed(() => (props.person?.aliases ?? []).slice(0, props.aliasesShown));
</script>
<template>
  <HoverCard
    :class-name="className"
    :width="width"
    :label="person?.name ?? undefined"
    @mouseenter="emit('need')"
    @focus="emit('need')"
    @click="emit('need')"
    ><slot /><template #card
      ><div v-if="person" class="space-y-1.5"
        ><p class="font-serif text-token-base font-bold text-ink"
          >{{ person.name
          }}<span
            v-if="person.years"
            class="ml-2 text-token-xs font-normal tabular-nums text-ink-faint"
            >{{ person.years }}</span
          ></p
        ><p v-if="aliases.length" class="truncate text-ink-muted"
          >也作{{ aliases.join('、')
          }}<template v-if="(person.aliases?.length ?? 0) > aliasesShown"
            >等 {{ person.aliases.length }} 個稱呼</template
          ></p
        ><p v-if="person.counts?.length" class="tabular-nums text-ink-muted"
          ><template v-for="(c, i) in person.counts" :key="c.label"
            >{{ i ? '・' : '' }}{{ c.label }} {{ c.n }}</template
          ></p
        ><p
          v-if="person.links?.length"
          class="flex flex-wrap gap-x-3 border-t border-line-soft pt-1.5"
          ><template v-for="l in person.links" :key="l.label"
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
