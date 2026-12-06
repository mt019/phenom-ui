<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { percentOf, resultGroups, searchSource } from '../../search/index.js';
/*
 * 分層檢索的結果：來源類型一組，組內依命中層次（題名、收發人、提及人物、正文、編按、典藏號）
 * 分小組，每小組先列 perLayer 筆，其餘點了展開。全站檢索頁與欄目頁內檢索用同一支，只差 sourceIds。
 * 來源勾到、而且有查詢時才經 cache.ensure 載入；各來源載到就先列，不等全部。
 * sources：全部來源（次序即結果的組序），各帶 id、label、hrefOf、contextOf、bytes（載入進度的分母）。
 * cache：createSourceCache 的回傳，由站給（模組層級，換頁回來不再載）。
 * widen：欄目範圍時頂端一行，可一鍵改在全站查（{ note, label, to }）。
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
    emptyLabel?: string;
  }>(),
  {
    terms: () => [],
    exclude: () => [],
    person: '',
    glyph: 'loose',
    accept: null,
    perLayer: 5,
    widen: null,
    emptyLabel: '沒有找到符合的內容。',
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
const percent = (s: any) => percentOf(received.value[s.id] ?? 0, s.bytes ?? 0);
const labelOf = (id: string) => props.sources.find((s) => s.id === id)?.label ?? id;
/** 人物模式：此人的本名與其他稱呼（取自已載入來源的 persons）。 */
const personInfo = computed(() => {
  if (!props.person) return null;
  for (const prepared of ready.value.values())
    if (prepared.people?.[props.person]) return prepared.people[props.person];
  return null;
});
const total = computed(() => groups.value.reduce((n, g) => n + g.total, 0));
const opened = ref(new Set<string>());
const keyOf = (g: any, l: any) => `${g.id}:${l.layer}`;
function toggle(key: string) {
  const next = new Set(opened.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  opened.value = next;
}
defineExpose({ total, personInfo });
const LINK =
  'border-b border-transparent text-accent transition-colors duration-fast hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent';
</script>
<template>
  <div v-if="active"
    ><p v-if="widen" class="text-token-sm text-ink-muted"
      >{{ widen.note
      }}<RouterLink v-slot="{ href, navigate }" :to="widen.to" custom
        ><a :href="href" :class="LINK" @click="navigate">{{ widen.label }}</a></RouterLink
      ></p
    ><p v-if="personInfo" class="mt-4 max-w-3xl text-token-body leading-[1.85] text-ink-muted"
      ><span class="font-bold text-ink">{{ personInfo.name }}</span
      ><template v-if="personInfo.forms.length > 1"
        >，稱呼另作{{
          personInfo.forms.filter((f: string) => f !== personInfo.name).join('、')
        }}</template
      >。以下列出此人為收發人、或正文提到此人（不論寫作哪一個稱呼）的各筆。</p
    ><p
      v-for="s in pending"
      :key="s.id"
      class="mt-2 text-token-sm text-ink-muted"
      aria-live="polite"
      >{{ s.label }}載入中<template v-if="percent(s) === null">⋯⋯</template
      ><template v-else
        >，已收到
        <span class="inline-block min-w-[3ch] text-right tabular-nums">{{
          percent(s)
        }}</span>%</template
      ></p
    ><p v-for="id in failed" :key="id" class="mt-2 text-token-sm text-ink-muted"
      >{{ labelOf(id) }}沒有載進來，重新整理這一頁再試一次。</p
    ><p v-if="!pending.length && !total" class="mt-2 text-token-sm text-ink-muted">{{
      emptyLabel
    }}</p
    ><section v-for="g in groups" :key="g.id" class="mt-10 first:mt-4"
      ><h3
        class="flex items-baseline gap-3 border-b border-line pb-2 font-serif text-token-lg font-bold"
        ><span>{{ g.label }}</span
        ><span class="font-sans text-token-xs font-normal tabular-nums text-ink-faint"
          >{{ g.total }} 筆</span
        ></h3
      ><section v-for="l in g.layers" :key="l.layer" class="mt-5"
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
