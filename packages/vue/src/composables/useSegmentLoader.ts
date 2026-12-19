import { shallowRef, type ShallowRef } from 'vue';
/*
 * 分段載入：長流的內容按段（字母、卷）到達，這裡管「哪一段要了沒有、到了沒有、失敗了沒有」。
 * 同一段同時只發一次請求；失敗時狀態轉 error，允許 retry，不自動重發。
 * peek 供伺服器端與水合第一次渲染同步取得已預載的段，不發請求。
 */
export type SegmentState = 'idle' | 'loading' | 'ready' | 'error';

export interface SegmentLoaderOptions<T> {
  load: (key: string) => Promise<T>;
  peek?: (key: string) => T | null | undefined;
  onLoaded?: (key: string, data: T) => void;
  onError?: (key: string, error: unknown) => void;
}

export interface SegmentLoader<T> {
  data: ShallowRef<Map<string, T>>;
  state: (key: string) => SegmentState;
  /** 只讀 peek，命中就同步存入並轉 ready；不發請求。回傳是否命中 */
  hydrate: (key: string) => boolean;
  /** 請求一段。已有結果、已在途就沿用；error 狀態不自動重發（要用 retry）；失敗時 resolve，不 reject */
  request: (key: string) => Promise<void>;
  /** 僅在 error 狀態重發 */
  retry: (key: string) => Promise<void>;
  /** 丟棄該段結果並重新請求 */
  reload: (key: string) => Promise<void>;
}

export function useSegmentLoader<T = unknown>(options: SegmentLoaderOptions<T>): SegmentLoader<T> {
  const data = shallowRef(new Map<string, T>());
  const states = shallowRef(new Map<string, SegmentState>());
  const inflight = new Map<string, Promise<void>>();
  const generation = new Map<string, number>();

  const state = (key: string): SegmentState => states.value.get(key) ?? 'idle';
  function setState(key: string, next: SegmentState) {
    const copy = new Map(states.value);
    if (next === 'idle') copy.delete(key);
    else copy.set(key, next);
    states.value = copy;
  }
  function store(key: string, value: T) {
    const copy = new Map(data.value);
    copy.set(key, value);
    data.value = copy;
  }

  function hydrate(key: string): boolean {
    if (state(key) === 'ready') return true;
    const hit = options.peek?.(key);
    if (hit == null) return false;
    store(key, hit);
    setState(key, 'ready');
    return true;
  }

  function request(key: string): Promise<void> {
    if (state(key) === 'ready' || state(key) === 'error') return Promise.resolve();
    const existing = inflight.get(key);
    if (existing) return existing;
    if (hydrate(key)) {
      options.onLoaded?.(key, data.value.get(key) as T);
      return Promise.resolve();
    }
    const gen = (generation.get(key) ?? 0) + 1;
    generation.set(key, gen);
    setState(key, 'loading');
    const run = (async () => {
      try {
        const value = await options.load(key);
        if (generation.get(key) !== gen) return;
        store(key, value);
        setState(key, 'ready');
        options.onLoaded?.(key, value);
      } catch (error) {
        if (generation.get(key) !== gen) return;
        setState(key, 'error');
        options.onError?.(key, error);
      } finally {
        if (generation.get(key) === gen) inflight.delete(key);
      }
    })();
    inflight.set(key, run);
    return run;
  }

  function retry(key: string): Promise<void> {
    if (state(key) !== 'error') return inflight.get(key) ?? Promise.resolve();
    generation.set(key, (generation.get(key) ?? 0) + 1);
    setState(key, 'idle');
    return request(key);
  }

  function reload(key: string): Promise<void> {
    generation.set(key, (generation.get(key) ?? 0) + 1);
    inflight.delete(key);
    const copy = new Map(data.value);
    copy.delete(key);
    data.value = copy;
    setState(key, 'idle');
    return request(key);
  }

  return { data, state, hydrate, request, retry, reload };
}
