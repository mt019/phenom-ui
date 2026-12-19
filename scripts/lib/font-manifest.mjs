// 依 fonts/external-manifest.json 取回字型檔並核雜湊——站群缺字檢查用。
//
// ui-vue 不帶字型檔，字型以內容定址放在 assets.phenomcanvas.com（網址內含 sha256）。消費站的
// validate-font-coverage 要拿子集檔給 fontkit 查碼位，經本函式取到本機快取目錄；每個檔
// 取回後核位元組數與 sha256，兩項與 manifest 不符就拋錯，不留下半個檔。快取目錄已有同名檔
// 且雜湊相符時不再連線。
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// 本檔在 phenom-ui 根與在套件 core/ 內的相對位置相同，fonts/ 都在 ../../fonts/。
export const DEFAULT_MANIFEST = fileURLToPath(new URL('../../fonts/external-manifest.json', import.meta.url));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/**
 * @param {object} opts
 * @param {string[]} opts.names     manifest 裡的檔名（`source` 欄），例如 HuiwenMincho-core-subset.woff2
 * @param {string} opts.cacheDir    本機快取目錄，不存在會建立
 * @param {string} [opts.manifestPath]
 * @param {typeof fetch} [opts.fetchImpl]
 * @returns {Promise<string[]>} 與 names 同序的本機路徑
 */
export async function ensureManifestFonts({ names, cacheDir, manifestPath = DEFAULT_MANIFEST, fetchImpl = fetch }) {
  if (!Array.isArray(names) || names.length === 0) {
    throw new Error('font-manifest：names 是空的，沒有字型可取，檢查沒有實際執行。');
  }
  if (!cacheDir) throw new Error('font-manifest：缺少 cacheDir');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const bySource = new Map(manifest.files.map((entry) => [entry.source, entry]));
  mkdirSync(cacheDir, { recursive: true });

  const paths = [];
  for (const name of names) {
    const entry = bySource.get(name);
    if (!entry) throw new Error(`font-manifest：manifest 沒有 ${name}`);
    // 只認 manifest 內的內容定址網址；網址裡的雜湊與 sha256 欄不一致代表 manifest 本身壞了。
    if (!entry.url.includes(`/${entry.sha256}/`)) {
      throw new Error(`font-manifest：${name} 的網址不含自己的 sha256，manifest 內容不一致`);
    }
    const target = join(cacheDir, `${entry.sha256.slice(0, 12)}-${name}`);
    if (existsSync(target) && sha256(readFileSync(target)) === entry.sha256) {
      paths.push(target);
      continue;
    }
    const response = await fetchImpl(entry.url);
    if (!response.ok) throw new Error(`font-manifest：取 ${entry.url} 回 ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length !== entry.bytes) {
      throw new Error(`font-manifest：${name} 位元組數 ${bytes.length}，manifest 記 ${entry.bytes}`);
    }
    const actual = sha256(bytes);
    if (actual !== entry.sha256) {
      throw new Error(`font-manifest：${name} 的 sha256 ${actual}，manifest 記 ${entry.sha256}`);
    }
    const temporary = `${target}.part`;
    writeFileSync(temporary, bytes);
    renameSync(temporary, target);
    paths.push(target);
  }
  return paths;
}
