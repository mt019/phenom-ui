import { onBeforeUnmount, onMounted, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue';
/*
 * 讀到哪一項：以 IntersectionObserver 量視窗上緣下 line px 的一條細帶，帶子落在哪一項就是哪一項。
 * 不逐幀讀版面。細帶以像素算，視窗高度改變時要重建（rebuild）。清單內容增減時呼叫 sync，
 * 只增減被觀察的元素。hold(ms) 在程式捲動期間暫停更新，避免左欄與書眉閃動；
 * set(id) 直接指定目前項。伺服器端不建 observer。
 */
export interface ActiveByLineOptions {
  selector?: string;
  idAttr?: string;
  /** 細帶離視窗上緣的距離（px）；預設寬螢幕 120、窄螢幕 100，避開頂列 48px 與書眉 36px */
  line?: MaybeRefOrGetter<number | undefined>;
  initial?: string | null;
}

/** 細帶高度 */
const BAND = 2;

export function defaultLine(): number {
  return typeof window !== 'undefined' && window.innerWidth >= 1024 ? 120 : 100;
}

export function useActiveByLine(
  root: Ref<HTMLElement | undefined>,
  options: ActiveByLineOptions = {},
) {
  const selector = options.selector ?? '[data-stream-id]';
  const idAttr = options.idAttr ?? 'data-stream-id';
  const active = ref<string | null>(options.initial ?? null);
  const watched = new Set<Element>();
  const crossing = new Set<Element>();
  let io: IntersectionObserver | undefined;
  let held = false;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;

  const lineValue = () => Math.max(0, toValue(options.line) ?? defaultLine());
  function margin() {
    const bottom = Math.max(0, window.innerHeight - lineValue() - BAND);
    return `-${lineValue()}px 0px -${bottom}px 0px`;
  }

  function recompute() {
    if (held || crossing.size === 0) return;
    let last: Element | undefined;
    for (const el of crossing) {
      // compareDocumentPosition 的 4 表示 el 在 last 之後
      if (!last || last.compareDocumentPosition(el) & 4) last = el;
    }
    const id = last?.getAttribute(idAttr) ?? null;
    if (id !== active.value) active.value = id;
  }

  function onEntries(entries: IntersectionObserverEntry[]) {
    for (const entry of entries) {
      if (entry.isIntersecting) crossing.add(entry.target);
      else crossing.delete(entry.target);
    }
    recompute();
  }

  function sync() {
    if (!io) return;
    const now = new Set(root.value ? Array.from(root.value.querySelectorAll(selector)) : []);
    for (const el of watched) {
      if (!now.has(el)) {
        io.unobserve(el);
        watched.delete(el);
        crossing.delete(el);
      }
    }
    for (const el of now) {
      if (!watched.has(el)) {
        io.observe(el);
        watched.add(el);
      }
    }
  }

  function rebuild() {
    if (typeof IntersectionObserver === 'undefined' || typeof window === 'undefined') return;
    io?.disconnect();
    watched.clear();
    crossing.clear();
    io = new IntersectionObserver(onEntries, { rootMargin: margin(), threshold: 0 });
    sync();
  }

  function hold(ms: number) {
    held = true;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      held = false;
      recompute();
    }, ms);
  }

  function set(id: string | null) {
    active.value = id;
  }

  function onResize() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(rebuild);
  }

  onMounted(() => {
    rebuild();
    window.addEventListener('resize', onResize);
  });
  onBeforeUnmount(() => {
    window.removeEventListener('resize', onResize);
    cancelAnimationFrame(frame);
    clearTimeout(holdTimer);
    io?.disconnect();
    watched.clear();
    crossing.clear();
  });

  return { active, rebuild, sync, hold, set };
}
