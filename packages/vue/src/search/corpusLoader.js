/* 語料的載入：拿得到進度的 fetch。純函式，沒有 DOM，Node 的 Response 也吃。
   import() 只有完成與失敗兩個狀態，大份語料在慢的連線上畫面只有一句「載入中」；改 fetch 建置時
   已知的網址，逐塊讀 body，收到幾個位元組就報幾個。進度的分母由呼叫端給建置時量的解壓後大小：
   經 brotli 送的檔，Content-Length 是壓縮後長度，與串流交出來的位元組數對不上。
   初版寫於 phenom-zhujiahua 的 src/lib/corpusLoader.js。 */
export async function readJsonWithProgress(response, onProgress) {
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  // 沒有串流（很舊的瀏覽器）就退回一次讀完，進度不報。
  if (!response.body || typeof TextDecoder === 'undefined') return response.json();
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    if (onProgress) onProgress(received);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

/* 顯示用的百分比。載完之前封頂 99：解析 JSON 與建索引還要一點時間，100% 而畫面仍在等，
   讀者會以為卡住。分母未知（0）時回 null，呼叫端就不印數字。 */
export function percentOf(received, total) {
  if (!total) return null;
  return Math.min(99, Math.floor((received / total) * 100));
}
