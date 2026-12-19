import {
  onMounted,
  onBeforeUnmount,
  ref,
  watch,
  nextTick,
  type Ref,
  type MaybeRefOrGetter,
  toValue,
} from 'vue';
export function useHeadings(
  root: Ref<HTMLElement | undefined>,
  refreshKey?: MaybeRefOrGetter<unknown>,
  levels: MaybeRefOrGetter<number[]> = [2, 3],
  // false 時不掃正文標題、不建觀察器（連續閱讀流每載入一項就會觸發重讀，目次改由呼叫端給）
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const items = ref<any[]>([]),
    active = ref<string | null>(null);
  let mutation: MutationObserver | undefined,
    spy: IntersectionObserver | undefined,
    frame = 0;
  function read() {
    if (!toValue(enabled)) {
      items.value = [];
      spy?.disconnect();
      return;
    }
    const headings = Array.from(
      root.value?.querySelectorAll<HTMLElement>(
        toValue(levels)
          .map((l) => `h${l}[id]`)
          .join(','),
      ) ?? [],
    );
    items.value = headings.map((h) => ({
      id: h.id,
      text: h.dataset.toc || h.textContent,
      full: h.textContent,
      level: Number(h.tagName[1]),
    }));
    spy?.disconnect();
    if (typeof IntersectionObserver !== 'undefined') {
      spy = new IntersectionObserver(
        (entries) => {
          const visible = entries.filter((e) => e.isIntersecting);
          if (visible.length) active.value = visible[0].target.id;
        },
        { rootMargin: '0px 0px -66% 0px', threshold: 0 },
      );
      headings.forEach((h) => spy?.observe(h));
    }
  }
  function observe() {
    mutation?.disconnect();
    read();
    if (root.value && toValue(enabled)) {
      mutation = new MutationObserver(() => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(read);
      });
      mutation.observe(root.value, { childList: true, subtree: true });
    }
  }
  onMounted(observe);
  watch(
    () => toValue(refreshKey),
    async () => {
      await nextTick();
      observe();
    },
  );
  onBeforeUnmount(() => {
    mutation?.disconnect();
    spy?.disconnect();
    cancelAnimationFrame(frame);
  });
  return { items, active };
}
