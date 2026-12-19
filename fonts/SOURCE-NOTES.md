# 網頁字型的來源與權利

站主 2026-07-30 確認，本套件現有的網頁字型二進位檔都可以再散布、可以嵌在網頁上。
以下各檔取自 Canvas Lab 已入版控的字型包：

- `HuiwenMincho-core-subset.woff2` — 內文，繁體中文，預載面：拉丁、標點、全形與排名最前的 1,500 個漢字。2026-12-14 起與下列各片一同由 `scripts/build-font-slices.mjs` 從汇文母檔裁出。
- `HuiwenMincho-w01.woff2` 起 — 內文次常用漢字，依排名每片 100 字；`HuiwenMincho-c01.woff2` 起 — 其餘漢字，依碼位每片 300 字；`HuiwenMincho-sym`、`-kana`、`-latinx` — 非漢字的少用區塊。各片帶自己的 unicode-range，頁面出現該片的字才下載；所有片的聯集等於切片前的全覆蓋子集。
- `HuiwenMincho-ext-subset.woff2` — 2026-12-14 以前的其餘面，現在只當聯集檢查的對照來源，CSS 不再引用。
- `ChironSungHK-w01.woff2` 起、`ChironSungHK-c01.woff2` 起 — 繁體中文補字（依 unicode-range 補汇文畫不出的碼位）。w 系列是各站見過的 296 字，依用量每片 48 字；c 系列是其餘 16,846 碼位，依碼位每片 1,000 字。來源是 2026-12-14 以前出貨的 `ChironSungHK-fallback-subset.woff2`（仍留在 fonts/ 當來源，CSS 不再引用）。
- `HuiwenMincho-anglebrackets.woff2` — 篇名號 U+3008、U+3009 的全形版本，由 `scripts/build-angle-bracket-face.mjs` 從同一支汇文母檔產生。汇文把這兩個碼位畫成半形（advance 512，em 1024），而它自己的《》「」（）都是全形，半形的角括號排在漢字之間會貼著相鄰的筆畫。輪廓一個點都不動，改的是 advance 與位移；`validate-font-subsets.mjs` 驗 CSS 會選中的那一面 advance 等於 em。
- `ErikasFarbband-subset.woff2`、`ErikasFarbband-Bold-subset.woff2` — 拉丁點綴的整面子集（regular、bold）。2026-11-23 起為補字改作版，家族名 Erikas Farbband Phenom。2026-12-14 起兩支只當來源，CSS 引用的是從它們裁出的 `ErikasFarbband-lower／-upper／-punct／-rest.woff2`（bold 為 `ErikasFarbband-Bold-*`）：空格與小寫、大寫、數字與 ASCII 符號、其餘各一片。
- `RadioNewsman-subset.woff2` — 拉丁標題。2026-11-23 起為補字改作版，家族名 Radio Newsman Phenom。

三個拉丁面的檔名與 CSS 的 `font-family`（'Erikas Farbband'、'Radio Newsman'）未改，各站堆疊照舊；字型檔內 name 表的家族名改了。

## 子集覆蓋（2026-08-13）

Erikas 兩個字重原本帶的是 130 字的子集，照當時某一個站的文字產生。長音字母全部落在外面，
於是平文式羅馬字（`daimyō`、`taishōgun`、`bushidō`）的那個字母掉到字型堆疊的下一個面，
同一個詞裡半數是打字機體、長音那個是明體。兩個字重現在改成固定拉丁覆蓋，與內文面同一套
「子集一次、之後不因網站文字重建」的策略：收原檔落在 U+0020–024F、U+2000–206F、U+20A0–20BF
的全部碼位，共 340 個。原檔在擴充 B（U+0180–024F）只有 Ǽ ǽ Ǿ ǿ Ș ș ƒ ȷ 等 8 個，所以擴充 B
大部分不在覆蓋內；先前寫的「收到擴充 B」不確。

`scripts/validate-font-subsets.mjs` 逐個面驗「這個面自己畫得完常用拉丁字元」，畫不完就讓
套件的 validate 失敗。消費端自己的缺字檢查看不到這一類故障：它驗的是整個字型堆疊的聯集，
而缺的那個字母在內文面有字，聯集永遠通過。

來源字型 erikas-farbband.ttf 兩個字重都缺 U+0113 ē、U+014A Ŋ、U+014B ŋ 與 U+00A0；2026-11-23
起由補字版補上（見下節），覆蓋表不再留例外。

上游的姓名標示與各字型的授權摘要仍在 `LICENSES.md`。套件程式碼用 MIT，字型各自依上游條款。

## 補字改作版（2026-11-23）

來源字型 radio-newsman.ttf 只有 95 個碼位，全在 ASCII；Latin-1 補充、擴充 A、一般標點
（’ – —）都沒有，連 ASCII 的 `<`、`>`、反引號、`~` 也沒有。人文來風講者「Günter Wohlfart」的
標題用 `font-display`，ü 落到堆疊下一個面（汇文明體），詞內兩種字面。

站主 11-23 裁定以字型自己的字形組字補齊。產生腳本與參數、逐碼位組法在
`engineering/glyph-extension-20261123/`（`build_full.py`、`added-codepoints.tsv`、`index.md`）：

- Radio Newsman Phenom：補 239 個碼位，Latin-1 補充與擴充 A 全部、– — ‘ ’ ‚ “ ” „ … • ‹ ›、
  ASCII 原缺的 < > ` ~。附加符號由 period、quotesingle、hyphen、asciicircum、comma、o、s 縮放
  旋轉而成；ß ø æ œ ł ŋ ð þ 等以既有字形裁切、聯集另畫。OS/2 winAscent／winDescent 放大到涵蓋
  附加符號，hhea 與 typo 未動，標題行框不變。
- Erikas Farbband Phenom regular 與 bold：補 ē Ŋ ŋ 與 U+00A0。

標題一律以補字後的 Radio Newsman Phenom 排，`--font-display` 堆疊為 Radio Newsman 接匯文明體，
不經 Erikas；ui-vue `PageIdentity` 不再依標題字元切換字面，`displayFont.js` 已刪除。同日 df70000
的堆疊插入 Erikas 與 font-accent 切換兩處一併撤回。
`scripts/validate-font-subsets.mjs` 改為三個拉丁面一律驗 ASCII、Latin-1 補充、擴充 A 與常用標點，
以 cmap 判斷，不留例外表；`scripts/check-display-coverage.mjs` 掃人文來風建置資料裡會以
font-display 畫的文字（集名、段落標題、講者名、條目名），逐字讀標題字型的 cmap，缺字報出。

my-canvas-lab 的 `npm run fonts:rebuild` 仍從未補字的來源檔重建 Erikas，產物不可複製進本倉。

## 缺字面 HuiwenMincho-missing.woff2（2026-12-14）

《朱家驊先生年譜簡編》379 頁第 4 行、386 頁第 26 行印「韓國外交部長𣱶純」，字為 U+23C76（CJK 擴充 B，部首水加 2 畫，kKangXi 0603.100、kHanYu 31548.060；教育部《異體字字典》正字 C06064，亦收為濮 B02320 的異體 B02320-010）。匯文明朝與昭源宋體都沒有這個碼位。造字前查過 cjkvi-ids 的 ids.txt（`⿰氵卜` 僅此一字）與 Unihan（濮 U+6FEE、朴 U+6734 的 variant 欄都沒有登記它），所以用正式碼位，不走私用區。

組法：氵取匯文明朝「汁」的 0、2、3 號輪廓，卜取「朴」的 1 號輪廓並左移 80 單位，只平移不縮放，筆畫粗細與周圍的字相同。對照表 `fonts/missing-glyphs.json`，腳本與樣張在 `engineering/glyph-missing-20261214/`，檢查 `scripts/check-missing-glyphs.mjs`（資料裡的 IDS 字串、表與字型檔的對應、站內副本與 @font-face）。別的缺字照表加一列，字形取自匯文明朝的現成輪廓。本面尚未進 `src/fonts-local.css`，朱家驊站暫以站內副本供應。
