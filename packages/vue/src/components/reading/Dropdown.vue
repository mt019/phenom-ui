<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxPortal,
  ComboboxRoot,
  ComboboxTrigger,
  ComboboxViewport,
} from 'reka-ui';
import { Check, ChevronDown, Search } from 'lucide-vue-next';
const props = withDefaults(
  defineProps<{
    value?: string;
    onChange?: (value: string) => void;
    options: any[];
    placeholder?: string;
    searchable?: boolean;
    align?: string;
    className?: string;
    buttonClassName?: string;
    panelWidth?: string;
  }>(),
  { placeholder: '請選擇', align: 'left', panelWidth: 'w-56' },
);
// 開合、方向鍵與 Home／End 移動、aria-activedescendant、捲入可視範圍、Esc 與回焦由 Reka UI Combobox
// 處理。Reka 把 listbox 角色放在整個面板，輸入框在裡面不合法，所以把 listbox 標在只含選項的 div。輸入框在面板內；選項不超過 12 筆時輸入框藏起來（sr-only），保留鍵盤與讀屏的 combobox 語意。
const open = ref(false),
  query = ref(''),
  listId = useId();
const canSearch = computed(() => props.searchable ?? props.options.length > 12),
  selected = computed(() => props.options.find((o) => o.value === props.value)),
  filtered = computed(() =>
    props.options.filter((o) => o.label.toLowerCase().includes(query.value.trim().toLowerCase())),
  );
watch(open, (value) => {
  if (!value) query.value = '';
});
function pick(v: any) {
  if (typeof v === 'string') props.onChange?.(v);
}
</script>
<template>
  <ComboboxRoot
    v-model:open="open"
    :model-value="value"
    :ignore-filter="true"
    @update:model-value="pick"
    ><ComboboxAnchor :class="['relative', className]"
      ><ComboboxTrigger
        tabindex="0"
        @keydown.down.prevent="open = true"
        @keydown.up.prevent="open = true"
        :aria-label="selected?.label ?? placeholder"
        :class="[
          'phenom-focusable inline-flex items-center gap-1 rounded-token-md border border-line px-2 py-0.5 text-token-xs text-ink-muted transition-colors duration-fast hover:border-ink-faint',
          buttonClassName,
        ]"
        ><span class="truncate">{{ selected?.label ?? placeholder }}</span
        ><ChevronDown :size="12" class="shrink-0 text-ink-faint" /></ComboboxTrigger
    ></ComboboxAnchor
    ><ComboboxPortal
      ><ComboboxContent
        position="popper"
        :align="align === 'right' ? 'end' : 'start'"
        :side-offset="4"
        :collision-padding="8"
        role="presentation"
        :class="[
          'phenom-motion-pop z-50 overflow-hidden rounded-token-md border border-line-soft bg-paper shadow-token-sm',
          panelWidth,
        ]"
        ><div :class="canSearch ? 'relative border-b border-line-soft' : 'sr-only'"
          ><Search
            v-if="canSearch"
            :size="13"
            class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" /><ComboboxInput
            v-model="query"
            :display-value="() => ''"
            :aria-label="placeholder"
            :aria-controls="open ? listId : undefined"
            :placeholder="canSearch ? '搜尋…' : undefined"
            :class="
              canSearch
                ? 'w-full bg-transparent py-2 pl-8 pr-2 text-token-xs text-ink placeholder:text-ink-faint focus:outline-none'
                : ''
            " /></div
        ><ComboboxViewport class="max-h-60 overflow-y-auto py-1"
          ><div :id="listId" role="listbox" :aria-label="placeholder"
          ><div v-if="!filtered.length" class="px-3 py-2 text-token-xs text-ink-faint">無相符</div
          ><ComboboxItem
            v-for="o in filtered"
            :key="o.value"
            :value="o.value"
            :text-value="o.label"
            :class="[
              'flex w-full cursor-default items-center gap-2 px-3 py-1.5 text-left text-token-xs outline-none transition-colors duration-fast data-[highlighted]:bg-surface-raised',
              o.value === value ? 'text-accent' : 'text-ink-muted',
            ]"
            ><Check
              :size="12"
              :class="['shrink-0', o.value === value ? 'opacity-100' : 'opacity-0']"
            /><span class="min-w-0 flex-1 truncate">{{ o.label }}</span
            ><span v-if="o.hint" class="shrink-0 tabular-nums text-ink-faint">{{
              o.hint
            }}</span></ComboboxItem
          ></div></ComboboxViewport
        ></ComboboxContent
      ></ComboboxPortal
    ></ComboboxRoot
  >
</template>
