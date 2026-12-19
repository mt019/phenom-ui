<script setup lang="ts">
import { nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import BackLink from './BackLink.vue';
import AppearanceMenu from './AppearanceMenu.vue';
import VNodeOutlet from './VNodeOutlet';
import { Search } from 'lucide-vue-next';
const props = withDefaults(
defineProps<{
  back?: any;
  backIndexHref?: string;
  width?: string;
  lang?: string;
  onLangChange?: (v: string) => void;
  scale?: number;
  onScaleChange?: (v: number) => void;
  search?: any;
  sticky?: boolean;
  currentTitle?: string;
  home?: { href: string; label: string };
}>(),
  { sticky: true },
);
const density = ref(0),
  searchExpanded = ref(false),
  railCount = ref(0),
  headerEl = ref<HTMLElement>(),
  hidden = ref(false),
  past = ref(false),
  h1Text = ref(''),
  titleStyle = ref<Record<string, string>>({}),
  searchStyle = ref<Record<string, string>>({}),
  row = ref<HTMLElement>(),
  tools = ref<HTMLElement>(),
  searchBox = ref<HTMLElement>(),
  homeEl = ref<any>(),
  route = useRoute();
// 浮出的篇名可點，捲回頁首（2026-11-17：首頁不傳 home，捲下去後頂列沒有任何可回上的入口）。
const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });
const shown = () => past.value && !!(props.currentTitle || h1Text.value);
// home 的 href 為絕對網址時用 a，否則交給 RouterLink，站在子路徑（base）下時才會帶上 base。
const isAbsolute = (href: string) => /^[a-z][a-z\d+.-]*:/i.test(href) || href.startsWith('//');
let h1: Element | null = null,
  mo: MutationObserver | undefined;
// 頁面主標題取 main 內第一個 h1；捲出頂列之後，頂列顯示它的文字，位置對齊正文欄左緣。
function publishHeaderHeight() {
  const mobile = window.matchMedia('(max-width: 1023px)').matches;
  const height = mobile && hidden.value ? 0 : (headerEl.value?.offsetHeight ?? row.value?.offsetHeight ?? 48);
  document.documentElement.style.setProperty('--site-header-visible-h', `${height}px`);
  window.dispatchEvent(new window.CustomEvent('phenom-header-change', { detail: { visibleHeight: height, density: density.value } }));
}
watch(hidden, () => { if (typeof window !== 'undefined') publishHeaderHeight(); });
watch(density, async () => { await nextTick(); publishHeaderHeight(); });
// 量寬只依三個輸入：row 的寬、各項固定寬度、目錄鈕數。搜尋欄用最小寬度 120px 計，不讀它的實際
// scrollWidth——收合後搜尋欄 display:none，scrollWidth 變 0，讀它會讓 density 在 0 與 1 之間來回翻，
// 每翻一次又觸發量寬（2026-12-07 phenom-tax 回報 414–1023 寬主執行緒卡死）。
const TOUCH = 44, SEARCH_MIN = 120;
function measureWidth() {
  const width = row.value?.clientWidth ?? 0;
  if (!width) return;
  const font = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
  const homeNode: Element | undefined = homeEl.value?.$el ?? homeEl.value;
  let title = 0;
  if (homeNode) {
    const range = document.createRange();
    range.selectNodeContents(homeNode);
    title = range.getBoundingClientRect().width;
  }
  const count = railCount.value;
  const backWidth = props.back === null ? 0 : 24;
  const normalPad = font * (props.width === 'prose' ? (window.innerWidth >= 640 ? 3 : 2) : window.innerWidth >= 1280 ? 8 : window.innerWidth >= 1024 ? 5 : window.innerWidth >= 640 ? 3 : 2);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  const trigger = tools.value?.querySelector('[data-appearance-trigger]');
  if (context && trigger) context.font = window.getComputedStyle(trigger).font;
  const appearance = (context?.measureText(props.lang === 'en' ? 'Appearance' : '外觀').width ?? 28) + 37;
  const language = props.onLangChange ? 32 : 0;
  const searchWidth = props.search ? SEARCH_MIN + 32 : 0;
  const full = normalPad + backWidth + title + appearance + count * TOUCH + language + searchWidth + font * 3.75 + 8;
  const compact = 16 + backWidth + title + 44 + count * TOUCH + language + (props.search ? 44 : 0) + 24 + 8;
  // 2：連目錄鈕也放不下，兩顆合成一顆（MobileRail 讀取）。
  const next = full <= width ? 0 : compact <= width ? 1 : 2;
  if (next !== density.value) density.value = next;
  if (next === 0 && searchExpanded.value) searchExpanded.value = false;
}

// 頂列各項對齊頁面的欄（2026-12-07 站主：「檢索框要不要設計某種對齊」「沒有重心」）：桌機寬度
// 且頂列未收窄時，檢索欄左緣對齊正文欄左緣（main h1 的左緣），與 VitePress、Docusaurus 等文件站
// 頂列對齊正文欄的作法相同；窄螢幕、收窄或無 h1 時清掉，回到靠右（ml-auto）。h1 的位置不受檢索欄
// 影響，這裡改 margin 不會再觸發自己。
function alignSearch(r: DOMRect | null) {
  const box = searchBox.value;
  const parent = box?.parentElement;
  if (!box || !parent || !r || r.width === 0 || density.value > 0 || window.innerWidth < 1024) {
    if (Object.keys(searchStyle.value).length) searchStyle.value = {};
    return;
  }
  const pr = parent.getBoundingClientRect();
  const pad = parseFloat(getComputedStyle(parent).paddingLeft) || 0;
  const offset = Math.round(r.left - (pr.left + pad));
  const next: Record<string, string> = offset > 0 ? { marginLeft: `${offset}px`, width: 'fit-content' } : {};
  if (next.marginLeft !== searchStyle.value.marginLeft) searchStyle.value = next;
}
function measure() {
  publishHeaderHeight();
  const found = document.querySelector('main h1');
  if (found !== h1) {
    mo?.disconnect();
    h1 = found;
    if (h1 && typeof MutationObserver !== 'undefined') {
      mo = new MutationObserver(measure);
      mo.observe(h1, { childList: true, characterData: true, subtree: true });
    }
  }
  h1Text.value = h1?.textContent?.trim() ?? '';
  if (!h1) {
    past.value = window.scrollY > 160;
    alignSearch(null);
    return;
  }
  const r = h1.getBoundingClientRect();
  past.value = r.bottom < 48;
  alignSearch(r);
  const host = row.value?.getBoundingClientRect();
  // 篇名右緣止於右側第一個看得見的控制項（search 欄內容或外觀鈕）左緣前 16px；控制項不再為篇名讓位
  // （2026-11-17：窄螢幕篇名不顯示，外觀鈕卻跟著淡出，頂列只剩空條）。
  const lefts: number[] = [];
  if (tools.value) lefts.push(tools.value.getBoundingClientRect().left);
  const slotRoot = searchBox.value?.firstElementChild;
  if (slotRoot) {
    const kids = [...slotRoot.children].filter((e) => e.getBoundingClientRect().width > 0);
    for (const e of kids.length ? kids : [slotRoot]) lefts.push(e.getBoundingClientRect().left);
  }
  const limit = lefts.length ? Math.min(...lefts) - 16 : host ? host.right - 16 : 0;
  // 傳了 home 時，篇名接在站名後面成「站名 › 篇名」，起點是站名的右緣，不對齊正文欄。
  const homeNode: Element | undefined = homeEl.value?.$el ?? homeEl.value;
  if (host && homeNode?.getBoundingClientRect) {
    const left = Math.max(0, homeNode.getBoundingClientRect().right - host.left + 6);
    titleStyle.value = {
      left: `${left}px`,
      maxWidth: `${Math.max(0, limit - host.left - left)}px`,
    };
  } else if (host && r.width > 0) {
    const left = Math.max(0, r.left - host.left);
    titleStyle.value = {
      left: `${left}px`,
      maxWidth: `${Math.max(0, Math.min(r.width, limit - host.left - left))}px`,
    };
  }
}
watch(
  () => route.fullPath,
  async () => {
    await nextTick();
    measure();
  },
);
function railChanged(e: any) {
  railCount.value = Number(e.detail?.count ?? 0);
  nextTick(measureWidth);
}
let cleanup = () => {};
onMounted(() => {
  railCount.value = Number(tools.value?.querySelector('[data-phenom-mobile-rail-slot]')?.getAttribute('data-rail-count') ?? 0);
  window.addEventListener('phenom-rail-change', railChanged);
  document.fonts?.addEventListener?.('loadingdone', measureWidth);
  let last = window.scrollY,
    frame = 0;
  measureWidth();
  measure();
  // 唯一的 ResizeObserver：row 的寬度變了重量寬，頂列高度變了重發高度；數值沒變就不動作。
  let lastW = -1, lastH = -1;
  const sizeObserver = typeof window.ResizeObserver === 'function'
    ? new window.ResizeObserver(() => {
        const w = row.value?.clientWidth ?? 0, h = headerEl.value?.offsetHeight ?? 0;
        if (w !== lastW) { lastW = w; measureWidth(); }
        if (h !== lastH) { lastH = h; publishHeaderHeight(); }
      })
    : null;
  if (row.value) sizeObserver?.observe(row.value);
  if (headerEl.value) sizeObserver?.observe(headerEl.value);
  function scroll() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      measure();
      const y = window.scrollY;
      if (searchExpanded.value) { hidden.value=false; last=y; return; }
      if (y < 64) hidden.value = false;
      else if (y > last + 4) hidden.value = true;
      else if (y < last - 8) hidden.value = false;
      else return;
      last = y;
    });
  }
  window.addEventListener('scroll', scroll, { passive: true });
  const resizeHeader = () => { measureWidth(); measure(); };
  window.addEventListener('resize', resizeHeader);
  cleanup = () => {
    window.removeEventListener('scroll', scroll);
    window.removeEventListener('resize', resizeHeader);
    window.removeEventListener('phenom-rail-change', railChanged);
    document.fonts?.removeEventListener?.('loadingdone', measureWidth);
    sizeObserver?.disconnect();
    mo?.disconnect();
    cancelAnimationFrame(frame);
  };
});
onBeforeUnmount(() => { cleanup(); document.documentElement.style.removeProperty('--site-header-visible-h'); });
</script>
<template>
  <div
    ref="headerEl"
    :data-header-density="density"
    :class="[
      'mb-6 phenom-site-header',
      sticky
        ? `phenom-site-header--sticky bg-paper max-lg:sticky max-lg:top-0 max-lg:z-40 max-lg:transition-transform max-lg:duration-200 lg:sticky lg:top-0 lg:z-40 lg:border-b lg:border-line-soft ${hidden ? 'max-lg:-translate-y-full' : ''}`
        : `max-lg:sticky max-lg:top-0 max-lg:z-40 max-lg:bg-paper max-lg:transition-transform max-lg:duration-200 ${hidden ? 'max-lg:-translate-y-full' : ''}`,
    ]"
    ><div
      ref="row"
      :class="[
        'phenom-header-row relative mx-auto flex items-center justify-between gap-4',
        sticky ? 'h-12' : 'py-2',
        width === 'prose'
          ? 'px-4 sm:px-6 max-w-[52rem]'
          : 'px-4 sm:px-6 lg:px-10 xl:px-16 max-w-[86rem]',
      ]"
      ><BackLink class="phenom-header-back" :back="back" :index-href="backIndexHref" /><component
        v-if="home"
        ref="homeEl"
        :is="isAbsolute(home.href) ? 'a' : RouterLink"
        v-bind="isAbsolute(home.href) ? { href: home.href } : { to: home.href }"
        class="phenom-site-header__home ml-3 block min-w-0 max-w-[45%] shrink truncate font-display text-token-sm font-medium leading-tight text-ink underline-offset-4 decoration-1 hover:underline focus-visible:underline sm:max-w-[16rem]"
        >{{ home.label }}</component
      ><button
        type="button"
        title="回到頁首"
        :tabindex="shown() ? 0 : -1"
        :aria-hidden="shown() ? undefined : 'true'"
        @click="toTop"
        :style="titleStyle"
        :class="[
          'phenom-site-header__title absolute top-1/2 max-lg:hidden -translate-y-1/2 truncate whitespace-nowrap text-left text-token-sm text-ink-muted transition-opacity duration-fast hover:text-ink',
          shown() ? 'opacity-100' : 'pointer-events-none opacity-0',
        ]"
        ><template v-if="home"><span class="mr-1.5 text-ink-faint">›</span></template
        >{{ currentTitle || h1Text }}</button
      ><div
        v-if="search"
        :class="['phenom-header-search flex-1 px-4 sm:px-8', home ? 'min-w-fit' : 'min-w-0', {'is-compact':density>0,'is-open':searchExpanded}]"
        ><div ref="searchBox" class="ml-auto max-w-xl" :style="searchStyle"><VNodeOutlet :content="search" /></div></div
      ><span v-else class="flex-1" /><div ref="tools" class="relative z-10 flex items-center gap-1 bg-paper"
        ><span data-phenom-mobile-rail-slot class="flex items-center lg:hidden" /><button v-if="search && density" type="button" class="phenom-header-search-toggle" aria-label="搜尋" :aria-expanded="searchExpanded" @click="searchExpanded=!searchExpanded"><Search :size="18" /></button><button
          v-if="onLangChange"
          type="button"
          @click="onLangChange(lang === 'en' ? 'zh' : 'en')"
          class="text-token-xs text-ink-muted"
          >{{ lang === 'en' ? '中文' : 'EN' }}</button
        ><AppearanceMenu
          :compact="density > 0"
          :lang="lang"
          :scale="scale"
          :on-scale-change="onScaleChange" /></div></div
    ><div data-phenom-header-secondary-slot class="bg-paper" /></div>
</template>

<style>
.phenom-site-header[data-header-density="1"] .phenom-header-row,
.phenom-site-header[data-header-density="2"] .phenom-header-row { gap:4px; padding-inline:8px; height:48px; }
.phenom-site-header[data-header-density="1"] .phenom-site-header__home,
.phenom-site-header[data-header-density="2"] .phenom-site-header__home { margin-left:0; max-width:none; flex:1 1 auto; }
.phenom-site-header[data-header-density="1"] .phenom-header-back,
.phenom-site-header[data-header-density="2"] .phenom-header-back { max-width:24px; width:24px; flex:0 0 24px; margin:0; padding:0; overflow:hidden; white-space:nowrap; }
.phenom-site-header[data-header-density="1"] .phenom-header-row > span.flex-1,
.phenom-site-header[data-header-density="2"] .phenom-header-row > span.flex-1 { display:none; }
.phenom-site-header[data-header-density="1"] [data-phenom-mobile-rail-slot] button,
.phenom-site-header[data-header-density="2"] [data-phenom-mobile-rail-slot] button { min-width:44px; min-height:44px; width:44px; padding:0; }
.phenom-header-search-toggle { display:flex; justify-content:center; align-items:center; height:44px; width:44px; flex:none; color:var(--c-ink-muted); }
.phenom-header-search.is-compact { display:none; position:absolute; top:100%; left:8px; right:8px; min-width:0; padding:8px; background:var(--c-paper); border-bottom:1px solid var(--c-line); z-index:45; }
.phenom-header-search.is-compact.is-open { display:block; }
</style>

<style>
.phenom-site-header[data-header-density="1"] .phenom-header-back a,
.phenom-site-header[data-header-density="2"] .phenom-header-back a { display:flex; align-items:center; width:24px; height:44px; font-size:16px; white-space:nowrap; }
.phenom-site-header[data-header-density="1"] .phenom-site-header__home,
.phenom-site-header[data-header-density="2"] .phenom-site-header__home { height:44px; line-height:44px; }
</style>
