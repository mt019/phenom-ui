<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { Search } from 'lucide-vue-next';
import { prepareSuggest, suggest } from '../../search/index.js';
/*
 * 吸頂頂列的全站檢索（combobox），放進 SiteHeader 的 search 欄。打字時下拉依名稱分組列出相符者
 * （篇名、函題、人物稱呼、年目⋯⋯，各站自給），每組至多 limit 筆，末列「在全部文稿中檢索」是
 * Enter 的預設；方向鍵選、Enter 或點擊進該項。Enter 由元件自行處理，輸入法選字中的 Enter
 * （isComposing、keyCode 229）跳過；有送出鈕。沒有 JS 時是一個 GET 表單，照樣送到 action。
 * 窄螢幕（md 以下）只露放大鏡圖示，點開才在頂列下展開輸入列。
 * load()：回傳 { groups, variants }（見 search/suggest.js）；名稱表不進首頁的包，頁面閒置時
 * （requestIdleCallback，無此 API 時延一秒半）先載，聚焦時即可用；preload 設 false 則聚焦才載。
 * 下拉的組、合併列與「看全部」列的規則見 search/suggest.js；組標題寫「共 N 筆」，合併列（同題多封）
 * Enter 或點擊是展開、不是前往，各筆日期展開後各是一個選項。
 * full：{ label(q), to(q) }，末列文字與去處。query：檢索頁把網址上的詞傳進來預填。
 * 參照 phenom-renwen 的 components/renwen/HeaderSearch.vue（DESIGN.md「檢索框」一列）。
 */
const props = withDefaults(
  defineProps<{
    load: () => Promise<{ groups: any[]; variants?: Record<string, string> }>;
    full: { label: (q: string) => string; to: (q: string) => any };
    action?: string;
    query?: string | null;
    placeholder?: string;
    ariaLabel?: string;
    limit?: number;
    preload?: boolean;
    expanded?: boolean;
  }>(),
  {
    action: '',
    query: null,
    placeholder: '檢索',
    ariaLabel: '全站檢索',
    limit: 5,
    preload: true,
    expanded: false,
  },
);
const router = useRouter();
const value = ref('');
watch(
  () => props.query,
  (q) => {
    if (q !== null && q !== undefined) value.value = q;
  },
  { immediate: true },
);
const open = ref(false);
const active = ref(-1);
/* expanded：窄螢幕預設展開輸入列（全站檢索結果頁，頂列框就是該頁唯一的輸入；DESIGN.md「檢索框只出現一次」）。 */
const mobileOpen = ref(props.expanded);
/* 展開狀態的定位一律加 max-md: 前綴：寬螢幕本來就常駐在頂列，不可套窄螢幕的 fixed 定位。12-08 全站檢索頁
   預設展開（expanded）時沒加前綴，寬螢幕上整個表單 fixed 到 top-12 左緣，蓋住左欄站名與眉標。 */
const input = ref<HTMLInputElement>();
const prepared = shallowRef<any>(null);
let loading: Promise<void> | null = null;
function ensure() {
  if (!loading)
    loading = props
      .load()
      .then((data) => {
        prepared.value = prepareSuggest(data.groups, data.variants ?? {});
      })
      .catch(() => {
        loading = null;
      });
}
const base = computed(() =>
  suggest(value.value, prepared.value ?? { variants: {}, groups: [] }, {
    limit: props.limit,
    full: props.full,
  }),
);
/* 合併列（同題多封）點開才列各筆日期；展開的鍵在查詢改變時清掉。 */
const unfolded = ref(new Set<string>());
watch(value, () => (unfolded.value = new Set()));
const options = computed(() =>
  base.value.flatMap((o: any) =>
    o.merged && unfolded.value.has(o.key) ? [o, ...o.children] : [o],
  ),
);
function toggleMerged(o: any) {
  const next = new Set(unfolded.value);
  if (next.has(o.key)) next.delete(o.key);
  else next.add(o.key);
  unfolded.value = next;
}
const showList = computed(() => open.value && options.value.length > 0);
const heading = (i: number) =>
  options.value[i].full || options.value[i].child
    ? ''
    : i > 0 && options.value[i - 1].group === options.value[i].group
      ? ''
      : options.value[i].group;
const uid = `hs-${Math.random().toString(36).slice(2, 8)}`;
const optId = (i: number) => `${uid}-opt-${i}`;

function go(opt?: any) {
  const target = opt ?? options.value[options.value.length - 1];
  if (!target) return;
  if (target.merged) return toggleMerged(target);
  open.value = false;
  mobileOpen.value = false;
  active.value = -1;
  router.push(target.to);
}
function onInput(e: Event) {
  value.value = (e.target as HTMLInputElement).value;
  active.value = -1;
  open.value = true;
}
function onKeydown(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return;
  const n = options.value.length;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    open.value = true;
    if (n) active.value = Math.min(n - 1, active.value + 1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (n) active.value = Math.max(-1, active.value - 1);
  } else if (e.key === 'Escape') {
    if (!showList.value) mobileOpen.value = false;
    open.value = false;
    active.value = -1;
  } else if (e.key === 'Enter') {
    // 不靠瀏覽器的隱式送出（人文來風 11-17 首頁按 Enter 沒有反應）：Enter 一律自行處理。
    e.preventDefault();
    value.value = (e.target as HTMLInputElement).value;
    if (!value.value.trim()) return;
    go(active.value >= 0 ? options.value[active.value] : undefined);
  }
}
function onSubmit() {
  if (value.value.trim()) go();
}
function onFocusout(e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) open.value = false;
}
async function toggleMobile() {
  mobileOpen.value = !mobileOpen.value;
  if (mobileOpen.value) {
    ensure();
    await nextTick();
    input.value?.focus();
  } else open.value = false;
}
let idle: number | undefined;
onMounted(() => {
  if (!props.preload) return;
  const w = window as any;
  idle = w.requestIdleCallback
    ? w.requestIdleCallback(ensure, { timeout: 4000 })
    : window.setTimeout(ensure, 1500);
});
onBeforeUnmount(() => {
  open.value = false;
  const w = window as any;
  if (idle !== undefined) (w.cancelIdleCallback ?? window.clearTimeout)(idle);
});
</script>
<template>
  <div class="relative flex justify-end" @focusout="onFocusout"
    ><button
      type="button"
      class="p-1.5 leading-none text-ink md:hidden"
      aria-label="檢索"
      :aria-expanded="mobileOpen"
      @click="toggleMobile"
      ><Search :size="20" :stroke-width="1.6" aria-hidden="true" /></button
    ><form
      :action="action || undefined"
      method="get"
      role="search"
      :class="[
        'items-center bg-surface-raised md:flex md:w-[24rem] md:max-w-full md:rounded-token-md md:border md:border-line md:focus-within:border-accent',
        mobileOpen
          ? 'flex max-md:fixed max-md:inset-x-0 max-md:top-12 max-md:z-[41] max-md:border-b max-md:border-line max-md:bg-paper max-md:px-4 max-md:py-1'
          : 'hidden',
      ]"
      @submit.prevent="onSubmit"
      ><input
        ref="input"
        :value="value"
        type="text"
        name="q"
        role="combobox"
        :aria-label="ariaLabel"
        aria-autocomplete="list"
        :aria-controls="`${uid}-list`"
        :aria-expanded="showList"
        :aria-activedescendant="active >= 0 ? optId(active) : undefined"
        :placeholder="placeholder"
        enterkeyhint="search"
        autocomplete="off"
        class="min-w-0 flex-1 border-0 bg-transparent py-1.5 pl-3 pr-1.5 text-token-sm text-ink outline-none placeholder:text-ink-faint focus:outline-none focus-visible:outline-none focus:ring-0"
        @input="onInput"
        @focus="
          open = true;
          ensure();
        "
        @keydown="onKeydown"
      /><button
        type="submit"
        class="flex h-[34px] items-center gap-1 px-3 text-token-xs text-ink-muted transition-colors duration-fast hover:text-accent"
        aria-label="檢索"
        ><Search :size="15" :stroke-width="1.8" aria-hidden="true" /><span>檢索</span></button
      ></form
    ><ul
      v-if="showList"
      :id="`${uid}-list`"
      role="listbox"
      aria-label="檢索建議"
      :class="[
        'z-[60] m-0 max-h-[70vh] list-none overflow-auto bg-surface-raised py-1.5 shadow-token-md ring-1 ring-line-soft',
        mobileOpen
          ? 'absolute right-0 top-[calc(100%+6px)] w-[24rem] max-w-[90vw] rounded-token-md max-md:fixed max-md:inset-x-0 max-md:top-[calc(3rem+46px)] max-md:w-auto max-md:max-w-none max-md:rounded-none'
          : 'absolute right-0 top-[calc(100%+6px)] w-[24rem] max-w-[90vw] rounded-token-md',
      ]"
      ><template v-for="(o, i) in options" :key="i"
        ><li
          v-if="heading(i)"
          role="presentation"
          class="mx-3.5 mb-0.5 mt-1.5 text-token-xs tracking-[0.12em] text-ink-faint"
          >{{ heading(i)
          }}<span class="ml-3 tabular-nums tracking-normal">共 {{ o.groupTotal }} 筆</span></li
        ><li
          :id="optId(i)"
          role="option"
          :aria-selected="i === active"
          :class="[
            'flex cursor-pointer items-baseline gap-2.5 border-l-[3px] px-3.5 py-1 text-token-sm leading-normal',
            i === active ? 'border-accent bg-accent-soft' : 'border-transparent',
            o.full ? 'mt-1 border-t border-t-line-soft pt-2' : '',
            o.child ? 'pl-8' : '',
          ]"
          @mousedown.prevent="go(o)"
          @mousemove="active = i"
          ><span
            v-if="o.lead"
            class="whitespace-nowrap text-token-xs tabular-nums text-ink-faint"
            >{{ o.lead }}</span
          :aria-expanded="o.merged ? unfolded.has(o.key) : undefined"
          ><span
            :class="['min-w-0', o.more ? 'text-accent' : o.child ? 'tabular-nums text-ink-muted' : 'text-ink']"
            >{{ o.label }}</span
          ><small class="ml-auto whitespace-nowrap text-token-xs text-ink-faint">{{
            o.sub
          }}</small></li
        ></template
      ></ul
    ></div
  >
</template>
