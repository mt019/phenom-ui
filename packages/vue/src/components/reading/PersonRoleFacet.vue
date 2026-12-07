<script setup lang="ts">
import { computed } from 'vue';
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui';
import { PERSON_ROLES } from '../../search/personRoles.js';
/*
 * 人物與文件的關係篩選：收、發、提及、其他，各附筆數，多選取聯集，一個都不選等於不篩，另有「全部相關」
 * 一鍵全選（站主 12-08）。代碼、網址參數與計數在 search/personRoles.js；某人在某一筆裡扮演哪些角色
 * 由各站從自己的資料算，這裡只收計數（counts）與選取（modelValue）。
 * 互動層用 Reka UI 的 ToggleGroup（type="multiple"）：方向鍵在選項間移動、Space 與 Enter 切換、
 * 焦點與 aria-pressed 由它負責。筆數為 0 的角色不列；數字欄寬依最大筆數的位數預留，選取改變時
 * 版面不跳。
 * label：人物名稱，寫在選項前（「朱家驊」）；related：全部相關的筆數（四種聯集，非各項相加）；
 * unit：量詞，預設「封」。
 * 用在兩處：函電篩選列最前面（朱家驊），以及查人物時的結果頂端（任何人）。
 */
const props = withDefaults(
  defineProps<{
    modelValue: string[];
    counts: Record<string, number>;
    related?: number | null;
    label?: string;
    unit?: string;
    allLabel?: string;
    className?: string;
  }>(),
  { related: null, label: '', unit: '封', allLabel: '全部相關', className: '' },
);
const emit = defineEmits<{ (e: 'update:modelValue', value: string[]): void }>();
const options = computed(() => PERSON_ROLES.filter((r) => (props.counts[r.value] ?? 0) > 0));
const allSelected = computed(
  () => options.value.length > 0 && options.value.every((o) => props.modelValue.includes(o.value)),
);
const digits = computed(() =>
  Math.max(
    1,
    ...options.value.map((o) => String(props.counts[o.value]).length),
    String(props.related ?? 0).length,
  ),
);
const set = (value: string[]) => emit('update:modelValue', value);
const toggleAll = () => set(allSelected.value ? [] : options.value.map((o) => o.value));
const CHIP =
  'inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-token-md border px-3 text-token-sm transition-colors duration-fast focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const on = 'border-accent bg-accent-soft text-accent';
const off = 'border-line text-ink-muted hover:border-accent hover:text-accent';
</script>
<template>
  <div
    :class="['flex flex-wrap items-center gap-x-2 gap-y-2', className]"
    role="group"
    :aria-label="label ? `${label}的收發與提及` : '收發與提及'"
    ><span v-if="label" class="mr-1 font-serif text-token-sm font-bold text-ink">{{ label }}</span
    ><button type="button" :aria-pressed="allSelected" :class="[CHIP, allSelected ? on : off]" @click="toggleAll"
      >{{ allLabel
      }}<span
        v-if="related != null"
        class="inline-block text-right tabular-nums opacity-70"
        :style="{ minWidth: `${digits}ch` }"
        >{{ related }}</span
      ></button
    ><ToggleGroupRoot
      type="multiple"
      :model-value="modelValue"
      class="inline-flex flex-wrap items-center gap-2"
      :aria-label="`選擇角色，可複選，全不選為不篩`"
      @update:model-value="(v) => set((v as string[]) ?? [])"
      ><ToggleGroupItem
        v-for="o in options"
        :key="o.value"
        :value="o.value"
        :title="o.hint"
        :class="[CHIP, modelValue.includes(o.value) ? on : off]"
        >{{ o.label
        }}<span
          class="inline-block text-right tabular-nums opacity-70"
          :style="{ minWidth: `${digits}ch` }"
          >{{ counts[o.value] }}</span
        ></ToggleGroupItem
      ></ToggleGroupRoot
    ></div
  >
</template>
