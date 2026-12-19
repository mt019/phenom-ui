import type { InjectionKey, Ref } from 'vue';

// ArticleLayout（sidenotes 版面）右欄的模式，AnnotatedHtml 據此決定是否排頁緣註
export const SIDENOTE_MODE: InjectionKey<Ref<'notes' | 'toc'>> = Symbol('phenom-sidenote-mode');
