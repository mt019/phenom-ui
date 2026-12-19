<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  onUpdated,
  ref,
  shallowRef,
  watch,
} from 'vue';
import { scrollToY } from '../../composables/anchorScroll.js';
import { defaultLine, useActiveByLine } from '../../composables/useActiveByLine';
import { useScrollAnchor } from '../../composables/useScrollAnchor';
import { useSegmentLoader } from '../../composables/useSegmentLoader';
import {
  buildStreamGroups,
  resolveSsr,
  segmentKeyOf,
  type StreamItem,
  type StreamSsrOptions,
} from './readingStream';
/*
 * 連續閱讀流：把一長串項目（詞條、函電、篇）接成一條可往下捲的文件流，網址與左欄跟著讀到的項目走。
 * 呼叫端給完整的輕量清單 items 與按段取內容的 loadSegment；元件不認識內容的資料形狀，內容由
 * item slot 畫。三級渲染：群組佔位（只有標題與估高）、項目骨架（標題與連結）、項目完整。
 * 伺服器端與水合第一次渲染只輸出 ssr 指定的項目與群組，由 peekSegment 同步取得內容，不發請求。
 * 內容換入時以 useScrollAnchor 保持視窗頂端不動；讀到哪一項以 useActiveByLine 量一條細帶。
 * 根網址由呼叫端定，元件不碰路由，只發事件。v1 渲染後不回收項目。
 * 吸頂的書眉（RunningHead）高 36px，line 的預設值已避開頂列與書眉。
 */
type Data = Record<string, unknown>;
type SyncUrl = false | 'hash' | ((item: StreamItem) => string | null);
const props = withDefaults(
  defineProps<{
    items: StreamItem[];
    loadSegment: (key: string) => Promise<Data>;
    peekSegment?: (key: string) => Data | null;
    ssr?: StreamSsrOptions;
    initialId?: string | null;
    activeId?: string | null;
    line?: number | (() => number);
    prefetch?: string;
    deferGroups?: boolean;
    estimate?: (item: StreamItem, data?: unknown) => number;
    syncUrl?: SyncUrl;
    resolveAnchor?: (raw: string) => string | null;
    interceptLink?: (href: string) => string | null;
    itemTag?: string;
  }>(),
  {
    initialId: null,
    activeId: null,
    prefetch: '150%',
    deferGroups: true,
    syncUrl: false,
    itemTag: 'article',
  },
);
const emit = defineEmits<{
  (e: 'active', item: StreamItem | null): void;
  (e: 'update:activeId', id: string | null): void;
  (e: 'loaded', key: string, data: Data): void;
  (e: 'segment-error', key: string, error: unknown): void;
  (
    e: 'scan',
    payload: { item: StreamItem | null; lineY: number; root: HTMLElement | undefined },
  ): void;
}>();

const root = ref<HTMLElement>();
const groups = computed(() => buildStreamGroups(props.items));
const itemById = computed(() => new Map(props.items.map((it) => [it.id, it])));
const indexById = computed(() => new Map(props.items.map((it, i) => [it.id, i])));
const groupKeyById = computed(() => {
  const map = new Map<string, string>();
  for (const g of groups.value) for (const it of g.items) map.set(it.id, g.key);
  return map;
});

const loader = useSegmentLoader<Data>({
  load: (key) => props.loadSegment(key),
  peek: (key) => props.peekSegment?.(key) ?? null,
  onLoaded: (key, data) => emit('loaded', key, data),
  onError: (key, error) => emit('segment-error', key, error),
});

// 起始狀態只取決於 props，伺服器端與水合算出同一份
const plan = resolveSsr(props.items, props.ssr, props.initialId);
for (const id of plan.ids) {
  const item = itemById.value.get(id);
  if (item) loader.hydrate(segmentKeyOf(item));
}
const shown = shallowRef(new Set<string>(plan.ids));
const open = shallowRef(
  new Set<string>(props.deferGroups ? plan.groups : groups.value.map((g) => g.key)),
);

const lineOf = () =>
  typeof props.line === 'function' ? props.line() : (props.line ?? defaultLine());
const active = useActiveByLine(root, { line: lineOf, initial: props.initialId });
const anchor = useScrollAnchor(root);

const dataOf = (item: StreamItem): unknown =>
  shown.value.has(item.id) ? loader.data.value.get(segmentKeyOf(item))?.[item.id] : undefined;
const stateOf = (item: StreamItem) => {
  const s = loader.state(segmentKeyOf(item));
  return s === 'ready' && dataOf(item) === undefined ? 'idle' : s;
};
const heightOf = (item: StreamItem) =>
  props.estimate ? props.estimate(item, dataOf(item)) : (item.estimate ?? 600);
const groupHeight = (items: StreamItem[]) => items.reduce((sum, it) => sum + heightOf(it), 0);
// ssr.window：掛載前展開的群組只逐項輸出 plan.ids，其餘連續項目合成估高佔位；掛載後全部逐項。
const windowed = shallowRef(Boolean(props.ssr?.window));
type GroupEntry = { kind: 'item'; item: StreamItem } | { kind: 'gap'; key: string; height: number };
const entriesOf = (list: StreamItem[]): GroupEntry[] => {
  if (!windowed.value) return list.map((item) => ({ kind: 'item', item }));
  const out: GroupEntry[] = [];
  let run: StreamItem[] = [];
  const flush = () => {
    if (run.length) out.push({ kind: 'gap', key: `gap-${run[0].id}`, height: groupHeight(run) });
    run = [];
  };
  for (const item of list) {
    if (plan.ids.has(item.id)) {
      flush();
      out.push({ kind: 'item', item });
    } else run.push(item);
  }
  flush();
  return out;
};
// 重試成功後，仍在視窗附近的項目接著換入內容
const retry = (item: StreamItem) => loader.retry(segmentKeyOf(item)).then(process);

// ---- 讀到哪一項 ----
let quiet = false;
const current = computed(() =>
  active.active.value ? (itemById.value.get(active.active.value) ?? null) : null,
);
watch(
  active.active,
  (id) => {
    emit('active', id ? (itemById.value.get(id) ?? null) : null);
    emit('update:activeId', id);
    scheduleScan();
    if (!quiet && id) scheduleUrl(id);
  },
  { flush: 'sync' },
);
watch(
  () => props.activeId,
  (id) => {
    if (id && id !== active.active.value) {
      quiet = true;
      active.set(id);
      quiet = false;
    }
  },
);

// ---- 捲動中的 scan 事件 ----
let scanFrame = 0;
let scanQueued = false;
function scheduleScan() {
  if (typeof requestAnimationFrame === 'undefined' || scanQueued) return;
  scanQueued = true;
  scanFrame = requestAnimationFrame(() => {
    scanQueued = false;
    emit('scan', { item: current.value, lineY: lineOf(), root: root.value });
  });
}

// ---- 網址回寫 ----
let urlTimer: ReturnType<typeof setTimeout> | undefined;
function urlFor(item: StreamItem): string | null {
  if (!props.syncUrl) return null;
  if (typeof props.syncUrl === 'function') return props.syncUrl(item);
  return `${location.pathname}${location.search}#${encodeURIComponent(item.id)}`;
}
function writeUrl(item: StreamItem | undefined) {
  if (!item || typeof history === 'undefined') return;
  const url = urlFor(item);
  if (!url) return;
  if (url === `${location.pathname}${location.search}${location.hash}`) return;
  history.replaceState(history.state, '', url);
}
function scheduleUrl(id: string) {
  if (!props.syncUrl) return;
  clearTimeout(urlTimer);
  urlTimer = setTimeout(() => writeUrl(itemById.value.get(id)), 200);
}

// ---- 渲染層級的推進：段到達、項目與群組接近視窗 ----
const near = new Set<string>();
const pendingIds = new Set<string>();
const pendingGroups = new Set<string>();
let scrolling = false;
let queued = false;
let chain: Promise<unknown> = Promise.resolve();

function apply(ids: Iterable<string>, groupKeys: Iterable<string>) {
  const nextShown = new Set(shown.value);
  for (const id of ids) nextShown.add(id);
  shown.value = nextShown;
  const nextOpen = new Set(open.value);
  for (const key of groupKeys) nextOpen.add(key);
  open.value = nextOpen;
}
function scheduleFlush() {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    const ids = [...pendingIds];
    const keys = [...pendingGroups];
    pendingIds.clear();
    pendingGroups.clear();
    if (!ids.length && !keys.length) return;
    chain = chain.then(() => (scrolling ? apply(ids, keys) : anchor.keep(() => apply(ids, keys))));
  });
}
function process() {
  for (const id of near) {
    const item = itemById.value.get(id);
    if (!item) continue;
    const seg = segmentKeyOf(item);
    const st = loader.state(seg);
    if (st === 'idle') loader.request(seg).then(process);
    else if (st === 'ready' && !shown.value.has(id)) pendingIds.add(id);
  }
  if (pendingIds.size) scheduleFlush();
}

let nearObs: IntersectionObserver | undefined;
let groupObs: IntersectionObserver | undefined;
const nearSeen = new Set<Element>();
const groupSeen = new Set<Element>();
function track(
  obs: IntersectionObserver | undefined,
  seen: Set<Element>,
  selector: string,
  onGone?: (el: Element) => void,
) {
  if (!obs || !root.value) return;
  const now = new Set(Array.from(root.value.querySelectorAll(selector)));
  for (const el of seen) {
    if (!now.has(el)) {
      obs.unobserve(el);
      seen.delete(el);
      onGone?.(el);
    }
  }
  for (const el of now) {
    if (!seen.has(el)) {
      obs.observe(el);
      seen.add(el);
    }
  }
}
function syncObservers() {
  track(nearObs, nearSeen, '[data-stream-item]', (el) => {
    const id = el.getAttribute('data-stream-id');
    if (id) near.delete(id);
  });
  track(groupObs, groupSeen, '[data-stream-group-placeholder]');
  active.sync();
}
onUpdated(syncObservers);

// ---- 捲到某一項 ----
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const frame = () =>
  new Promise<void>((r) =>
    typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(() => r())
      : setTimeout(r, 0),
  );
const reduceMotion = () =>
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function elementOf(id: string): HTMLElement | undefined {
  return Array.from(root.value?.querySelectorAll<HTMLElement>('[data-stream-item]') ?? []).find(
    (el) => el.getAttribute('data-stream-id') === id,
  );
}
function targetY(id: string): number | null {
  const el = elementOf(id);
  if (!el) return null;
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  return Math.max(0, el.getBoundingClientRect().top + window.scrollY - margin);
}
let scrollToken = 0;

function reveal(id: string) {
  const item = itemById.value.get(id);
  if (!item) return Promise.resolve();
  apply([id], [groupKeyById.value.get(id) ?? '']);
  return loader.request(segmentKeyOf(item));
}

async function scrollTo(id: string, opts: { instant?: boolean; focus?: boolean } = {}) {
  const item = itemById.value.get(id);
  if (!item || typeof window === 'undefined') return;
  const token = ++scrollToken;
  const cancelled = () => token !== scrollToken;
  const cancel = () => {
    scrollToken++;
  };
  window.addEventListener('wheel', cancel, { passive: true });
  window.addEventListener('touchstart', cancel, { passive: true });
  window.addEventListener('keydown', cancel);
  scrolling = true;
  quiet = true;
  active.hold(1500);
  active.set(id);
  quiet = false;
  try {
    const loading = reveal(id);
    await nextTick();
    syncObservers();
    const y0 = targetY(id);
    if (y0 != null) {
      if (opts.instant || reduceMotion()) window.scrollTo(0, y0);
      else scrollToY(y0);
    }
    const animated =
      !opts.instant && !reduceMotion() && y0 != null && Math.abs(y0 - window.scrollY) >= 4;
    await Promise.all([loading, animated ? sleep(450) : Promise.resolve()]);
    const started = Date.now();
    for (let i = 0; i < 3 && Date.now() - started < 1500; i++) {
      await nextTick();
      await frame();
      if (cancelled()) return;
      const y = targetY(id);
      if (y == null || Math.abs(y - window.scrollY) <= 2) break;
      window.scrollTo(0, y);
    }
    if (cancelled()) return;
    if (opts.focus !== false) {
      const el = elementOf(id);
      const heading = el?.querySelector<HTMLElement>('h1,h2,h3,[data-stream-heading]') ?? el;
      if (heading) {
        if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }
  } finally {
    window.removeEventListener('wheel', cancel);
    window.removeEventListener('touchstart', cancel);
    window.removeEventListener('keydown', cancel);
    scrolling = false;
    active.hold(150);
  }
}
function reload(key: string) {
  return loader.reload(key).then(process);
}

// ---- 點擊攔截：流內連結對應流內某項時就地捲動 ----
function onClick(event: MouseEvent) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  const a = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
  if (!a || !root.value?.contains(a) || a.target === '_blank' || a.hasAttribute('download')) return;
  const href = a.getAttribute('href') ?? '';
  let id: string | null = props.interceptLink?.(href) ?? null;
  const isHash = !id && href.length > 1 && href[0] === '#';
  if (isHash) {
    let raw = href.slice(1);
    try {
      raw = decodeURIComponent(raw);
    } catch {
      /* 保留原字串 */
    }
    id = props.resolveAnchor ? props.resolveAnchor(raw) : raw;
  }
  if (!id || !itemById.value.has(id)) return;
  event.preventDefault();
  const item = itemById.value.get(id);
  scrollTo(id).then(() => {
    if (props.syncUrl) writeUrl(item);
    else if (isHash) history.pushState(null, '', href);
  });
}

onMounted(async () => {
  if (windowed.value) {
    windowed.value = false;
    await nextTick();
  }
  if (typeof IntersectionObserver !== 'undefined') {
    const rootMargin = `${props.prefetch} 0px`;
    nearObs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as Element).getAttribute('data-stream-id');
          if (!id) continue;
          if (e.isIntersecting) near.add(id);
          else near.delete(id);
        }
        process();
      },
      { rootMargin, threshold: 0 },
    );
    groupObs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const key = (e.target as Element).getAttribute('data-stream-group-placeholder');
          if (e.isIntersecting && key != null) pendingGroups.add(key);
        }
        if (pendingGroups.size) scheduleFlush();
      },
      { rootMargin, threshold: 0 },
    );
    syncObservers();
  }
  window.addEventListener('scroll', scheduleScan, { passive: true });
  let start = props.initialId;
  if (!start && location.hash.length > 1) {
    let raw = location.hash.slice(1);
    try {
      raw = decodeURIComponent(raw);
    } catch {
      /* 保留原字串 */
    }
    const resolved = props.resolveAnchor ? props.resolveAnchor(raw) : raw;
    if (resolved && itemById.value.has(resolved)) start = resolved;
  }
  if (start && itemById.value.has(start)) {
    // 瀏覽器還原的捲動位置建立在估計高度上，改由這裡就位
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    const fonts = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
    if (fonts?.ready) await Promise.race([fonts.ready, sleep(1500)]);
    await scrollTo(start, { instant: true, focus: false });
  }
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', scheduleScan);
  nearObs?.disconnect();
  groupObs?.disconnect();
  clearTimeout(urlTimer);
  if (scanQueued && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(scanFrame);
  scrollToken++;
});

defineExpose({ scrollTo, reveal, reload, active: active.active });
</script>
<template>
  <div ref="root" data-reading-stream @click="onClick"
    ><slot v-if="!groups.length" name="empty" />
    <template v-for="group in groups" :key="group.key"
      ><slot
        name="group-head"
        :group="group.name"
        :count="group.items.length"
        :shown="open.has(group.key)"
        ><h2
          v-if="group.name"
          :id="`group-${group.name}`"
          data-stream-group
          class="mb-3 mt-10 scroll-mt-24 border-b border-line-soft pb-1 text-token-lg font-bold text-ink lg:scroll-mt-28"
          >{{ group.name }}</h2
        ></slot
      ><template v-if="open.has(group.key)"
        ><template v-for="entry in entriesOf(group.items)" :key="entry.kind === 'gap' ? entry.key : entry.item.id"
        ><div
          v-if="entry.kind === 'gap'"
          data-stream-gap
          aria-hidden="true"
          :style="{ height: `${entry.height}px` }"
        ></div
        ><component
          :is="itemTag"
          v-else
          v-for="item in [entry.item]"
          :key="item.id"
          v-memo="[item, dataOf(item), item.id === active.active.value, stateOf(item)]"
          :id="item.id"
          data-stream-item
          :data-stream-id="item.id"
          tabindex="-1"
          :aria-busy="dataOf(item) === undefined ? 'true' : undefined"
          :style="dataOf(item) === undefined ? { minHeight: `${heightOf(item)}px` } : undefined"
          class="scroll-mt-24 outline-none lg:scroll-mt-28"
          ><slot
            v-if="dataOf(item) !== undefined"
            name="item"
            :item="item"
            :data="dataOf(item)"
            :active="item.id === active.active.value"
            :index="indexById.get(item.id) ?? -1"
          /><slot
            v-else
            name="skeleton"
            :item="item"
            :state="stateOf(item)"
            :retry="() => retry(item)"
            ><component :is="`h${item.level ?? 2}`" class="text-token-lg font-bold text-ink"
              ><a v-if="item.href" :href="item.href" class="hover:text-accent">{{ item.label }}</a
              ><template v-else>{{ item.label }}</template></component
            ><p v-if="stateOf(item) === 'error'" class="mt-2 text-token-sm text-ink-muted"
              >載入失敗。<button type="button" class="text-accent underline" @click="retry(item)"
                >重試</button
              ></p
            ></slot
          ></component
        ></template
        ></template
      ><div
        v-else
        :data-stream-group-placeholder="group.key"
        aria-hidden="true"
        :style="{ height: `${groupHeight(group.items)}px` }"
      ></div></template
  ></div>
</template>
