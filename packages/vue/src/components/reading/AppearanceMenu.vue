<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui';
import { Palette } from 'lucide-vue-next';
import FontSizeControl from '../FontSizeControl.vue';
import {
  PALETTES,
  TEXTURES,
  getSitePaletteId,
  setSitePalette,
  getSiteTextureId,
  setSiteTexture,
} from '../../../core/styles/palettes.js';
defineProps<{ lang?: string; scale?: number; onScaleChange?: (v: number) => void; compact?: boolean }>();
// 定位、碰撞翻轉、Esc、外點關閉與回焦由 Reka UI Popover 處理。
const open = ref(false),
  palette = ref(''),
  texture = ref('');
onMounted(() => {
  palette.value = getSitePaletteId();
  texture.value = getSiteTextureId();
});
function color(id: string) {
  setSitePalette(id);
  palette.value = id;
}
function paper(id: string) {
  setSiteTexture(id);
  texture.value = id;
}
</script>
<template>
  <PopoverRoot v-model:open="open"
    ><PopoverTrigger
      :aria-label="lang === 'en' ? 'Appearance' : '外觀'"
      data-appearance-trigger
      :class="[
        { 'is-compact': compact },
        compact
          ? ''
          : 'lg:h-auto lg:w-auto lg:gap-1.5 lg:rounded-token-sm lg:border lg:border-line-soft lg:px-2 lg:py-1 lg:text-token-xs lg:hover:border-line lg:hover:text-ink',
      ]"
      class="phenom-appearance-button phenom-focusable inline-flex h-11 w-11 items-center justify-center text-ink-muted transition-colors duration-fast hover:text-accent"
      ><Palette :size="20" aria-hidden="true" :class="compact ? '' : 'lg:hidden'" /><Palette v-if="!compact" :size="13" aria-hidden="true" class="max-lg:hidden" /><span :class="compact ? 'sr-only' : 'max-lg:hidden'">{{ lang === 'en' ? 'Appearance' : '外觀' }}</span
    ></PopoverTrigger
    ><PopoverPortal
      ><PopoverContent
        side="bottom"
        align="end"
        :side-offset="6"
        :collision-padding="8"
        :aria-label="lang === 'en' ? 'Appearance' : '外觀'"
        class="phenom-motion-pop z-50 w-[17rem] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-token-md border border-line-soft bg-paper p-3 shadow-token-sm focus:outline-none"
        style="max-height: var(--reka-popover-content-available-height)"
        ><template v-if="onScaleChange"
          ><p class="mb-2 font-accent text-token-xs uppercase tracking-[0.12em] text-ink-faint">{{
            lang === 'en' ? 'Text size' : '字級'
          }}</p
          ><div class="mb-4"
            ><FontSizeControl :scale="scale" :on-change="onScaleChange" /></div></template
        ><p class="mb-2 font-accent text-token-xs uppercase tracking-[0.12em] text-ink-faint">{{
          lang === 'en' ? 'Colour' : '色票'
        }}</p
        ><div class="mb-4 flex flex-wrap gap-1.5"
          ><button
            v-for="p in PALETTES"
            :key="p.id"
            type="button"
            @click="color(p.id)"
            :title="p.name"
            :aria-label="p.name"
            :aria-pressed="palette === p.id"
            class="phenom-focusable flex h-6 w-6 items-center justify-center rounded-full transition-transform duration-fast hover:scale-110"
            :style="{
              backgroundColor: p.vars.surface,
              boxShadow: palette === p.id ? 'inset 0 0 0 1.5px var(--c-ink)' : 'none',
            }"
            ><span class="block h-[9px] w-[9px] rounded-full" :style="{ backgroundColor: p.vars.accent }" /></button></div
        ><p class="mb-2 font-accent text-token-xs uppercase tracking-[0.12em] text-ink-faint">{{
          lang === 'en' ? 'Paper' : '紙紋'
        }}</p
        ><div class="flex flex-wrap gap-1.5"
          ><button
            v-for="t in TEXTURES"
            :key="t.id"
            type="button"
            @click="paper(t.id)"
            :title="t.story"
            :aria-pressed="texture === t.id"
            class="phenom-focusable rounded-token-sm border px-2 py-1 text-token-xs transition-colors duration-fast"
            :style="{
              borderColor: texture === t.id ? 'var(--c-ink)' : 'var(--c-line-soft)',
              color: texture === t.id ? 'var(--c-ink)' : 'var(--c-ink-faint)',
            }"
            >{{ t.name }}</button
          ></div
      ></PopoverContent
    ></PopoverPortal
  ></PopoverRoot>
</template>

<style>
.phenom-appearance-trigger.is-compact { height:44px; width:44px; min-width:44px; padding:0; justify-content:center; border-color:transparent; }
</style>
