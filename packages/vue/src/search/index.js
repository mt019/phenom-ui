/* 檢索的框架無關模組：分層檢索、頂列下拉預覽、帶進度的語料載入。Node 可直接 import
   （@phenomcanvas/ui-vue/search），元件在 components/reading 的 HeaderSearch、SearchBox、
   LayeredSearchResults。 */
export {
  LAYERS,
  LAYER_LABEL,
  normalize,
  splitTerms,
  prepareSource,
  searchSource,
  snippetHtml,
  resultGroups,
  createSourceCache,
} from './layeredSearch.js';
// 視窗式摘要（React 版 src/search/snippet.js 的同一份）。index 已有以命中位置為單位的 snippetHtml，
// 兩者簽名不同，這裡以 windowSnippetHtml 匯出；要原名 snippetHtml 時 import '@phenomcanvas/ui-vue/search/snippet'。
export { escapeHtml, markHtml, snippetHtml as windowSnippetHtml } from './snippet.js';
export { prepareSuggest, suggest } from './suggest.js';
export { readJsonWithProgress, percentOf } from './corpusLoader.js';
export { PERSON_ROLES, parseRoleParam, roleParam, matchesRoles, countRoles } from './personRoles.js';
