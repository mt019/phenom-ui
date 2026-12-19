import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

/*
 * ui-vue 0.4 新補三件（BookTree、HoverCard、Math）的伺服器端渲染。本檔不載入 DOM：
 * 元件在 setup 或渲染時摸到 document、window，這裡就會拋錯。客戶端掛載與監聽器的
 * 清理在 vue-mount.test.mjs。
 */
await import('./helpers/vue-sfc-register.mjs');
const src = new URL('../packages/vue/src/components/reading/', import.meta.url);
const load = async (name) => (await import(new URL(name, src).href)).default;
const { createSSRApp, h } = await import('vue');
const { renderToString } = await import('vue/server-renderer');
const { createMemoryHistory, createRouter } = await import('vue-router');

const items = [
  { id: 'a1', title: '總理遺教', href: '/p/a1', group: '第一部', subgroup: '甲', lead: 3 },
  { id: 'a2', title: '教育方針', href: '/p/a2', group: '第一部', subgroup: '甲', lead: 9, badge: '全文' },
  { id: 'a3', title: '大學制度', href: '/p/a3', group: '第一部', subgroup: '乙', lead: 15, hint: '原刊 1931' },
  { id: 'b1', title: '邊疆教育', href: '/p/b1', group: '第二部', lead: 40 },
];

async function render(component, props = {}, slots) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] });
  const app = createSSRApp({ render: () => h(component, props, slots) });
  app.use(router);
  await router.push('/');
  await router.isReady();
  return renderToString(app);
}

test('BookTree 伺服器端渲染：分組、分節、頁碼、標記與目前所在的那一篇', async () => {
  const BookTree = await load('BookTree.vue');
  const html = await render(BookTree, { items, activeId: 'a2' });
  assert.match(html, /<nav aria-label="全書目次" class="mt-3">/);
  assert.equal(html.match(/<section /g).length, 2, '兩個部次');
  assert.match(html, /aria-expanded="true"/, '部次預設展開');
  assert.match(html, />第一部<\/span><span[^>]*>3<\/span>/, '部次後附篇數');
  assert.match(html, />甲<\/p>/);
  assert.match(html, />乙<\/p>/);
  assert.equal(html.match(/<a /g).length, 4, '未傳 onSelect 時每篇是連結');
  assert.match(html, /href="\/p\/a3"[^>]*title="原刊 1931"/);
  assert.match(html, /<a href="\/p\/a2" aria-current="page" data-leaf-active class="[^"]*border-accent[^"]*">/);
  assert.equal(html.match(/data-leaf-active/g).length, 1);
  // 目前頁只看呼叫端的 activeId，不看 RouterLink 的路徑比對（只差 query 的連結不得全標成目前頁）。
  assert.equal(html.match(/aria-current/g).length, 1);
  assert.match(html, />全文<\/span>/);
  assert.match(html, /placeholder="搜尋篇名…"/);
});

test('BookTree 傳 onSelect 時葉子是按鈕並帶 aria-current', async () => {
  const BookTree = await load('BookTree.vue');
  const html = await render(BookTree, { items, activeId: 'b1', onSelect: () => {}, label: '目次' }, { header: () => h('p', { class: 'hdr' }, '朱家驊言論集') });
  assert.match(html, /<p class="hdr">朱家驊言論集<\/p>/);
  assert.match(html, /aria-label="目次"/);
  assert.doesNotMatch(html, /<a /);
  assert.match(html, /<button type="button" aria-current="page" data-leaf-active/);
});

test('HoverCard 伺服器端只渲染標記，卡片不出現在 HTML 裡', async () => {
  const HoverCard = await load('HoverCard.vue');
  const html = await render(HoverCard, { label: '錢謙益', className: 'entity', card: h('b', '錢謙益') }, { default: () => '牧齋' });
  assert.match(html, /<span role="button" tabindex="0" aria-label="錢謙益" aria-expanded="false" class="entity">(<!--\[-->)?牧齋(<!--\]-->)?<\/span>/);
  assert.doesNotMatch(html, /role="tooltip"/);
  const plain = await render(HoverCard, { interactive: false, focusable: false }, { default: () => '詞' });
  assert.doesNotMatch(plain, /role="button"|tabindex/, 'interactive=false 時 pinnable 跟著是 false');
});

test('Math 行內與區塊公式', async () => {
  const MathComponent = await load('Math.vue');
  const inline = await render(MathComponent, { tex: 'x^2' });
  assert.match(inline, /^<span class=""><span class="katex">/);
  assert.match(inline, /<math/);
  const block = await render(MathComponent, { tex: '\\sum_i x_i', display: true, className: 'my-4' });
  assert.match(block, /^<div class="my-4"><span class="katex-display">/);
  const bad = await render(MathComponent, { tex: '\\frac{' });
  assert.match(bad, /katex-error|katex/, '語法錯誤不拋例外');
});

test('index.ts 匯出新補的元件', async () => {
  const index = await readFile(new URL('../packages/vue/src/index.ts', import.meta.url), 'utf8');
  for (const name of ['BookTree', 'HoverCard', 'Math', 'MathText']) {
    assert.match(index, new RegExp(`default as ${name} \\}`), name);
  }
});

// 各站多半只預先渲染不帶 query 的那條路由；SSR 若標了 aria-current，帶 query 進站時水合
// 不比對屬性，標記會留在 DOM 上（guzhun parity 每頁 1 條非刻意差異的成因）。所以 SSR 一律不標。
test('RailBrand 伺服器端渲染不帶 aria-current，掛載後才算目前頁', async () => {
  const RailBrand = (await import(new URL('../packages/vue/src/components/RailBrand.vue', import.meta.url).href)).default;
  const html = await render(RailBrand, { title: '顧準研究室', to: '/' });
  assert.match(html, /<a href="\/"/);
  assert.doesNotMatch(html, /aria-current/);
});

test('PageIdentity 眉標連結畫成 <a>，在站首頁也不帶 aria-current', async () => {
  const PageIdentity = await load('PageIdentity.vue');
  const html = await render(PageIdentity, { eyebrow: 'GU ZHUN · SELECTED WORKS', eyebrowBack: { href: '/', label: '顧準研究室' }, title: '顧準' });
  assert.match(html, /<a href="\/" aria-label="回顧準研究室"/);
  assert.doesNotMatch(html, /aria-current/);
  assert.match(html, />GU<\/span>/);
  const plain = await render(PageIdentity, { eyebrow: 'GU ZHUN', title: '顧準' });
  assert.doesNotMatch(plain, /<a /);
  assert.match(plain, /<div class="flex/);
});

const strip = (html) => html.replace(/<!--[^>]*-->/g, '');

test('Eyebrow：純文字切詞、間隔號畫成圓點；back 畫成 <a> 不帶 aria-current；含元素的 slot 原樣輸出', async () => {
  const Eyebrow = await load('Eyebrow.vue');
  const plain = strip(await render(Eyebrow, { className: 'mb-2' }, { default: () => 'Ming & Qing · Plates' }));
  assert.match(plain, /^<div class="flex [^"]*tracking-\[0\.26em\][^"]* mb-2" style="font-synthesis:none;">/);
  assert.match(plain, /<span>Ming<\/span><span>&amp;<\/span><span>Qing<\/span><span class="h-\[3px\]/);
  const linked = strip(await render(Eyebrow, { back: { href: '/', label: '圖錄' } }, { default: () => 'Catalog' }));
  assert.match(linked, /^<a href="\/" aria-label="回圖錄" class="flex /);
  assert.doesNotMatch(linked, /aria-current/);
  assert.match(linked, /<span class="underline [^"]*">Catalog<\/span>/);
  const rich = strip(await render(Eyebrow, {}, { default: () => h('em', 'x') }));
  assert.match(rich, /<div class="flex [^"]*"[^>]*><em>x<\/em><\/div>/);
});

test('HoverCard：模板寫 class 落在標記上', async () => {
  const HoverCard = await load('HoverCard.vue');
  const html = strip(await render(HoverCard, { class: 'spec-term', label: '還原燒是什麼' }, { default: () => '還原燒', card: () => '說明' }));
  assert.match(html, /<span class="spec-term" role="button" tabindex="0" aria-label="還原燒是什麼"|<span[^>]*class="spec-term"/);
  assert.match(html, />還原燒<\/span>/);
});

test('MobileRail 伺服器端不輸出畫面底部的 fixed 膠囊', async () => {
  const MobileRail = await load('MobileRail.vue');
  const html = await render(MobileRail, { panels: [{ key: 'nav', side: 'left', label: '各集', content: h('p', '目次') }, { key: 'toc', side: 'right', label: '本集小節', content: h('p', '小節') }] });
  assert.doesNotMatch(html, /fixed|bottom-|rounded-full|backdrop-blur|role="toolbar"/);
  const Article = await load('ArticleLayout.vue');
  const page = await render(Article, { title: '測試', nav: h('p', '目次'), aside: h('p', '側') });
  assert.doesNotMatch(page, /fixed bottom|rounded-full border|backdrop-blur/);
  assert.doesNotMatch(page, /pb-20/);
});

test('SiteHeader 右側有目錄鈕的 slot 與密度屬性', async () => {
  const SiteHeader = await load('SiteHeader.vue');
  const html = await render(SiteHeader, { back: { href: '/', label: '' } });
  assert.match(html, /data-phenom-mobile-rail-slot/);
  assert.match(html, /data-header-density="0"/);
});

test('ArticlePager：靠左、兩行、線條箭頭圖示，不含 ← → 與 text-right', async () => {
  const Pager = await load('ArticlePager.vue');
  const html = await render(Pager, {
    prev: { to: '/ep/1', prefix: 'EP143', title: '上一集的標題' },
    next: { to: '/ep/3', label: '下一集', prefix: 'EP145', title: '下一集的標題' },
  });
  assert.doesNotMatch(html, /[←→]|text-right|justify-between|text-center/);
  assert.match(html, /上一篇/);
  assert.match(html, /下一集/);
  assert.match(html, /EP145/);
  assert.match(html, /<svg/);
  assert.doesNotMatch(await render(Pager, {}), /<nav/);
  const Nav = await load('ArticleNav.vue');
  assert.doesNotMatch(await render(Nav, { homeHref: '/', homeLabel: '首頁' }), /[←→]|text-right/);
});

test('AppearanceMenu：窄螢幕只有線條圖示，無框無底，lg 以上才帶框與文字', async () => {
  const Menu = await load('AppearanceMenu.vue');
  const html = await render(Menu, {});
  const cls = html.match(/<button[^>]*class="([^"]*)"/)[1].split(/\s+/);
  assert.ok(!cls.includes('border') && !cls.includes('rounded-token-sm') && !cls.some((c) => /^(bg-|px-|py-)/.test(c)), cls.join(' '));
  assert.ok(cls.includes('h-11') && cls.includes('w-11') && cls.includes('lg:border'));
  assert.match(html, /aria-label="外觀"/);
  assert.match(html, /<svg/);
});

test('AppearanceMenu compact：頁首密度 ≥ 1 時觸發鈕固定 44px，選擇器與觸發鈕的 class 一致（字級放大時不隨 rem 變寬）', async () => {
  const Menu = await load('AppearanceMenu.vue');
  const html = await render(Menu, { compact: true });
  const cls = html.match(/<button[^>]*class="([^"]*)"/)[1].split(/\s+/);
  assert.ok(cls.includes('is-compact'), cls.join(' '));
  const { readFile } = await import('node:fs/promises');
  const sfc = await readFile(new URL('../packages/vue/src/components/reading/AppearanceMenu.vue', import.meta.url), 'utf8');
  const rule = sfc.match(/\.([\w-]+)\.is-compact\s*\{([^}]*)\}/);
  assert.ok(rule, 'compact 規則存在');
  assert.ok(cls.includes(rule[1]), `compact 規則的 .${rule[1]} 要在觸發鈕上`);
  assert.match(rule[2], /width:\s*44px/);
});

test('改以 Reka UI 為底的五個互動元件：伺服器端渲染不報錯、不碰 window、不輸出浮層節點', async () => {
  assert.equal(typeof window, 'undefined', '本檔不載入 DOM');
  const [MobileRail, PdfViewer, AppearanceMenu, Dropdown, Tabs] = await Promise.all(
    ['MobileRail.vue', 'PdfViewer.vue', 'AppearanceMenu.vue', 'Dropdown.vue', 'Tabs.vue'].map(load),
  );
  const rail = await render(MobileRail, { panels: [{ key: 'toc', label: '目次', side: 'left', content: h('p', '目次內容') }] });
  assert.equal(rail.includes('目次內容'), false, '抽屜沒開，不輸出內容');
  assert.doesNotMatch(rail, /role="dialog"/);
  const pdf = await render(PdfViewer, { src: '/a.pdf', title: '函電', onClose() {} });
  assert.doesNotMatch(pdf, /<iframe/, 'Dialog 內容經 Teleport，伺服器端不輸出');
  const menu = await render(AppearanceMenu, { lang: 'zh' });
  assert.match(menu, /aria-label="外觀"/);
  assert.match(menu, /aria-haspopup="dialog"/, 'Popover 觸發鈕標 dialog，不是 menu');
  assert.doesNotMatch(menu, /role="menu"/);
  assert.doesNotMatch(menu, /外觀選單內容|色票/, '面板沒開，不輸出內容');
  const options = [{ value: 'a', label: '甲' }, { value: 'b', label: '乙' }];
  const dd = await render(Dropdown, { options, value: 'b' });
  assert.match(dd, /乙/);
  assert.doesNotMatch(dd, /role="listbox"/, '面板沒開，不輸出清單');
  const tabs = await render(Tabs, { items: [{ id: 'x', label: '甲' }, { id: 'y', label: '乙' }], value: 'y', onChange() {}, panelId: 'p' });
  assert.equal([...tabs.matchAll(/tabindex="(-?\d)"/g)].map((m) => m[1]).join(), '-1,0', 'roving tabindex：只有選中的分頁在 Tab 序列內');
  assert.equal(tabs.match(/aria-controls="p"/g).length, 2);
});

test('ArticleLayout：傳 tocItems 時目次在伺服器端就輸出，未傳時掛載前沒有目次', async () => {
  const Article = await load('ArticleLayout.vue');
  const tocItems = [{ id: 'a', text: '第一節', level: 2 }, { id: 'b', text: '第二節', level: 3 }];
  const withToc = await render(Article, { title: '測試', tocItems }, { default: () => h('p', '正文') });
  assert.match(withToc, /href="#a"[^>]*>[^<]*第一節/);
  assert.match(withToc, /href="#b"[^>]*>[^<]*第二節/);
  const without = await render(Article, { title: '測試' }, { default: () => h('h2', { id: 'a' }, '第一節') });
  assert.doesNotMatch(without, /href="#a"/);
});

test('MenuButton 與 SegmentedControl：伺服器端渲染不碰 window，面板沒開不輸出內容，單選分段帶 aria', async () => {
  assert.equal(typeof window, 'undefined', '本檔不載入 DOM');
  const [MenuButton, SegmentedControl] = await Promise.all(['MenuButton.vue', 'SegmentedControl.vue'].map(load));
  const menu = await render(MenuButton, { label: '檢視' }, { default: () => h('p', '面板內容') });
  assert.match(menu, />檢視</);
  assert.match(menu, /aria-haspopup="dialog"/);
  assert.match(menu, /aria-expanded="false"/);
  assert.doesNotMatch(menu, /role="menu"/);
  assert.equal(menu.includes('面板內容'), false, '面板沒開，不輸出內容');
  const options = [
    { value: 'a', label: '行憲後', detail: '釋字', count: 5 },
    { value: 'b', label: '行憲前' },
  ];
  const seg = await render(SegmentedControl, { modelValue: 'a', options, ariaLabel: '範圍' });
  assert.match(seg, /aria-label="範圍"/);
  assert.match(seg, /行憲後/);
  assert.match(seg, /hidden[^"]*sm:inline[^"]*">釋字/, 'detail 在 sm 以下隱藏');
  assert.equal(seg.match(/data-state="on"/g)?.length, 1, '單選：只有一項為 on');
  assert.match([...seg.matchAll(/tabindex="(-?\d)"/g)].map((m) => m[1]).join(), /0,-1$/, 'roving tabindex：只有選中的項在 Tab 序列內');
});

test('CiteBlock：伺服器端渲染輸出第一種格式的文字與複製鈕，匯出面板不輸出', async () => {
  assert.equal(typeof window, 'undefined', '本檔不載入 DOM');
  const Cite = await load('CiteBlock.vue');
  const html = await render(Cite, {
    formats: [{ key: 'zh', label: '中文', text: '〈某冊〉，《某檔案》。' }, { key: 'en', label: 'Chicago', text: 'Other' }],
    downloads: [{ label: 'RIS', filename: 'x.ris', mime: 'text/plain', text: 'TY  - GEN' }],
  });
  assert.match(html, /〈某冊〉，《某檔案》。/);
  assert.match(html, /複製/);
  assert.match(html, />匯出</);
  assert.equal(html.includes('TY  - GEN'), false);
  assert.equal(html.includes('Other'), false, '只輸出所選格式');
  const bare = await render(Cite, { formats: [{ key: 'zh', label: '中文', text: 'x' }], title: '' });
  assert.doesNotMatch(bare, /<h2/, '空標題不畫 h2');
});

test('RangeSlider：伺服器端渲染不碰 window，用 Reka Slider、帶 aria，不輸出原生 range', async () => {
  assert.equal(typeof window, 'undefined', '本檔不載入 DOM');
  const RangeSlider = await load('RangeSlider.vue');
  const html = await render(RangeSlider, { modelValue: 1990, min: 1948, max: 2026, ariaLabel: '選年份' });
  assert.doesNotMatch(html, /type="range"/, '不得是原生 range');
  assert.match(html, /role="slider"/);
  assert.match(html, /aria-label="選年份"/);
  assert.match(html, /aria-valuemin="1948"/);
  assert.match(html, /aria-valuemax="2026"/);
  // aria-valuenow 由瀏覽器端補上；伺服器端以已選範圍的比例核對值：(2026-1990)/(2026-1948) = 46.15%。
  assert.match(html, /right:46\.15/);
  const empty = await render(RangeSlider, { modelValue: null, min: 1948, max: 2026, ariaLabel: '選年份' });
  assert.match(empty, /right:0%/, '未選時停在 max');
});
