<script setup lang="ts">
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui';
/*
 * 分段切換：幾個互斥的選項並排，單選（範圍「行憲後／行憲前／全部」、檢視「列表／時間軸」這類）。
 * 互動層用 Reka UI 的 ToggleGroup（type="single"）：方向鍵在選項間移動焦點，Space 與 Enter 選取，
 * 焦點與 aria 狀態由它負責。再按已選的那一項不取消選取（單選至少有一項），不發出事件。
 * options：[{ value, label, detail?, count? }]；detail 是窄螢幕（sm 以下）隱藏的補充字，count 是筆數。
 * 選取以 update:modelValue 通知；選項各有自己的網址時，由站端在這個事件裡導覽。
 * rootClass、itemClass、activeClass、inactiveClass：給了就取代預設外觀，站端用自己的色票時從這裡帶。
 */
const props = defineProps<{
  modelValue: string;
  options: {
    value: string;
    label: string;
    detail?: string;
    count?: number | string;
    disabled?: boolean;
  }[];
  ariaLabel: string;
  rootClass?: string;
  itemClass?: string;
  activeClass?: string;
  inactiveClass?: string;
}>();
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>();
function pick(v: unknown) {
  if (typeof v === 'string' && v !== '' && v !== props.modelValue) emit('update:modelValue', v);
}
const ROOT = 'rounded-token-md border border-line bg-paper p-0.5';
const ITEM = 'rounded-token-sm px-3 py-1.5 text-token-sm';
const ON = 'bg-accent-soft text-accent';
const OFF = 'text-ink-muted hover:text-ink';
</script>
<template>
  <ToggleGroupRoot
    type="single"
    :model-value="modelValue"
    :aria-label="ariaLabel"
    :class="['inline-flex', props.rootClass ?? ROOT]"
    @update:model-value="pick"
    ><ToggleGroupItem
      v-for="o in options"
      :key="o.value"
      :value="o.value"
      :disabled="o.disabled"
      :class="[
        'phenom-focusable inline-flex items-center gap-1 whitespace-nowrap font-bold transition-colors duration-fast disabled:opacity-40',
        props.itemClass ?? ITEM,
        o.value === modelValue ? (props.activeClass ?? ON) : (props.inactiveClass ?? OFF),
      ]"
      >{{ o.label }}<span v-if="o.detail" class="hidden font-normal sm:inline">{{ o.detail }}</span
      ><span v-if="o.count != null" class="font-normal tabular-nums opacity-70">{{
        o.count
      }}</span></ToggleGroupItem
    ></ToggleGroupRoot
  >
</template>
