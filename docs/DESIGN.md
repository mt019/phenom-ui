# 色彩紀律正典（站群唯一正本）

本檔與 `src/styles/tokens.css`、`src/styles/palettes.js` 同倉同版本，是 phenomcanvas
站群色彩規則的唯一正本。各站 `docs/DESIGN.md` 的色票節一律指到這裡，不各自維護副本；
歷史上 canvas 的 `docs/DESIGN.md` 色票庫節（296–348 行）是本檔的前身，內容以本檔為準。
判定在 `scripts/lib/color-system.mjs`，站群五個倉共用一份（各倉的
`scripts/validate-color-system.mjs` 只宣告自己的路徑與參數）；帶寬與可辨門檻的數值
取自 `src/styles/oklch.js`，色票庫與色彩原理頁讀的是同一份。負向測試在
`tests/color-rules.test.mjs`，改判定就跑 `npm test`。

## 鐵律

- **色票管裝飾與框架，正文閱讀面永遠近白。** 每套色票的 `paper` 只准帶極輕微色傾向；
  有色的 `surface` 只用在邊框、側欄、卡片、badge 等鉻件。
- **顏色一律抄已審值，禁止生成。** 已審值只有三個來源：`palettes.js` 的條目（含
  `PALETTES`、`MARK_TONES`）、`tokens.css` 的 Layer-0 色調對、站內已被站主看過不反感
  的既有元件真值。用任何公式、驗證器、外部名牌色票（GitHub Primer、Notion、Radix）
  產生或搬運新 hex，2026-08-16 站主明令全局底層禁止。dataviz 類驗證器只准當事後
  檢查；其門檻與本檔帶寬衝突時，**本檔為準**。
- **新色的升格程序**：候選先進 PaletteLab（canvas `/palettelab`，資料層 `palettes.js`），
  站主點名、或同一套被兩頁以上使用，才升進 `tokens.css`。中途要給站主比選時，
  在 scratchpad 做 HTML 並排 mock 開瀏覽器看，不部署試錯。

- **頁內淡底與高亮用站識別色 rose，禁 slate、amber 與寫死色**（2026-11-17 站主「醜東西禁止再犯 全局底層」，
  起因是人文來風的編註塊、導言、條目註、搜尋命中、播放中句、回報框用了 slate 與 amber）。底為
  `--tone-rose-bg` 與 `--c-paper` 相混，色條為 `--tone-rose-tx`；分類用途（cat 分類色、分類 chip、
  狀態 chip）不在此限，登記進 phenom-ops `infra/wash-tone-allow.json` 或同行加 `wash-tone-ok: 理由`。
  閘：phenom-ops `npm run check:wash-tone`。

## 帶寬（validator 強制，飄出即 build 失敗）

- 色調對 `-tx`（文字／小 mark）：OKLCH L 0.46–0.58、C 0.045–0.13（莫蘭迪，不純不灰），
  全體明度極差 ≤ 0.10。`-bg`（淡底）：L 0.90–0.97、C ≤ 0.035。
- H 50–140（土黃到土綠）是危險帶：中等彩度就讀成土色，非有已審值不進。
- 兩支 `-tx` 的 OKLab 距離 ≥ 0.05。低於它，讀者在沒有標籤的圖上把兩類讀成同一類。
  2026-08-19 量到三組未達（玫瑰／李 0.011、紅／李 0.035、玫瑰／紅 0.043），成因是三支
  擠在 356°–5° 這一段；2026-08-20 把李移到 315°（`#8a5f9e`，klimt.pop）、紅移到 22°
  （`#a44a4a`，yanzhi.accent），八支兩兩最近 0.050（綠／茶青，本來就是這個值），
  `KNOWN_CLOSE_PAIRS` 因此清空。再有未達門檻的組合就是直接失敗；要登記一組，
  在那裡寫明理由與什麼時候拿掉。
  紅與灰的位置不動有各自的理由：紅是 `--status-danger` 的來源，往 41° 移會與 amber
  的警告義撞在一起；灰是 `--cat-8`，統計站十來張圖拿它當估計值與區間的中性墨，
  讓它退出分類會把那些圖整批染色。
- 分類槽最多八支。本站彩度帶內、門檻 0.05 下等距排列，第九支掉到 0.046，`--cat-9`
  以上一律擋。

## 面積規則（2026-07-08 立、2026-08-16 再令全局底層）

- **深墨階（`-tx`、ink 系）禁止以大色塊出現**——只准點、細線、文字、圖例籤。
- 淡底階（`-bg`）不單獨當資料 mark（太淺讀不到）。
- accent 即使彩度合格也只准小面積（細框、連結、圖例點、小鉻件）。金箔漸層限文字筆畫。
- 長條填色用實色淡彩（color-mix 22–30%）＋頂端實色小蓋、無外框；禁「淺色塊＋外圈細線」。
- 一張圖只用一個色相；一個畫面最多一處撞色（pop）。

## 分類 mark（點陣、圖表點；2026-08-16 四輪裁定）

- 分類 mark 用 `MARK_TONES` 的中明度票（L≈0.74–0.79、C≈0.06–0.10）畫點、配圖例；
  **mark 上不標字**。token 槽 `--mark-1`〜`--mark-4`，順序照資料層分類表固定指派，
  篩選不重排；超過四類先重想圖。
- 單類資料（只講密度、節奏）用單色，不用分類色。
- 被否決過、不得回頭再試的：badge 深墨值直接當點（灰暗）、框架色（accent／accent2／
  pop）當 mark、驗證器生成的鮮豔組、外部名牌色票、mark 上標單字。

## 句中元素與避頭（2026-11-23 站主「全局底層逗號標點符號禁止在開頭」）

- 嵌在句子裡的元素（註號、HoverCard 觸發字、行內徽章）不用 `inline-block`／`inline-flex`。原子行內元素前後都是
  斷行點，其後的「，」「。」會落到行首（cc 站釋字第 748 號意見書的註號即是）。上標的上移用 `relative` 加負 `top`，
  左右留白用 `mx`，兩者在一般行內元素上都生效。
- 資料裡全形標點旁的空白由資料層去掉，判準與跨倉檢查見 phenom-ops `packages/prose-rules/lib/cjk-punct.mjs`、
  `npm run check:cjk-punct`。

## 消費端紀律

- 各站一律 import 本包，禁止本地複製 `tokens.css`／`palettes.js`／validator 副本
  （phenom-iias 是正確模式）。釘版落後主版太多時升版要專案自查；歷史欠帳見
  canvas TODO 與 2026-08-16 的盤點（六站曾釘四代、三站曾有本地分叉）。

## 共用頂列（ui-vue 0.5.0 起）

- Vue 版 `SiteHeader` 桌機預設吸頂（`sticky` 預設 true，傳 false 回到跟著捲走），高度固定 `h-12`，底色為實色 `bg-paper`（不用半透明加模糊，捲動時會透出糊字），
  根節點帶 `phenom-site-header--sticky`；手機寬度維持往下捲藏、往上捲出。
- 共用 CSS 在桌機寬度、頁面有吸頂頂列時設 `--site-header-h: 3rem`。`DashboardLayout` 的分頁列
  與 `RailLayout` 的左欄與分頁用 `top-[var(--site-header-h,0px)]`，錨點以 `:where([id])` 補
  `scroll-margin-top`（各站自己的 scroll-mt 優先）。新的吸頂元素照這個變數讓位，不寫死 `top-0`。
- 左上角的返回鍵維持 0.4.4 的樣子：平時透明。不傳 `home` 的站，返回鍵旁邊不放站名或任何會顯露它的東西。
- `home: { href, label }`（ui-vue 0.6.0 起，選填）在返回鍵之後畫本站名連結，回本站首頁。站主
  2026-11-16 在人文來風集頁指出「看不到一按節目大名字回首頁的設計」：返回鍵只回 phenomcanvas.com，
  捲過 h1 後的篇名又不能點，手機收起側欄後整條頂列沒有本站首頁的入口。站名與返回鍵之間隔 `ml-3`，
  自成一項，與箭頭分開；頂列與站名都不掛 `group`，滑過站名不會讓箭頭浮出。站名用正文墨、
  display 字、`text-token-sm`，滑過加底線；`href` 為絕對網址時畫 `a`，否則交給 RouterLink（站在子路徑
  下時才會帶 base）。捲過 h1 後篇名接在站名右緣，成「站名 › 篇名」，站名照常可點，篇名仍是
  `aria-hidden` 的純文字；未傳 `home` 時篇名照舊對齊正文欄左緣。
- 傳了 `home` 時，`search` 欄改為 `min-w-fit`，欄內的東西不再縮進站名底下互相疊住，空間不夠時由站名先截斷
  （`truncate`，手機寬度上限 45%，sm 以上 16rem）。放進 `search` 欄的內容因此要在窄寬度下自己收（人文來風把
  官方連結改成 sm 以上才顯示），否則會把右側「外觀」推出畫面。
- 頁面主標題（`main h1`）捲出視窗上緣後，頂列淡入該標題的文字（可用 `currentTitle` 覆寫），
  純文字、單行截斷、`aria-hidden`；水平位置對齊正文欄左緣，執行時量 h1 的位置，resize 與路由
  切換時重算。手機寬度不顯示篇名（正文欄左緣與返回鍵重疊，篇名不得擺在返回鍵旁）。同時「外觀」按鈕淡出且
  不可點（`inert`），回到頁首再出現。頁面沒有 `h1` 時以捲動距離 160px 為界，且不顯示文字。
- 檢索欄靠右（ui-vue 0.7.1 起）：`search` 欄內的容器 `ml-auto`，檢索框貼著右側工具，與站名之間留白。
  0.7.0 以前容器靠左，傳了 `home` 的頁檢索框浮在站名右邊的中段（2026-12-07 站主看 tax 預覽：「檢索框太偏」）；
  人文來風在站內以 CSS 補過，改接 0.7.1 後可刪。
- 站名只出現一次（2026-12-07 站主看 tax 預覽：「這樣重複好醜。跨站群層級思考設計」）：傳了 `home` 的站，
  站名只在頂列。左欄頂端不再放站名，也不放「全文檢索」這類與頂列重複的入口，只放欄目自己的名稱（如「全部筆記」）
  或直接從目錄起頭；首頁 h1 就是站名時不另加同字的眉標，眉標只用在說明所在學期、課程、欄目。
- 字級控制（`FontSizeControl`）併入「外觀」選單最上方一節，`SiteHeader` 不再單獨畫它。
- React 版 `@phenomcanvas/ui` 不改；上述 CSS 只認 Vue 版輸出的 class。

## 返回鍵（v0.1.30 起）

- **熱區是箭頭本身外擴 4px**，寫在 `BackLink.jsx` 的 `ZONE`：`p-1` 撐開、`-m-1` 抵回版面、
  `w-fit` 不撐滿整行，`group` 掛在這個 wrapper 上。**三個殼那一列不得掛 `group`**，掛了就
  變成游標掃過整條抬頭列都會讓箭頭浮出來。`scripts/validate-back-link-zone.mjs` 兩條都查，
  兩個故意寫壞的案例驗過會失敗。
- 靜置 opacity 0（`.phenom-back-link--quiet`）；hover、`focus-visible` 與觸控的第一次點各自
  讓它顯形。hover 色吃 `--backlink-accent`，沒設就用全站 accent。有自己色盤的站把這一行加進
  頁面級變數表，不要傳 class 進來。
- `className` 加在箭頭上，不整份替換樣式。落點由各站顯式傳 `back`，登記在
  `phenom-ops/infra/back-link.json`。

## 頁內捲動（v0.1.54 起）

- **各站的 CSS 一律不寫 `html { scroll-behavior: smooth }`，也不掛 Tailwind 的 `scroll-smooth`。**
  原生平滑捲動大致是定速，位移越長跑越久：wealth 那篇四百行的章節，從章末目次跳回第一節
  要走好幾秒，換章時 `ScrollToTop` 的 `scrollTo(0, 0)` 也被同一條規則接管（2026-08-26 站主
  點名「兩個側邊欄的點擊滾動都太慢」）。CSS 沒有辦法替它設上限。
- 時長寫在 `src/anchorScroll.js`：夾在 180 到 420 毫秒，距離只決定落在區間內的哪個值；
  讀者滾滑鼠、觸控或按鍵就當場停手；`prefers-reduced-motion` 直接跳過動畫。落點扣掉目標
  元素自己的 `scroll-margin-top`，網址列用 `pushState` 換。
- `ArticleLayout` 與 `DashboardLayout` 呼叫 `useAnchorScroll()`，用事件代理接整份文件的
  `a[href^="#"]`，所以側欄目次、註標、回指都走同一條路，頁面與元件不必各自改連結。
  只用 `PageShell` 手刻的頁面自己呼叫那支 hook。`BackToTop` 走 `scrollToY(0)`。
- `phenom-ops` 的 `npm run check:scroll-motion` 查各站有沒有把那行 CSS 寫回來，例外登記在
  `infra/scroll-motion.json`。

## 目錄頁、檢索、手機頂列、圖例（2026-11-17 站主「全局底層迭代優化」「跨專案、共用層」）

人文來風首頁與講者網絡圖同日被退回六次，案例與截圖在 `phenom-renwen/engineering/home-redesign-20261117/`、`network-redesign-20261117/round2/`。

| 事項 | 規定 | 被退回的做法 |
|---|---|---|
| 清單列與卡片 | 不鋪底色、不加左條、不加圓角框；列與列之間用 1px hairline 或留白，層級靠字級與墨色深淺 | 每集一張淡玫瑰底卡片（「大色塊醜」） |
| 篩選 | 項目多的維度放側欄，欄首寫欄名與總數（季、講者），一項一列帶資訊（集數、起訖年月）；手機改頂列下方一列可橫滑的純文字，選中者加底線 | 一整片膠囊鈕（「看不懂一堆的意義」） |
| 手機頂列 | 只放站名與線條圖示（檢索、目錄），無底無框；次要控制（外觀、字級、外部連結）收進目錄面板；底部不放浮動工具列，目錄入口在頂列（`MobileRail` 把鈕放進 `SiteHeader` 的 `data-phenom-mobile-rail-slot`，兩顆放不下時合成一顆，頁面沒有 `SiteHeader` 時才在正文頂端放文字鈕）；上一篇／下一篇用 `ArticlePager`，兩則靠左，標籤與標題各一行，箭頭為線條圖示 | 淡底磨砂小圓角鈕（「很醜很煩、佔位子」） |
| 檢索框 | 每一頁（含首頁）都在吸頂頂列；打字時下拉分組列出名稱相符的講者、篇、條目，每組最多 5 筆，末列「在全部文稿中檢索」為 Enter 預設；Enter 由元件自行處理，輸入法選字中的 Enter（`isComposing`、keyCode 229）跳過；有送出鈕 | 首頁關掉頂列檢索框、只在頁內放一個無按鈕的框；打字時只篩題名 |
| 檢索框只出現一次（2026-12-07） | 全站檢索結果頁只用頂列那一個框作為本頁輸入，頁內不另放第二個框；篩選與模式放在頂列下方一條細列；手機在結果頁預設展開頂列框。欄目頁（如函電）的範圍檢索框與頂列框各自獨立、不同步，頁內框標明範圍（「在函電中查」） | 朱家驊研究室與人文來風的檢索頁同時有頂列框與頁內框，且兩框內容同步（「視覺上非常奇怪的冗餘」） |
| 檢索頁與欄目頁的說明文字（2026-12-07） | 首屏第一眼是檢索框或內容本身；範圍、檢索模式、未校稿提醒、資料來源這類注意事項收進檢索框或標題旁的資訊圖示（ⓘ），點開才顯示，可鍵盤操作；標題下至多一行副題 | 朱家驊研究室全文檢索頁在標題下放四段說明，首屏看不到檢索框（「廢話太多」「整個站群禁止出現」） |
| 浮層元件（ui-vue 0.5.10） | 抽屜、對話框（`MobileRail`、`PdfViewer`）、彈出面板（`AppearanceMenu`）、下拉（`Dropdown`）以 Reka UI 為底，焦點圈限、Esc、回焦、捲動鎖定不自寫；外觀仍由 tokens 與 Tailwind 類名決定。開合只動 opacity 與 transform（140 至 280ms，進場 ease-out，出場加速），用 `phenom-motion-*` 類名，`prefers-reduced-motion` 下關閉；焦點環用 `phenom-focusable`（focus-visible，`--c-accent` 2px 外框），不加陰影與光暈。新增浮層元件先用 Reka 的 Dialog、Popover、Combobox、ToggleGroup，不再手寫 keydown 與 `document.body.style.overflow`。工具列選單鈕用 `MenuButton`（Popover），互斥的分段切換用 `SegmentedControl`（ToggleGroup），下拉用 `Dropdown`；站端不自掛 document 的 pointerdown 與 keydown 判 Esc，也不手寫 `role="menu"`、`listbox`、`radiogroup`（0.5.13） | 各元件自寫焦點圈限與捲動鎖定（嵌套時還原值錯、遺漏 select 與 textarea） |
| 圖例與切換 | 每項為線樣本（該種線實際的線型與箭頭）加名稱加數字，關閉時降為 ink-faint；類別先靠線型區分，彩色只留站識別色一種 | 淡紫、淡綠底色塊加深色左條（「色票太醜」） |
| 關係圖 | 動手前先上網讀典範並留筆記；人數上百時不用力導向散點圖，依資料有無天然順序選弧線圖、鄰接矩陣、以一人為中心的同心圖 | 三版力導向（「全網學習了沒有」） |

mock 與實作都要真的捲動視窗（`window.scrollTo`）截圖，證明頂列吸頂；只截頁首的圖不算。2026-11-17 的 mock 頂列包在與它同高的容器裡，`sticky` 無處可吸，頁首截圖看不出來。

站主 12-07 定移進共用層。ui-vue 0.5.5 起：`HeaderSearch`（頂列全站檢索與下拉分組預覽，窄螢幕收成放大鏡圖示）、`SearchBox`（頁內檢索框，組字中不送、Enter 送出、送出鈕、ⓘ 說明）、`LayeredSearchResults`（分層結果），檢索邏輯在 `@phenomcanvas/ui-vue/search`。朱家驊研究室先換用；人文來風的站內版與 `SiteHeader` 手機頂列的目錄面板尚未改接，各站逐站換用。

## 外觀選單、正文對齊、右欄（ui-vue 0.7.4）

| 事項 | 規定 | 被退回的做法 |
|---|---|---|
| 紙紋 | 外觀選單不列紙紋，`body::before`、`.reading-grain::before`、`.paper-texture::before` 的全視窗 fixed 雜訊層都不畫。`TEXTURES`（空陣列）、`getSiteTextureId`（一律回 `'none'`）、`setSiteTexture`、`applySiteTexture`、`getTexture` 與類名 `reading-grain`、`paper-texture` 留作無作用的相容層，localStorage 裡舊的 `canvaslab:texture` 讀到即忽略 | 長頁捲動時整頁雜訊逐幀重繪；選單裡八款紙紋 |
| 色票 | `AppearanceMenu` 的色票用 Reka UI `RadioGroup`（方向鍵切換，`aria-checked` 由 Reka 提供）；外觀為 surface 淡底圓加 accent 小點，無外框，選取態只有 inset 細環 | 一排 `button` 加 `aria-pressed`，沒有方向鍵 |
| 正文對齊 | 左右對齊一律寫 `.phenom-justify`（`styles-base.css`），站上不准直接寫 Tailwind 的 `text-justify`。視窗寬不到 40rem、`aside` 內、`.phenom-narrow` 內靠左；`overflow-wrap: anywhere` 讓放不下的長串（典藏號、網址）在任意字元斷開。不設 `text-justify: inter-character`，它會把夾在中文裡的英文單字逐字母撐開。包裹層確定沒有 `position:fixed` 子孫、寬度也不是 shrink-to-fit 時，可加 `.phenom-justify-scope`，容器寬不到 26rem 時其內的 `.phenom-justify` 改靠左；預設不用 container query，因為 `container-type` 附帶 layout containment | 各站各寫 `text-justify`，手機一行二十字也左右對齊，字距撐開 |
| 字距量測 | `packages/vue-demo/tests/justify-gaps.mjs` 對頁面上每個 justify 區塊逐行算「對齊後行寬 ÷ 靠左時同一行行寬」，列出超過門檻（預設 1.1、1.25、1.5）的行數與最壞幾行，改前改後各跑一次比較 | 憑眼睛判斷字距 |
| 右欄 | `ArticleLayout` 與 `RailLayout` 的欄在內容高於視窗時於欄內捲動：`sticky`、`max-height`（`100vh` 扣頂列）、`overflow-y-auto`、`overscroll-contain`，底部留 `pb-10`。不用 ScrollArea：欄內沒有需要自繪的捲軸，原生捲軸可由鍵盤與輔助技術直接操作 | 內容高於視窗時底部被截、捲不到 |
| 側欄點擊捲動 | 一律走 `anchorScroll` 的 `scrollToY`、`scrollToAnchor`（0.7.4 起由主入口匯出），不呼叫 `scrollIntoView({ behavior: 'smooth' })` | 原生平滑捲動定速，長頁要好幾秒 |

## 閱讀頁與工具頁的字型（ui-vue 0.7.9）

2026-12-14 站主：「書目、檔案資料這種工具頁或許應該不用我的特色字體」。匯文明朝與 Erikas 留給閱讀頁，工具頁改用系統字。

| 頁型 | 範圍 | 字型 | 規定 |
|---|---|---|---|
| 閱讀頁 | 正文、函電、言論集 | `--font-body`（匯文明朝） | 不變 |
| 工具頁 | 書目、檔案目錄、檢索結果清單 | `--font-ui`（蘋方，Tailwind 類名 `font-ui`） | 容器設 `font-ui`；含中文的整句一律不套等寬 |
| 工具頁的編號 | 冊號、舊檔號、年份、頁碼 | `--font-ui-mono`（Tailwind 類名 `font-ui-mono`） | 只套在純數字或編號的 `span`；編號中夾中文時由蘋方接手 |

`--font-mono` 的後備字型是匯文明朝，保留給圍籬程式碼，工具頁的編號不用它。

選蘋方的實測理由有二：全形標點收得緊，書目字串不在標點處斷開；小字號淡色時筆畫比系統明體清楚。

## 引用區（ui-vue 0.7.10）

書目條目與檔案冊頁在資料之後放 `CiteBlock`：一段可選取的引註文字、一顆複製鈕、一個匯出選單。

| 項目 | 規定 |
|---|---|
| props | `formats`：`{ key, label, text }[]`，第一項預設顯示，多於一種時以 `SegmentedControl` 切換；`downloads`：`{ label, filename, mime, text }[]`，列在 `MenuButton` 的「匯出」面板，點選後以 Blob 與 `a[download]` 下載，空陣列則不畫匯出鈕；`title`：預設「引用」，傳空字串時不畫標題與上框線，供放進已有「引用」標題的折疊面板 |
| 複製 | `navigator.clipboard.writeText`；成功後按鈕字改「已複製」約 1.5 秒，失敗改「無法複製」，狀態同時寫入 `aria-live` 區 |
| 外觀 | 上框線與引文左側細線分隔，不畫整圈外框、不鋪底色；字型 `font-ui`；匯出面板項目的 hover 底用 `accent-soft` |
| 站端 | 引註文字與匯出檔由站端的框架無關模組產生，元件只負責顯示、複製與下載；站端不自刻複製鈕與下載選單 |

## 頁緣註版面（ui-vue 0.7.15–0.7.19）

`ArticleLayout` 與 `AnnotatedHtml` 同時傳 `sidenotes`：1024px 以上每條註排在正文欄右側，對齊註號所在那一行，相鄰過近者往下推；窄螢幕退回浮卡與文末註釋。

| 項目 | 規定 |
|---|---|
| 註的排法 | 註號自成一欄、續行對齊文字開頭（懸掛縮排）；超過 120 字只顯示前三行 |
| 滑過 | 頁緣那條與正文註號兩端同時標亮；長註在頁緣原位展開全文、墊紙色底；頁緣註開著時不彈浮卡 |
| 右欄切換 | 「頁緣註｜目次」用 `SegmentedControl` 的文字切換：選中 `text-ink` 加細底線、未選 `text-ink-faint`，不用膠囊框與底色（2026-12-15「醜死了這個膠囊按鈕」） |
| 吸頂位置 | 切換列緊貼網站頂列下緣（頂列 `h-12`，吸頂 `top-12`），不沿用其他欄的 `top-16`；捲過的註從切換列底線下方漸隱，不被細線切斷 |
| 不准的修法 | 吸頂位置算錯而留縫時，回頭改位置，不拿填色、遮罩去補縫（2026-12-15「為什麼是填滿鏤空而不是提上去」「工程錯誤禁止再犯」） |
| 機器檢查 | phenom-iias `npm run smoke` 第 6 項：捲到正文中段，頂列下緣到切換列底線之間取點，每點都須落在切換列上，否則失敗；負向測試把吸頂位置改回 `4rem`，回報「離頂列 15px」 |

## 外文引註的字體與防折行（ui-vue 0.7.21）

| 項目 | 規定 |
|---|---|
| 小型大寫 | 英美引註（Bluebook）的作者、書名、期刊名，資料層存真實大小寫並包 `<span class="sc">`；`.sc` 全域樣式 `font-variant-caps: small-caps` 並單獨允許合成（body 設 `font-synthesis: none`）。判準在資料層（phenom-iias-data `build-digitized.mjs`）：至少兩個三字母以上的全大寫字，兩字母縮寫與 UK FOIA 這類縮寫組合不動 |
| 斜體 | 只包外文：拉丁片語、慣以斜體的術語（詞表在資料倉 `data/materials/italic-terms.json`）、「某某 v. 某某」判決名稱；`<i>`、`<em>` 允許合成斜體。中文不用斜體 |
| 註的 HTML | 註可帶 `html`（含上述兩種標記），頁緣註與浮卡優先顯示，否則顯示 `text` |
| 整單位換行 | `.phenom-keep`：書名、日期與頁碼、作者名這類單位整段一起換行，比一行還長才在其中斷開；標題 `text-wrap: balance`，body 已有 `text-wrap: pretty`（2026-12-15「全局底層禁止醜 wrap」） |
| 頁碼標記 | 換頁細線不佔字距（`margin: 0`、`--c-line-soft`），連續頁合成「843–844」，頁緣數字靠右貼齊正文左緣、不換行；窄螢幕單獨一行的頁碼恢復行高 |
