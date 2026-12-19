/*
 * ReadingStream 的資料處理，不依賴框架：分組、段鍵、伺服器端渲染範圍。
 */
export interface StreamItem {
  id: string;
  label: string;
  /** 相鄰同名併為一組（與 buildBookTree 同一規則） */
  group?: string;
  /** 載入單位；預設等於 group */
  segment?: string;
  /** 骨架標題內的連結（單頁網址） */
  href?: string;
  /** 標題階層，預設 2 */
  level?: number;
  /** 佔位高度（px） */
  estimate?: number;
}

export interface StreamSsrOptions {
  /** 以哪一項為中心；缺省取 initialId，再缺省取第一項 */
  around?: string | null;
  before?: number;
  after?: number;
  /** 另外要輸出完整內容的項目 */
  ids?: string[];
  /** 'around'：只展開 ids 所在群組；'all'：全部；或以群組名指定 */
  groups?: 'around' | 'all' | string[];
  /**
   * true：伺服器端與水合第一次渲染，展開的群組裡只逐項輸出 ids（前後 before／after 項與另指定者），
   * 其餘連續項目各合成一個估高佔位，掛載後才逐項展開。群組大時控制每頁 HTML 體積
   * （2026-12-15 詞條站一個字母兩百多詞，整組逐項輸出使 977 頁合計 152 MB）。預設 false。
   */
  window?: boolean;
}

export interface StreamGroup {
  /** 群組唯一鍵（同名但不相鄰的群組加序號） */
  key: string;
  name: string | null;
  items: StreamItem[];
}

export const segmentKeyOf = (item: StreamItem): string => item.segment ?? item.group ?? '';

export function buildStreamGroups(items: StreamItem[]): StreamGroup[] {
  const groups: StreamGroup[] = [];
  const seen = new Map<string, number>();
  for (const item of items) {
    const name = item.group ?? null;
    let group = groups[groups.length - 1];
    if (!group || group.name !== name) {
      const base = name ?? '';
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      group = { key: n ? `${base}#${n}` : base, name, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

/** 決定性：只取決於傳入的清單與選項，伺服器端與水合必須算出同一個結果 */
export function resolveSsr(
  items: StreamItem[],
  ssr: StreamSsrOptions | undefined,
  initialId: string | null | undefined,
): { ids: Set<string>; groups: Set<string> } {
  const opts = { before: 3, after: 3, groups: 'around' as const, ...ssr };
  const ids = new Set<string>();
  const aroundId = opts.around ?? initialId ?? items[0]?.id ?? null;
  const at = aroundId == null ? -1 : items.findIndex((it) => it.id === aroundId);
  if (at >= 0) {
    for (
      let i = Math.max(0, at - opts.before);
      i <= Math.min(items.length - 1, at + opts.after);
      i++
    )
      ids.add(items[i].id);
  }
  for (const id of opts.ids ?? []) ids.add(id);
  const groups = buildStreamGroups(items);
  const open = new Set<string>();
  if (opts.groups === 'all') for (const g of groups) open.add(g.key);
  else if (Array.isArray(opts.groups)) {
    for (const g of groups) if (g.name != null && opts.groups.includes(g.name)) open.add(g.key);
  } else {
    for (const g of groups) if (g.items.some((it) => ids.has(it.id))) open.add(g.key);
  }
  return { ids, groups: open };
}
