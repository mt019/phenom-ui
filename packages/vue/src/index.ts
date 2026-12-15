export { default as FontSizeControl } from './components/FontSizeControl.vue';
export { default as RailBrand } from './components/RailBrand.vue';
export { default as ReadingShell } from './components/ReadingShell.vue';
export { useFontScale, FONT_SCALES, FONT_SCALE_STORAGE_KEY } from './composables/useFontScale';
export { useTabParams, STATIC_QUERY_HYDRATION } from './composables/useTabParams';

export { useTabParam } from './composables/useTabParam';
export { bootSitePalette } from '../core/styles/palettes.js';
export { default as ArticleLayout } from './components/reading/ArticleLayout.vue';
export { default as DashboardLayout } from './components/reading/DashboardLayout.vue';
export { default as SiteHeader } from './components/reading/SiteHeader.vue';
export { default as BackLink } from './components/reading/BackLink.vue';
export { default as PageIdentity } from './components/reading/PageIdentity.vue';
export { default as AppearanceMenu } from './components/reading/AppearanceMenu.vue';
export { default as Dropdown } from './components/reading/Dropdown.vue';
export { default as MenuButton } from './components/reading/MenuButton.vue';
export { default as SegmentedControl } from './components/reading/SegmentedControl.vue';
export { default as CiteBlock } from './components/reading/CiteBlock.vue';
export { default as RangeSlider } from './components/reading/RangeSlider.vue';
export { default as FilterBar } from './components/reading/FilterBar.vue';
export { default as SectionLink } from './components/reading/SectionLink.vue';
export { default as ArticleMeta } from './components/reading/ArticleMeta.vue';
export { default as ArticleNav } from './components/reading/ArticleNav.vue';
export { default as ArticlePager } from './components/reading/ArticlePager.vue';
export { default as Prose } from './components/reading/Prose.vue';
export { default as AnnotatedHtml } from './components/reading/AnnotatedHtml.vue';
export { default as ScrollToTop } from './components/reading/ScrollToTop';
export { default as PageShell } from './components/reading/PageShell.vue';

export { useExpandedSet } from './composables/useExpandedSet';
export { default as RailLayout } from './components/reading/RailLayout.vue';
export { default as PdfViewer } from './components/reading/PdfViewer.vue';
export { default as PdfPage } from './components/reading/PdfPage.vue';
export { default as SearchField } from './components/reading/SearchField.vue';
export { default as SearchBox } from './components/reading/SearchBox.vue';
export { default as HeaderSearch } from './components/reading/HeaderSearch.vue';
export { default as LayeredSearchResults } from './components/reading/LayeredSearchResults.vue';
export { default as LayeredSearchToc } from './components/reading/LayeredSearchToc.vue';
export { default as YearRail } from './components/reading/YearRail.vue';
export { default as RunningHead } from './components/reading/RunningHead.vue';
export { default as PersonRoleFacet } from './components/reading/PersonRoleFacet.vue';
export { default as PersonCard } from './components/reading/PersonCard.vue';
export { default as TermCard } from './components/reading/TermCard.vue';
export * from './search/index.js';
export { default as AccordionItem } from './components/reading/AccordionItem.vue';
export { default as Accordion } from './components/reading/Accordion.vue';
export { default as Tabs } from './components/reading/Tabs.vue';
export { default as FacetFilterBar } from './components/reading/FacetFilterBar.vue';

export { default as BookTree } from './components/reading/BookTree.vue';
export { default as ReadingStream } from './components/reading/ReadingStream.vue';
export type { StreamItem, StreamSsrOptions, StreamGroup } from './components/reading/readingStream';
export { useActiveByLine, defaultLine } from './composables/useActiveByLine';
export type { ActiveByLineOptions } from './composables/useActiveByLine';
export { useScrollAnchor } from './composables/useScrollAnchor';
export type { ScrollAnchorOptions } from './composables/useScrollAnchor';
export { useSegmentLoader } from './composables/useSegmentLoader';
export type {
  SegmentLoader,
  SegmentLoaderOptions,
  SegmentState,
} from './composables/useSegmentLoader';
export { default as Eyebrow } from './components/reading/Eyebrow.vue';
export { default as HoverCard } from './components/reading/HoverCard.vue';
export { default as Math } from './components/reading/Math.vue';
export { default as MathText } from './components/reading/MathText.vue';

export { default as SeoHead } from './components/SeoHead';
export { applySeoHead } from './composables/seoHead';
export type { SeoPage, SeoSite, SeoItem } from './composables/seoHead';
export { useStickyTop, useStuckToTop } from './composables/sticky';
export { scrollToY, scrollToAnchor, useAnchorScroll } from './composables/anchorScroll.js';
export { SHELL_PAD_X, SHELL_PAD_X_RAIL, SHELL_PAD_X_TIGHT } from './composables/shellPadding';
export { default as CuePlayer } from './components/transcript/CuePlayer.vue';
