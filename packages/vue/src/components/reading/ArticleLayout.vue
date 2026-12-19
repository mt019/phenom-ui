<script setup lang="ts">
import { computed, h, onMounted, provide, ref } from 'vue';
import { SIDENOTE_MODE } from '../../composables/sidenoteMode';
import SegmentedControl from './SegmentedControl.vue';
import { useHeadings } from '../../composables/useHeadings';
import { useAnchorScroll } from '../../composables/anchorScroll.js';
import PageIdentity from './PageIdentity.vue';
import TableOfContents from './TableOfContents.vue';
import MobileRail from './MobileRail.vue';
import VNodeOutlet from './VNodeOutlet';
const props = withDefaults(
  defineProps<{
    title?: string;
    eyebrow?: string;
    eyebrowBack?: any;
    summary?: string;
    meta?: any;
    nav?: any;
    navBrand?: any;
    /* 閱讀型頁面（逐函、單篇、長文）：左欄全高給文件自己的目錄，站名與站內導覽（navBrand）收成一行
       「站名・本站」的展開鈕，點開才列（站主 12-07：函目被站名與導覽擠到剩兩三列）。brandLabel 是那一行的站名。 */
    readingNav?: boolean;
    brandLabel?: string;
    aside?: any;
    hideToc?: boolean;
    tocLabel?: string;
    tocLevels?: number[];
    tocKey?: any;
    /* 建置期產出的目次 [{ id, text, level, full? }]；傳了就以它畫目次（伺服器端渲染即有），掛載後的
       useHeadings 只負責捲動高亮。未傳時維持掛載後讀正文標題。 */
    tocItems?: { id: string; text: string; level: number; full?: string }[];
    wideContent?: boolean;
    mobileNavLabel?: string;
    asideLabel?: string;
    scaleContent?: boolean;
    children?: any;
    siteNav?: any;
    keepReadingWidth?: boolean;
    citeKey?: any;
    /* 頁緣註版面：右欄頂端「頁緣註｜目次」切換（SegmentedControl），預設頁緣註（AnnotatedHtml 同時傳 sidenotes）；
       左欄原有的 nav 收成可展開的一節放在目次上方。 */
    sidenotes?: boolean;
    /* 預設 true：掛載後掃正文標題、監看子樹變動。連續閱讀流（ReadingStream）傳 false，
       流內每載入一項就會重讀全部標題並重建觀察器；目次改由 tocItems 給。 */
    scanHeadings?: boolean;
  }>(),
  {
    tocLabel: '本頁目次',
    tocLevels: () => [2, 3],
    asideLabel: '本頁',
    scaleContent: true,
    scanHeadings: true,
  },
);
const body = ref<HTMLElement>();
const { items, active } = useHeadings(
  body,
  () => props.tocKey,
  () => props.tocLevels,
  () => props.scanHeadings,
);
useAnchorScroll();
const reserve = computed(() => props.aside || !props.hideToc || props.sidenotes),
  tocList = computed(() => props.tocItems ?? items.value),
  show = computed(
    () => !props.aside && !props.sidenotes && reserve.value && tocList.value.length > 0,
  );
// 頁緣註版面的右欄：「頁緣註」或「目次」擇一，選擇存 localStorage 跨篇沿用；AnnotatedHtml 以 inject 讀取
const SIDE_KEY = 'phenom-side-mode';
const sideMode = ref<'notes' | 'toc'>('notes');
const sideOptions = [
  { value: 'notes', label: '頁緣註' },
  { value: 'toc', label: '目次' },
];
function setSideMode(v: string) {
  sideMode.value = v === 'toc' ? 'toc' : 'notes';
  try {
    localStorage.setItem(SIDE_KEY, sideMode.value);
  } catch {
    /* 無痕視窗等不可寫 */
  }
}
onMounted(() => {
  try {
    if (localStorage.getItem(SIDE_KEY) === 'toc') sideMode.value = 'toc';
  } catch {
    /* 同上 */
  }
});
provide(SIDENOTE_MODE, sideMode);
const toc = () =>
  h(TableOfContents, { items: tocList.value, active: active.value, label: props.tocLabel });
const panels = computed(() =>
  [
    props.nav || props.navBrand
      ? {
          key: 'nav',
          side: 'left',
          label: props.mobileNavLabel ?? '目次',
          head: props.nav ? props.navBrand : null,
          /* 閱讀型頁面的抽屜照桌面左欄：站內導覽收成「站名・本站」一行，目錄佔滿抽屜（站主 12-15：抽屜裡目錄只剩很小空間）。 */
          headLabel: props.nav && props.readingNav ? props.brandLabel : null,
          content: props.nav ?? props.navBrand,
        }
      : null,
    props.aside
      ? { key: 'aside', side: 'right', label: props.asideLabel, content: props.aside }
      : null,
    show.value || (props.sidenotes && !props.hideToc && tocList.value.length > 0)
      ? { key: 'toc', side: 'right', label: props.tocLabel, content: toc() }
      : null,
  ].filter(Boolean),
);
</script>
<template>
  <div
    :class="[
      'mx-auto grid grid-cols-[minmax(0,1fr)] gap-10 px-4 sm:px-6 lg:px-10 xl:px-16 lg:gap-12',
      reserve && wideContent ? 'max-w-[96rem]' : 'max-w-[86rem]',
      reserve && wideContent
        ? 'lg:grid-cols-[15rem_minmax(0,61rem)_14rem]'
        : reserve
          ? 'lg:grid-cols-[15rem_minmax(0,44rem)_14rem]'
          : wideContent
            ? 'lg:grid-cols-[15rem_minmax(0,61rem)]'
            : 'lg:grid-cols-[15rem_minmax(0,44rem)]',
    ]"
    ><aside class="hidden lg:block"
      ><div
        class="sticky top-16 flex max-h-[calc(100vh-6rem)] flex-col border-r border-line-soft pr-5"
        ><details
          v-if="navBrand && readingNav"
          class="group mb-2 shrink-0 border-b border-line-soft pb-2 text-token-xs"
          ><summary
            class="flex cursor-pointer list-none items-baseline gap-2 text-ink-muted transition-colors duration-fast hover:text-accent [&::-webkit-details-marker]:hidden"
            ><span class="min-w-0 flex-1 truncate">{{ brandLabel }}</span
            ><span class="shrink-0 text-ink-faint group-open:text-accent">本站</span></summary
          ><div class="mt-2"><VNodeOutlet :content="navBrand" /></div></details
        ><div v-else-if="navBrand" class="shrink-0"><VNodeOutlet :content="navBrand" /></div
        ><div
          class="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain"
          ><VNodeOutlet :content="nav" /></div></div></aside
    ><article :class="['min-w-0', scaleContent ? 'reader-scale' : '']"
      ><header class="mb-8"
        ><PageIdentity
          :eyebrow="eyebrow"
          :eyebrow-back="eyebrowBack"
          :title="title"
          :summary="summary" /><VNodeOutlet :content="meta" /></header
      ><div ref="body" class="prose-body"
        ><VNodeOutlet :content="children"><slot /></VNodeOutlet></div></article
    ><aside v-if="aside" class="hidden lg:block"
      ><div class="sticky top-16 max-h-[calc(100vh-6rem)] overflow-y-auto overscroll-contain pb-10"
        ><VNodeOutlet :content="aside" /></div></aside
    ><aside v-if="sidenotes && !aside" class="hidden lg:block"
      ><div
        class="sticky top-12 z-[1] max-h-[calc(100vh-4rem)] overflow-y-auto overscroll-contain pb-10"
        ><div class="sticky top-0 mb-3 border-b border-line-soft bg-paper pb-1.5 pt-2"
          ><SegmentedControl
            :model-value="sideMode"
            :options="sideOptions"
            ariaLabel="右欄顯示頁緣註或本頁目次"
            rootClass="gap-4"
            itemClass="phenom-focusable py-0.5 text-token-xs transition-colors duration-fast"
            activeClass="text-ink underline decoration-1 underline-offset-[5px]"
            inactiveClass="text-ink-faint hover:text-ink-muted"
            @update:model-value="setSideMode" /><div
            aria-hidden="true"
            :style="{
              position: 'absolute',
              left: 0,
              right: 0,
              top: '100%',
              height: '1.25rem',
              background: 'linear-gradient(var(--c-paper), transparent)',
              pointerEvents: 'none',
            }" /></div
        ><TableOfContents
          v-if="sideMode === 'toc'"
          :label="tocLabel"
          :items="tocList"
          :active="active" /></div></aside
    ><aside v-if="show" class="hidden lg:block"
      ><div class="sticky top-16 max-h-[calc(100vh-6rem)] overflow-y-auto overscroll-contain pb-10"
        ><TableOfContents :label="tocLabel" :items="tocList" :active="active" /></div></aside
    ><MobileRail :panels="panels"
  /></div>
</template>
