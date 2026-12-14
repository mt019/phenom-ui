# 缺字 𣱶（U+23C76）造字（2026-12-14）

| 檔案 | 內容 |
|---|---|
| `build_missing_glyphs.py` | 依 `fonts/missing-glyphs.json` 的 recipe 從匯文明朝取輪廓組字，輸出 `fonts/HuiwenMincho-missing.woff2`；`--right-dx` 供比參數。兩次重跑位元組相同 |
| `specimen-200px.png` | 汁、沐、浦、濮與新字並排，200 px |
| `right-dx-variants.png` | 卜的水平位移 -140、-80、-20、0 四種對照，選 -80 |

環境：`/opt/homebrew/opt/python@3.13/bin/python3.13`（fontTools、brotli 已裝）。匯文明朝原檔 `~/Documents/Font_Library/fonts/HuiwenMincho-Improved.ttf`，可用 `HUIWEN_TTF` 指定。檢查：`node scripts/check-missing-glyphs.mjs [--scan <路徑>...] [--site <站根>]`，測試 `tests/missing-glyphs.test.mjs`，`npm run validate` 已含。

## 查證（造字前）

| 資料 | 方法 | 結果 |
|---|---|---|
| cjkvi-ids `ids.txt`（raw.githubusercontent.com/cjkvi/cjkvi-ids/master/ids.txt，88,939 行） | grep `⿰氵卜` | 僅 U+23C76 𣱶 一列 |
| Unihan（unicode.org/Public/UCD/latest/ucd/Unihan.zip） | U+23C76 全部欄位；濮 U+6FEE、朴 U+6734 的 variant 欄 | 𣱶 有 kRSUnicode 85.2、kKangXi 0603.100、kHanYu 31548.060、kMorohashi 17097、kMojiJoho MJ039191、kMandarin bǔ；濮無任何 variant 登記，朴只有 U+6A38 |
| 教育部《異體字字典》（dict.variants.moe.edu.tw，檢索 𣱶） | 查詢結果頁 | 正文 2 筆：B02320-010（濮 B02320 的異體）與 C06064（正字），碼位皆 U+23C76 |
| 字型 cmap | fontTools 讀匯文明朝原檔、各子集與昭源宋體 | 皆無 U+23C76 |

## 範圍外的發現

以 `--scan` 掃朱家驊資料倉 `data/processed` 全部，另有 17 個擴充 B 漢字（傅斯年函電與書目資料中，如 𧂈 U+27088、𠄌 U+2010C）匯文明朝與昭源宋體畫不出，另列待處理。
