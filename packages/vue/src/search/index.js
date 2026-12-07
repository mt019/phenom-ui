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
export { prepareSuggest, suggest } from './suggest.js';
export { readJsonWithProgress, percentOf } from './corpusLoader.js';
export { PERSON_ROLES, parseRoleParam, roleParam, matchesRoles, countRoles } from './personRoles.js';
