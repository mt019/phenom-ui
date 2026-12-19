// 與本站資料無關的 cue 工具：排序、錨點、時間格式、依時間找 cue。
// 輸入的形狀只有 { id, start, end }；節目、講者、段落的概念不在這個檔裡，
// 由共用 Vue 套件提供；消費站不得改成站別資料格式。

/** cue 編號的比較：點號分隔的段依序比較，數字段比數值，非數字段排在同層數字之後。
 *  1 < 2 < 2.2 < 3 < 3.outro < 4 */
export function compareCueId(a, b) {
  const pa = String(a).split('.');
  const pb = String(b).split('.');
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    if (pa[i] === undefined) return -1;
    if (pb[i] === undefined) return 1;
    const na = /^\d+$/.test(pa[i]);
    const nb = /^\d+$/.test(pb[i]);
    if (na && nb) {
      const d = Number(pa[i]) - Number(pb[i]);
      if (d) return d;
    } else if (na !== nb) {
      return na ? -1 : 1;
    } else if (pa[i] !== pb[i]) {
      return pa[i] < pb[i] ? -1 : 1;
    }
  }
  return 0;
}

/** cue 編號 → 頁內錨點 id。點號換成連字號：`2.2` → `c2-2`，`335.outro` → `c335-outro`。
 *  id 裡不留點號，CSS 選擇器與 `#` 連結都不必轉義。 */
export function cueAnchor(id) {
  return `c${String(id).replace(/\./g, '-')}`;
}

/** 網址的 hash（`#c2-2`，也接受手打的 `#c2.2`）→ 錨點 id；不是 cue 錨點時回 null。 */
export function anchorFromHash(hash) {
  let decoded;
  try {
    decoded = decodeURIComponent(hash ?? '');
  } catch {
    return null;
  }
  const m = /^#?c([0-9]+(?:[.-][0-9a-z]+)*)$/i.exec(decoded);
  return m ? `c${m[1].replace(/\./g, '-')}` : null;
}

/** `?t=` 的值 → 秒數。接受 `125`、`125.5`、`2:05`、`1:02:05`、`2m5s`。無效時回 null。 */
export function parseTimeParam(raw) {
  if (raw == null || raw === '') return null;
  const s = String(raw).trim();
  if (/^\d+(?:\.\d+)?$/.test(s)) return Number(s);
  if (/^\d+(?::\d{1,2}){1,2}(?:\.\d+)?$/.test(s)) {
    return s.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
  }
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/.exec(s);
  if (m && (m[1] || m[2] || m[3]))
    return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return null;
}

/** 秒數 → `m:ss` 或 `h:mm:ss`。 */
export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** 秒數 → ISO 8601 期間（schema.org duration 用）。 */
export function isoDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s || (!h && !m) ? `${s}S` : ''}`;
}

/** 依時間找 cue：cues 依 start 遞增。回傳 start ≤ t 的最後一個 cue 的索引；t 在第一個之前回 -1。
 *  cue 之間的空白時段仍算前一個 cue，高亮不會在換氣時閃掉。 */
export function cueIndexAt(cues, t, { respectEnd = false } = {}) {
  if (!Number.isFinite(t)) return -1;
  let lo = 0;
  let hi = cues.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= t + 1e-3) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (respectEnd && found >= 0 && Number.isFinite(cues[found].end) && t >= cues[found].end)
    return -1;
  return found;
}

// ---- 播放速度 ----
export const RATE_MIN = 0.5;
export const RATE_MAX = 3;
export const RATE_STEP = 0.05;
export const RATE_KEY_STEP = 0.25;
export const RATE_PRESETS = [0.75, 1, 1.25, 1.5, 2, 3];
export const RATE_STORAGE_KEY = 'cue-player:rate';

/** 夾在 0.5–3 並取到百分位，免得 0.05 累加出浮點誤差。非有限數回 1。 */
export function clampRate(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.round(Math.min(RATE_MAX, Math.max(RATE_MIN, n)) * 100) / 100;
}

export function stepRate(rate, delta) {
  return clampRate(clampRate(rate) + delta);
}

/** 速度的顯示字：1.5、1.25、1（不留多餘的 0）。 */
export function formatRate(rate) {
  return String(Number(clampRate(rate).toFixed(2)));
}

/** 從 storage 讀速度；讀不到、非數字、storage 丟例外都回 null，其餘夾限後回傳。 */
export function readStoredRate(storage, key = RATE_STORAGE_KEY) {
  try {
    const raw = storage?.getItem(key);
    if (typeof raw !== 'string' || raw.trim() === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) ? clampRate(n) : null;
  } catch {
    return null;
  }
}

export function writeStoredRate(storage, rate, key = RATE_STORAGE_KEY) {
  try {
    if (!storage) return false;
    storage.setItem(key, String(clampRate(rate)));
    return true;
  } catch {
    return false;
  }
}

/** 事件目標是不是輸入框（不用 instanceof，方便在 node 測試）。 */
export function isTypingTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'),
  );
}

/** `<` `>`（Shift+, Shift+.）的速度增減量；有修飾鍵或焦點在輸入框時回 0。 */
export function rateKeyDelta(event) {
  if (!event || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target))
    return 0;
  if (event.key === '<' || (event.shiftKey && event.code === 'Comma')) return -RATE_KEY_STEP;
  if (event.key === '>' || (event.shiftKey && event.code === 'Period')) return RATE_KEY_STEP;
  return 0;
}

/** Storage access itself can throw before a read/write helper receives it. */
export function browserStorage(browser) {
  try {
    return browser?.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Keep sub-second cue starts when sharing; rounding down can select the preceding cue. */
export function cueShareUrl(href, cue) {
  const url = new URL(href);
  url.search = '';
  url.searchParams.set('t', String(cue.start));
  url.hash = cue.anchor;
  return url.toString();
}

/** 跟讀模式的空白長度：該句實際播放長度（句段 stopAt−seekStart，按播放速度換算成真實時間）
 *  乘以 factor，再限制在 min 與 max 秒之間。播放器與測試都只讀這一處。 */
export const SHADOW_GAP = Object.freeze({ factor: 1.5, min: 1.5, max: 12 });
/** 跟讀模式每句播放次數的兩檔，同一顆按鈕依序循環。 */
export const SHADOW_PLAY_COUNTS = Object.freeze([1, 2]);

/** 一句的實際播放秒數（真實時間）。句段以 seekStart／stopAt 為準，沒有時退回 start／end。 */
export function cuePlaySeconds(cue, rate = 1) {
  if (!cue) return 0;
  const from = Number.isFinite(cue.seekStart) ? cue.seekStart : cue.start;
  const to = Number.isFinite(cue.stopAt) ? cue.stopAt : cue.end;
  const span = Number(to) - Number(from);
  return Number.isFinite(span) && span > 0 ? span / clampRate(rate) : 0;
}

/** 跟讀空白秒數，見 SHADOW_GAP。 */
export function shadowGapSeconds(cue, rate = 1) {
  const { factor, min, max } = SHADOW_GAP;
  return Math.min(max, Math.max(min, cuePlaySeconds(cue, rate) * factor));
}
