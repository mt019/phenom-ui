<script setup lang="ts">
import { ref } from 'vue';
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui';
import { ChevronDown } from 'lucide-vue-next';
/*
 * 工具列上的選單鈕（「檢視」「匯出」這類）：一顆按鈕加一塊放任意內容的面板。互動層用 Reka UI 的
 * Popover：面板經 Portal 放在 body 底下，定位與碰撞翻轉（不出視窗）、點外關閉、Esc、關閉後焦點回到
 * 按鈕都由它處理，站端不再自掛 document 的 pointerdown 與 keydown。
 * 面板是 dialog 角色，不是 menu：內容可放開關、按鈕、匯出列，語意由內容自己標（例如 role="checkbox"）。
 * label：按鈕文字；panelLabel：面板的無障礙名稱，預設同 label。
 * buttonClass、panelClass：給了就取代預設的外觀類名（顏色、邊框、寬度），結構類名（定位、層級、捲動）
 * 不受影響；站端用自己的色票時從這裡帶。
 * 插槽 default 帶 { close }，面板內的按鈕做完事可收合。
 */
const props = withDefaults(
  defineProps<{
    label: string;
    panelLabel?: string;
    align?: 'start' | 'center' | 'end';
    buttonClass?: string;
    panelClass?: string;
  }>(),
  { align: 'end' },
);
const open = ref(false);
const close = () => {
  open.value = false;
};
const DEFAULT_BUTTON =
  'min-h-8 rounded-token-md border border-line bg-paper px-2.5 py-1.5 text-token-xs text-ink-muted hover:border-ink-faint data-[state=open]:border-accent';
const DEFAULT_PANEL =
  'w-[15.5rem] rounded-token-md border border-line-soft bg-paper p-1.5 shadow-token-sm';
</script>
<template>
  <PopoverRoot v-model:open="open"
    ><PopoverTrigger
      :class="[
        'phenom-focusable inline-flex items-center gap-1.5 transition-colors duration-fast',
        props.buttonClass ?? DEFAULT_BUTTON,
      ]"
      >{{ label
      }}<ChevronDown
        :size="13"
        aria-hidden="true"
        :class="[
          'shrink-0 transition-transform duration-fast',
          open ? 'rotate-180' : '',
        ]" /></PopoverTrigger
    ><PopoverPortal
      ><PopoverContent
        side="bottom"
        :align="align"
        :side-offset="5"
        :collision-padding="8"
        :aria-label="panelLabel ?? label"
        :class="[
          'phenom-motion-pop z-50 max-w-[calc(100vw-1rem)] overflow-y-auto focus:outline-none',
          props.panelClass ?? DEFAULT_PANEL,
        ]"
        style="max-height: var(--reka-popover-content-available-height)"
        ><slot :close="close"
      /></PopoverContent> </PopoverPortal
  ></PopoverRoot>
</template>
