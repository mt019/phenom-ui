// CuePlayer 的播放模式選單是 Reka UI Select：觸發鈕 role=combobox、aria-label＝播放模式，
// 選項在 body 的浮層裡（role=option、data-value）。測試一律經由這兩支操作與讀取，不碰原生 <select>。
export const REKA_GLOBALS = ['MutationObserver', 'ResizeObserver', 'NodeFilter', 'DOMRect', 'DocumentFragment', 'HTMLInputElement', 'Text', 'CustomEvent', 'FocusEvent', 'PointerEvent'];

export function installRekaGlobals(win) {
  for (const key of REKA_GLOBALS) {
    if (win[key] !== undefined) Object.defineProperty(globalThis, key, { value: win[key], configurable: true, writable: true });
  }
}

const drain = async (settle) => { await settle(); await settle(); };

/** 打開模式選單，回傳選項的 value 清單（不選），再以 Esc 關閉。 */
export async function modeOptions(win, root, settle, { labels = false } = {}) {
  const trigger = root.querySelector('[aria-label="播放模式"]');
  if (!trigger) return null;
  trigger.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await drain(settle);
  const values = [...win.document.querySelectorAll('[role="option"][data-value]')].map((o) => (labels ? [o.getAttribute('data-value'), o.textContent.trim()] : o.getAttribute('data-value')));
  win.document.activeElement?.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await drain(settle);
  return values;
}

/** 打開模式選單並選 value；回傳播放列 data-mode。 */
export async function pickMode(win, root, value, settle) {
  const trigger = root.querySelector('[aria-label="播放模式"]');
  if (trigger.getAttribute('role') !== 'combobox') throw new Error('mode trigger is not a combobox');
  trigger.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await drain(settle);
  const item = win.document.querySelector(`[role="option"][data-value="${value}"]`);
  if (!item) throw new Error(`mode option ${value} not in menu`);
  item.dispatchEvent(new win.PointerEvent('pointerup', { bubbles: true, pointerType: 'mouse' }));
  await drain(settle);
  return modeOf(root);
}

export const modeOf = (root) => root.querySelector('.cue-player')?.getAttribute('data-mode') ?? null;
