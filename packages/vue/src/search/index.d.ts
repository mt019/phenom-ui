export type Layer = 'title' | 'parties' | 'persons' | 'body' | 'notes' | 'holding';
export const LAYERS: Layer[];
export const LAYER_LABEL: Record<Layer, string>;
export function normalize(text: unknown, variants: Record<string, string>): string;
export function splitTerms(raw: unknown): string[];

/** 語料：一筆一列，頂層 variants 與 persons（{ P 號: { name, forms } }）。 */
export interface SearchCorpus {
  variants?: Record<string, string>;
  persons?: Record<string, { name: string; forms: string[]; years?: string; wikidata?: string }>;
  records: Array<{
    id: string;
    title?: string;
    text?: string;
    notes?: string;
    holding?: string;
    parties?: string[];
    persons?: string[];
    [key: string]: unknown;
  }>;
}
export interface PreparedSource {
  id: string;
  people: Record<string, { name: string; forms: string[]; years?: string; wikidata?: string }>;
  [key: string]: unknown;
}
export function prepareSource(id: string, corpus: SearchCorpus): PreparedSource;
export interface SearchQuery {
  terms?: string[];
  exclude?: string[];
  person?: string;
  glyph?: 'loose' | 'strict';
  accept?: ((record: any) => boolean) | null;
}
export interface Hit {
  record: any;
  layer: Layer;
  field: string | null;
  marks: Array<{ at: number; length: number }>;
  count: number;
}
export function searchSource(source: PreparedSource, query?: SearchQuery): Record<Layer, Hit[]>;
export function snippetHtml(
  text: string,
  marks: Array<{ at: number; length: number }>,
  context?: number,
): { html: string; shown: number } | null;

/** 來源類型：名稱、去處、說明列、載入。 */
export interface SearchSourceSpec {
  id: string;
  label: string;
  hrefOf: (record: any) => string;
  contextOf?: (record: any) => Array<string | null | undefined>;
  bytes?: number;
}
export interface ResultRow {
  id: string;
  href: string;
  title: string;
  context: string[];
  snippetHtml: string | null;
  more: number;
}
export interface ResultGroup {
  id: string;
  label: string;
  total: number;
  layers: Array<{ layer: Layer; label: string; rows: ResultRow[] }>;
}
export function resultGroups(
  sources: SearchSourceSpec[],
  results: Record<string, Record<Layer, Hit[]>>,
): ResultGroup[];
export function createSourceCache(
  load: (id: string, onProgress?: (bytes: number) => void) => Promise<SearchCorpus>,
): {
  peek(id: string): PreparedSource | null;
  ensure(id: string, onProgress?: (bytes: number) => void): Promise<PreparedSource>;
};

export interface SuggestItem {
  label: string;
  sub?: string;
  lead?: string;
  detail?: string;
  keys: string[];
  to: any;
}
export interface SuggestGroup {
  kind: string;
  label: string;
  unit?: string;
  all?: { label: string; to: (q: string) => any };
  items: SuggestItem[];
}
export interface SuggestOption {
  kind: string;
  group: string;
  label: string;
  sub: string;
  lead: string;
  to: any;
  full?: boolean;
  more?: boolean;
  merged?: boolean;
  child?: boolean;
  key?: string;
  groupTotal?: number;
  unit?: string;
  children?: SuggestOption[];
}
export function prepareSuggest(groups: SuggestGroup[], variants?: Record<string, string>): unknown;
export function suggest(
  query: string,
  prepared: unknown,
  options?: { limit?: number; full?: { label: (q: string) => string; to: (q: string) => any } },
): SuggestOption[];

export function readJsonWithProgress(
  response: Response,
  onProgress?: (bytes: number) => void,
): Promise<any>;
export function percentOf(received: number, total: number): number | null;

export type PersonRole = 'recv' | 'send' | 'mention' | 'other';
export const PERSON_ROLES: Array<{ value: PersonRole; label: string; hint: string }>;
export function parseRoleParam(value: string | null | undefined): PersonRole[];
export function roleParam(roles: PersonRole[]): string;
export function matchesRoles(have: Iterable<PersonRole>, selected: PersonRole[]): boolean;
export function countRoles(
  items: Iterable<unknown>,
  rolesOf: (item: any) => Iterable<PersonRole>,
): Record<PersonRole, number>;

export function escapeHtml(text: unknown): string;
export function markHtml(text: unknown, terms?: string[]): string;
export function windowSnippetHtml(
  text: unknown,
  options?: {
    at?: number | null;
    length?: number;
    terms?: string[];
    width?: number;
    context?: number | null;
    ellipsis?: string;
  },
): string;
