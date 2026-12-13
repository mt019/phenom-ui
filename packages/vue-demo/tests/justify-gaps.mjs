// 量正文左右對齊的字距：對頁面上每個 text-align: justify 的區塊逐行算
// 「對齊後的行寬 ÷ 靠左時同一行的自然行寬」。倍數 1 表示沒有撐開；中文以字為單位平均分攤，
// 倍數 1.15 約等於每字之間多出 0.15 個字寬。末行不對齊，不計。
//
// 用法（playwright 取自任一已安裝它的站，用 PLAYWRIGHT_MODULE 指定入口）：
//   PLAYWRIGHT_MODULE=/abs/path/node_modules/playwright/index.mjs \
//     node justify-gaps.mjs --url http://127.0.0.1:5191/zhujiahua/person/wang-zhaoming \
//     --viewport 1440x900 [--thresholds 1.1,1.25,1.5] [--wait 'main'] [--list 1.25]
// 輸出一行 JSON：總行數、各門檻以上的行數、最大倍數；--list 另印出超過該倍數的行（含前 24 字）。
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, all) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
    return acc;
  }, []),
);
if (!args.url) {
  console.error('需要 --url');
  process.exit(2);
}
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const [vw, vh] = String(args.viewport ?? '1440x900').split('x').map(Number);
const thresholds = String(args.thresholds ?? '1.1,1.25,1.5').split(',').map(Number);
const listAt = args.list ? Number(args.list) : null;
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: vw, height: vh } });
await page.goto(args.url, { waitUntil: 'networkidle' });
await page.waitForSelector(String(args.wait ?? 'main'), { timeout: 15000 });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(600);
const result = await page.evaluate(
  ({ thresholds, listAt }) => {
    const out = { blocks: 0, lines: 0, byThreshold: Object.fromEntries(thresholds.map((t) => [t, 0])), max: 1, worst: [], skipped: 0 };
    const isJustified = (el) => getComputedStyle(el).textAlign === 'justify';
    const blocks = [...document.querySelectorAll('body *')].filter((el) => {
      if (!isJustified(el)) return false;
      const d = getComputedStyle(el).display;
      if (d === 'inline') return false;
      return [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    });
    function textNodes(block) {
      const nodes = [];
      const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (!n.textContent.trim()) continue;
        let p = n.parentElement;
        while (p && p !== block) {
          const d = getComputedStyle(p).display;
          if (d !== 'inline' && d !== 'contents' && isJustified(p)) break;
          p = p.parentElement;
        }
        if (p === block) nodes.push(n);
      }
      return nodes;
    }
    function charRects(nodes) {
      const rects = [];
      for (const n of nodes) {
        const r = document.createRange();
        for (let i = 0; i < n.length; i++) {
          if (/\s/.test(n.data[i])) continue;
          r.setStart(n, i);
          r.setEnd(n, i + 1);
          const b = r.getClientRects()[0];
          if (b && b.width > 0) rects.push({ l: b.left, r: b.right, t: b.top, h: b.height, ch: n.data[i] });
        }
      }
      return rects;
    }
    function groupLines(rects) {
      const lines = [];
      for (const c of rects) {
        const last = lines[lines.length - 1];
        if (last && Math.abs(c.t - last.t) < c.h * 0.5 && c.l >= last.items[last.items.length - 1].l - 1) {
          last.items.push(c);
        } else lines.push({ t: c.t, items: [c] });
      }
      return lines;
    }
    for (const block of blocks) {
      const nodes = textNodes(block);
      if (!nodes.length) continue;
      const justified = groupLines(charRects(nodes));
      const prev = block.style.getPropertyValue('text-align');
      const prevPri = block.style.getPropertyPriority('text-align');
      block.style.setProperty('text-align', 'left', 'important');
      const natural = groupLines(charRects(nodes));
      if (prev) block.style.setProperty('text-align', prev, prevPri);
      else block.style.removeProperty('text-align');
      out.blocks++;
      if (justified.length !== natural.length) {
        out.skipped++;
        continue;
      }
      for (let i = 0; i < justified.length - 1; i++) {
        const j = justified[i].items,
          n = natural[i].items;
        if (j.length !== n.length || j.length < 6) continue;
        const jw = j[j.length - 1].r - j[0].l,
          nw = n[n.length - 1].r - n[0].l;
        if (nw <= 0) continue;
        const ratio = jw / nw;
        out.lines++;
        for (const t of thresholds) if (ratio >= t) out.byThreshold[t]++;
        if (ratio > out.max) out.max = ratio;
        if (listAt && ratio >= listAt) out.worst.push({ ratio: +ratio.toFixed(3), text: j.slice(0, 24).map((c) => c.ch).join('') });
      }
    }
    out.max = +out.max.toFixed(3);
    out.worst = out.worst.sort((a, b) => b.ratio - a.ratio).slice(0, 30);
    return out;
  },
  { thresholds, listAt },
);
console.log(JSON.stringify({ url: args.url, viewport: `${vw}x${vh}`, ...result }));
await browser.close();
