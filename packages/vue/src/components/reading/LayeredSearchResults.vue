<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { Info, X } from 'lucide-vue-next';
import HoverCard from './HoverCard.vue';
import { percentOf, resultGroups, searchSource } from '../../search/index.js';
/*
 * 分層檢索的結果：來源類型一組，組內依命中層次（題名、收發人、提及人物、正文、編按、典藏號）
 * 分小組，每小組先列 perLayer 筆，其餘點了展開。全站檢索頁與欄目頁內檢索用同一支，只差 sourceIds。
 * 來源勾到、而且有查詢時才經 cache.ensure 載入；各來源載到就先列，不等全部。
 * sources：全部來源（次序即結果的組序），各帶 id、label、hrefOf、contextOf、bytes（載入進度的分母）。
 * cache：createSourceCache 的回傳，由站給（模組層級，換頁回來不再載）。
 * widen：欄目範圍時頂端一行，可一鍵改在全站查（{ note, label, to }）。
 * 結果頂端第一眼是查詢本身（站主 12-07）：人物模式為大字人名、「人物」標籤、生卒年（人物資料有 years
 * 才顯示）與 Wikidata 連結（有 wikidata 才顯示），稱呼只列前三個、其餘「等 N 個稱呼」點了展開；
 * 關鍵詞為「「詞」的檢索結果　共 N 筆」。頂端的清除鈕（事件 clear）與 ⓘ（插槽 info 可換掉預設說明）
 * 只在頁上沒有別的檢索框時留（showClear、showInfo，預設開）：函電頁的檢索框標籤已有 ×、框旁已有 ⓘ，
 * 兩處重複（站主 12-08），該頁兩個都傳 false。人物模式頂端的收、發、提及篩選由插槽 person-facet
 * 給（PersonRoleFacet），有此插槽時不再印預設的「收發人 N・正文提及 N」。
 * personName：人物資料載到之前先顯示的名字。結果頁網址帶 #lsr-來源 時，該組載到後捲到位。
 * 初版寫於 phenom-zhujiahua 的 LayeredSearch.vue。
 */
const props = withDefaults(
  defineProps<{
    sources: any[];
    cache: {
      peek(id: string): any;
      ensure(id: string, onProgress?: (n: number) => void): Promise<any>;
    };
    sourceIds: string[];
    terms?: string[];
    exclude?: string[];
    person?: string;
    glyph?: string;
    accept?: ((record: any) => boolean) | null;
    perLayer?: number;
    widen?: { note?: string; label: string; to: any } | null;
    personName?: string;
    emptyLabel?: string;
    showClear?: boolean;
    showInfo?: boolean;
  }>(),
  {
    terms: () => [],
    exclude: () => [],
    person: '',
    glyph: 'loose',
    accept: null,
    perLayer: 5,
    widen: null,
    personName: '',
    showClear: true,
    showInfo: true,
    emptyLabel: '可以換一個寫法或較短的詞、改用異體字折合，或改查人物的本名、字號。',
  },
);
const ready = shallowRef(new Map<string, any>());
const received = ref<Record<string, number>>({});
const failed = ref(new Set<string>());
const active = computed(() => props.terms.length > 0 || Boolean(props.person));
const chosen = computed(() => props.sources.filter((s) => props.sourceIds.includes(s.id)));

watch(
  [active, () => props.sourceIds.join(',')],
  () => {
    if (!active.value || typeof window === 'undefined') return;
    for (const s of chosen.value) {
      const have = props.cache.peek(s.id);
      if (have) {
        if (!ready.value.has(s.id)) ready.value = new Map(ready.value).set(s.id, have);
        continue;
      }
      props.cache
        .ensure(s.id, (bytes) => (received.value = { ...received.value, [s.id]: bytes }))
        .then((prepared) => (ready.value = new Map(ready.value).set(s.id, prepared)))
        .catch(() => (failed.value = new Set(failed.value).add(s.id)));
    }
  },
  { immediate: true },
);

const groups = computed(() => {
  if (!active.value) return [];
  const query = {
    terms: props.terms,
    exclude: props.exclude,
    person: props.person,
    glyph: props.glyph as 'loose' | 'strict',
    accept: props.accept,
  };
  const results = Object.fromEntries(
    chosen.value
      .filter((s) => ready.value.has(s.id))
      .map((s) => [s.id, searchSource(ready.value.get(s.id), query)]),
  );
  return resultGroups(chosen.value, results);
});
const pending = computed(() =>
  chosen.value.filter((s) => !ready.value.has(s.id) && !failed.value.has(s.id)),
);
/* 等待時只畫一條細進度線（站主 12-07：不顯示「載入中、已收到 N%」字樣）；結果先到的來源先列。 */
const progress = computed(() => {
  const total = pending.value.reduce((n, s) => n + (s.bytes ?? 0), 0);
  const got = pending.value.reduce((n, s) => n + (received.value[s.id] ?? 0), 0);
  return percentOf(got, total);
});
const labelOf = (id: string) => props.sources.find((s) => s.id === id)?.label ?? id;
/** 人物模式：此人的本名與其他稱呼（取自已載入來源的 persons）。 */
const personInfo = computed(() => {
  if (!props.person) return null;
  for (const prepared of ready.value.values())
    if (prepared.people?.[props.person]) return prepared.people[props.person];
  return null;
});
const total = computed(() => groups.value.reduce((n, g) => n + g.total, 0));
/* 只列有命中的來源；全部為 0 時只顯示一行「沒有找到」與建議（站主 12-07）。 */
const shownGroups = computed(() => groups.value.filter((g: any) => g.total > 0));
const opened = ref(new Set<string>());
const keyOf = (g: any, l: any) => `${g.id}:${l.layer}`;
function toggle(key: string) {
  const next = new Set(opened.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  opened.value = next;
}
const emit = defineEmits<{
  (e: 'clear'): void;
  (e: 'outline', value: { toc: any[]; person: any }): void;
}>();
/* 結果的目次（來源 → 層次，各帶筆數與錨點 id），給右欄 LayeredSearchToc；人物模式另帶人物資料。 */
const tocId = (src: string, layer?: string) => (layer ? `lsr-${src}-${layer}` : `lsr-${src}`);
const toc = computed(() =>
  shownGroups.value.map((g: any) => ({
    id: tocId(g.id),
    label: g.label,
    count: g.total,
    children: g.layers.map((l: any) => ({
      id: tocId(g.id, l.layer),
      label: l.label,
      count: l.rows.length,
    })),
  })),
);
watch(
  [toc, () => personInfo.value],
  () => emit('outline', { toc: toc.value, person: personInfo.value }),
  { immediate: true },
);
const layerCount = (layer: string) =>
  groups.value.reduce(
    (n, g) => n + (g.layers.find((l: any) => l.layer === layer)?.rows.length ?? 0),
    0,
  );
const otherForms = computed(() =>
  personInfo.value ? personInfo.value.forms.filter((f: string) => f !== personInfo.value.name) : [],
);
const formsOpen = ref(false);
const queryText = computed(() => props.terms.join(' '));
defineExpose({ total, personInfo, toc });
const slots = defineSlots<{ info?: () => any; empty?: () => any; 'person-facet'?: () => any }>();
const wikidataHref = computed(() => {
  const w = personInfo.value?.wikidata;
  if (!w) return '';
  return /^https?:/.test(w) ? w : `https://www.wikidata.org/wiki/${w}`;
});
/* 網址的 #lsr-來源：結果分組載到才有該錨點，載到之後捲一次。 */
let hashDone = false;
watch(shownGroups, async () => {
  if (hashDone || typeof window === 'undefined' || !window.location.hash) return;
  const id = decodeURIComponent(window.location.hash.slice(1));
  if (!id.startsWith('lsr-')) return;
  await nextTick();
  const el = document.getElementById(id);
  if (!el) return;
  hashDone = true;
  el.scrollIntoView({ block: 'start' });
});
/* 頂端一行同一條基線：大字標題、標籤、筆數、ⓘ、× 以 items-baseline 排；圖示只有 15px，
   以小字的字高為準下移 0.15em，對齊小字的中線，不對齊大字（站主 12-08「歪歪扭扭」）。 */
const ICON_BTN =
  'shrink-0 rounded-full p-1 text-ink-muted transition-colors duration-fast hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const LINK =
  'border-b border-transparent text-accent transition-colors duration-fast hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent';
</script>
<template>
  <div v-if="active"
    ><header class="flex flex-wrap items-baseline gap-x-3 gap-y-1"
      ><template v-if="person"
        ><h2 class="font-serif text-token-2xl font-bold leading-tight text-ink">{{
          personInfo?.name ?? personName ?? person
        }}</h2
        ><span
          class="rounded-token-sm bg-accent-soft px-1.5 text-token-xs leading-[1.6] text-accent"
          >人物</span
        ><span
          v-if="personInfo?.years"
          class="text-token-sm tabular-nums text-ink-muted"
          >{{ personInfo.years }}</span
        ><a
          v-if="wikidataHref"
          :href="wikidataHref"
          rel="noopener"
          target="_blank"
          :class="LINK"
          class="text-token-sm"
          >Wikidata</a
        ><span
          v-if="!pending.length && !slots['person-facet']"
          class="text-token-sm tabular-nums text-ink-muted"
          >收發人 {{ layerCount('parties') }}・正文提及 {{ layerCount('persons') }}</span
        ></template
      ><h2 v-else class="font-serif text-token-lg font-bold leading-snug text-ink"
        >「{{ queryText }}」的檢索結果<span
          v-if="!pending.length"
          class="ml-3 font-sans text-token-sm font-normal tabular-nums text-ink-muted"
          >共 {{ total }} 筆</span
        ></h2
      ><span
        v-if="showInfo || showClear"
        class="inline-flex items-baseline gap-1 text-token-sm"
        ><HoverCard v-if="showInfo" label="這份結果怎麼排" :width="360" :class-name="ICON_BTN"
          ><Info :size="15" aria-hidden="true" class="translate-y-[0.15em]" /><template #card
            ><div class="space-y-2 text-token-xs leading-relaxed text-ink-muted"
              ><slot name="info"
                ><p v-if="person"
                  >列出此人為收發人、或正文提到此人（不論寫作哪一個稱呼）的各筆；判不了是誰的稱呼不算。</p
                ><p
                  >結果先按來源分組，組內依命中之處分為題名、收發人、提及人物、正文、編按、典藏號；一筆命中幾處時歸最前面的那一處。各組照原書次序。</p
                ></slot
              ></div
            ></template
          ></HoverCard
        ><button
          v-if="showClear"
          type="button"
          :class="ICON_BTN"
          aria-label="清除檢索"
          @click="emit('clear')"
          ><X :size="15" aria-hidden="true" class="translate-y-[0.15em]" /></button></span></header
    ><div v-if="person && slots['person-facet']" class="mt-3"><slot name="person-facet" /></div
    ><p v-if="person && otherForms.length" class="mt-1 text-token-sm text-ink-muted"
      >也作{{ (formsOpen ? otherForms : otherForms.slice(0, 3)).join('、')
      }}<button
        v-if="otherForms.length > 3"
        type="button"
        class="ml-1 border-b border-transparent text-ink-faint transition-colors duration-fast hover:border-accent hover:text-accent"
        :aria-expanded="formsOpen"
        @click="formsOpen = !formsOpen"
        >{{ formsOpen ? '收起' : `等 ${otherForms.length} 個稱呼` }}</button
      ></p
    ><p v-if="widen" class="mt-3 text-token-sm text-ink-muted"
      >{{ widen.note
      }}<RouterLink v-slot="{ href, navigate }" :to="widen.to" custom
        ><a :href="href" :class="LINK" @click="navigate">{{ widen.label }}</a></RouterLink
      ></p
    ><div
      v-if="pending.length"
      class="mt-3 h-0.5 w-full overflow-hidden bg-line-soft"
      role="progressbar"
      aria-label="檢索資料載入"
      :aria-valuenow="progress ?? undefined"
      aria-valuemin="0"
      aria-valuemax="100"
      ><div
        class="h-full bg-accent transition-[width] duration-200"
        :style="{ width: `${progress ?? 15}%` }"
      ></div></div
    ><p v-for="id in failed" :key="id" class="mt-2 text-token-sm text-ink-muted"
      >{{ labelOf(id) }}沒有載進來，重新整理這一頁再試一次。</p
    ><div v-if="!pending.length && !total" class="mt-4 text-token-body text-ink-muted"
      ><p>沒有找到{{ person ? '此人的函' : `「${queryText}」` }}。</p
      ><p class="mt-1 text-token-sm"
        ><slot name="empty">{{ emptyLabel }}</slot></p
      ></div
    ><section
      v-for="g in shownGroups"
      :key="g.id"
      :id="tocId(g.id)"
      class="mt-10 scroll-mt-28 first:mt-4"
      ><h3
        class="flex items-baseline gap-3 border-b border-line pb-2 font-serif text-token-lg font-bold"
        ><span>{{ g.label }}</span
        ><span class="font-sans text-token-xs font-normal tabular-nums text-ink-faint"
          >{{ g.total }} 筆</span
        ></h3
      ><section
        v-for="l in g.layers"
        :key="l.layer"
        :id="tocId(g.id, l.layer)"
        class="mt-5 scroll-mt-28"
        ><h4 class="text-token-sm font-bold text-ink-muted"
          >{{ l.label
          }}<span class="ml-2 font-normal tabular-nums text-ink-faint"
            >{{ l.rows.length }} 筆</span
          ></h4
        ><ol class="mt-2"
          ><li
            v-for="row in opened.has(keyOf(g, l)) ? l.rows : l.rows.slice(0, perLayer)"
            :key="row.id"
            class="border-b border-line-soft py-3 last:border-0"
            ><RouterLink v-slot="{ href, navigate }" :to="row.href" custom
              ><a
                :href="href"
                class="font-serif text-token-body font-bold text-ink transition-colors duration-fast hover:text-accent"
                @click="navigate"
                >{{ row.title }}</a
              ></RouterLink
            ><p v-if="row.context.length" class="mt-0.5 text-token-xs text-ink-faint">{{
              row.context.join('／')
            }}</p
            ><p
              v-if="row.snippetHtml"
              class="mt-1.5 text-token-sm leading-relaxed text-ink-muted [&_mark]:bg-accent-soft [&_mark]:text-accent"
              ><span v-html="row.snippetHtml"></span
              ><span v-if="row.more" class="ml-2 text-ink-faint">另有 {{ row.more }} 處</span></p
            ></li
          ></ol
        ><button
          v-if="l.rows.length > perLayer"
          type="button"
          class="mt-2 border-b border-transparent text-token-sm text-ink-muted transition-colors duration-fast hover:border-accent hover:text-accent"
          @click="toggle(keyOf(g, l))"
          >{{
            opened.has(keyOf(g, l)) ? '收起' : `展開其餘 ${l.rows.length - perLayer} 筆`
          }}</button
        ></section
      ></section
    ></div
  >
</template>
