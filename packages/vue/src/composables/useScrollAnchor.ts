import { nextTick, type Ref } from 'vue';
/*
 * 內容換入時保持視窗頂端那一項不動。長流的項目先以估高佔位，換成實際內容後高度改變；
 * 換入處在視窗上方時，畫面會被推走。keep 先記下視窗頂端第一個項目的位置，執行 fn
 * （改狀態），等 DOM 更新與一個影格，再以事後量到的位移補差。補差以實量為準，所以瀏覽器
 * 若已自行做捲動錨定，位移為零，不會重複補。
 */
export interface ScrollAnchorOptions {
  selector?: string;
  idAttr?: string;
}

const frame = () =>
  new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 0);
  });

export function useScrollAnchor(
  root: Ref<HTMLElement | undefined>,
  options: ScrollAnchorOptions = {},
) {
  const selector = options.selector ?? '[data-stream-item]';
  const idAttr = options.idAttr ?? 'data-stream-id';

  function measure(): { id: string; top: number } | null {
    if (typeof window === 'undefined' || !root.value) return null;
    for (const el of Array.from(root.value.querySelectorAll<HTMLElement>(selector))) {
      const rect = el.getBoundingClientRect();
      const id = el.getAttribute(idAttr);
      if (id != null && rect.bottom > 0) return { id, top: rect.top };
    }
    return null;
  }

  function find(id: string): HTMLElement | undefined {
    return Array.from(root.value?.querySelectorAll<HTMLElement>(selector) ?? []).find(
      (el) => el.getAttribute(idAttr) === id,
    );
  }

  async function keep<T>(fn: () => T | Promise<T>): Promise<T> {
    const before = measure();
    const result = await fn();
    if (!before) return result;
    await nextTick();
    await frame();
    const el = find(before.id);
    if (el) {
      const delta = el.getBoundingClientRect().top - before.top;
      if (Math.abs(delta) >= 1) window.scrollBy(0, delta);
    }
    return result;
  }

  return { keep };
}
