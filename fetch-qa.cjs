// 抓官方 Q&A（規則類 FAQ ＋ 各卡片頁的 Q&A），輸出 tournament-data/qa.json
// 用法：node fetch-qa.cjs [--delay=2000]
// ⚠️ 官方網站，務必低頻率：單執行緒、每次請求間隔 >= 2 秒。只讀一般公開頁面，不碰有 reCAPTCHA 的搜尋表單。
const fs = require("fs");
const path = require("path");

const BASE = "https://hololive-official-cardgame.com";
const OUT = process.env.TOURNAMENT_DIR || path.join(__dirname, "tournament-data");
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || "").split("=")[1] || d;
const DELAY = Math.max(1500, Number(arg("delay", 2000)));
const UA = "Mozilla/5.0 (compatible; holotcgtw-qa/1.0)";

const sleep = ms => new Promise(r => setTimeout(r, ms));
let requests = 0;
async function get(url) {
  for (let i = 0; i < 3; i++) {
    await sleep(DELAY);
    requests++;
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA } });
      if (r.status === 403 || r.status === 429) { console.error(`⛔ ${r.status}，停止抓取`); process.exit(1); }
      if (r.ok) return await r.text();
      console.warn(`  HTTP ${r.status} ${url}`);
    } catch (e) { console.warn(`  ${e.message} ${url}`); }
    await sleep(DELAY * (i + 2));
  }
  return null;
}

const decode = s => s.replace(/\r/g, "").replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, "")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/[ \t]+\n/g, "\n").replace(/\n{2,}/g, "\n").trim();

// 解析一段 HTML 裡的所有 Q&A：{ no, date, q, a, cards }
function parseQA(html) {
  const out = [];
  // 依 qa-List_Item 切段；每段到下一個 Item 為止，含後面的「関連カード」區塊
  for (const body of html.split('<div class="qa-List_Item">').slice(1)) {
    const relHtml = (body.match(/<div class="relation">([\s\S]*?)<\/div>/) || [])[1];
    const ttl = body.match(/qa-List_Ttl[^>]*>\s*Q(\d+)\s*[（(]([\d.]+)[）)]/);
    const q = body.match(/qa-List_Txt-Q">([\s\S]*?)<\/p>/);
    const a = body.match(/qa-List_Txt-A">([\s\S]*?)<\/p>/);
    if (!ttl || !q || !a) continue;
    const rel = relHtml ? [...relHtml.matchAll(/\[\s*([A-Za-z]+[0-9]*-\d{3})\s*：/g)].map(x => x[1]) : [];
    const text = decode(q[1]).replace(/^Q/, "").trim();
    // 關聯卡：官方「関連カード」＋內文提到的卡號
    const inText = [...text.matchAll(/\b(h[A-Za-z]+\d*-\d{3})/g)].map(x => x[1]);
    out.push({
      no: Number(ttl[1]), date: ttl[2].replace(/\./g, "-"),
      q: text, a: decode(a[1]).replace(/^A/, "").trim(),
      cards: [...new Set([...rel, ...inText])],
    });
  }
  return out;
}

// 中文翻譯（qa-zh.json，由 Claude 人工翻譯）合併進 qa.json：
// 原文指紋（去掉空白後的 sha1）不符＝官方改過原文 → 標記 zhStale，前端改顯示日文並提示「譯文待更新」
const crypto = require("crypto");
const qaHash = it => crypto.createHash("sha1").update((it.q + it.a).replace(/\s+/g, "")).digest("hex").slice(0, 10);
function mergeZh(items) {
  const f = path.join(__dirname, "qa-zh.json");
  const zh = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
  let ok = 0, stale = 0;
  for (const it of items) {
    delete it.zh; delete it.zhStale;
    const t = zh[it.no];
    if (!t) continue;
    if (t.h === qaHash(it)) { it.zh = { q: t.q, a: t.a }; ok++; } else { it.zhStale = true; stale++; }
  }
  console.log(`中文翻譯：${ok} 條、原文已變更待重翻 ${stale} 條、未翻譯 ${items.length - ok - stale} 條`);
}
function mergeZhInto(file) {
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  mergeZh(d.items);
  fs.writeFileSync(file, JSON.stringify(d));
}

if (require.main !== module) { module.exports = { parseQA, qaHash, mergeZh, mergeZhInto }; return; }

(async () => {
  const all = new Map(); // Q 編號 → 資料（同一條 Q&A 會出現在多張卡的頁面，用編號去重）
  const add = (item, cat, page) => {
    const old = all.get(item.no);
    if (old) { old.cards = [...new Set([...old.cards, ...item.cards])]; return; }
    all.set(item.no, { ...item, cat, url: page });
  };

  // 1. 規則類 FAQ（依 <h3> 分類）
  const faq = await get(`${BASE}/rules/question/faq/`);
  if (!faq) { console.error("FAQ 頁讀取失敗"); process.exit(1); }
  for (const blk of faq.split('<div class="faq-block"').slice(1)) {
    const cat = decode((blk.match(/<h3>([\s\S]*?)<\/h3>/) || [])[1] || "其他");
    const id = (blk.match(/^\s*id="([^"]+)"/) || [])[1] || "";
    for (const it of parseQA(blk)) add(it, cat, `${BASE}/rules/question/faq/#${id}`);
  }
  console.log(`規則 FAQ：${all.size} 條`);

  // 2. 各商品的「有 Q&A 的卡」清單 → 每個卡號只抓一頁
  const top = await get(`${BASE}/rules/question/`);
  const sets = [...new Set([...(top || "").matchAll(/card\?ex=([A-Za-z0-9_]+)/g)].map(m => m[1]))];
  const cardPages = new Map(); // 卡號 → id
  for (const ex of sets) {
    const html = await get(`${BASE}/rules/question/card?ex=${ex}`);
    if (!html) continue;
    for (const m of html.matchAll(/cardlist\/\?id=(\d+)&faq"><img src="[^"]*\/([A-Za-z]+\d*-\d{3})_/g)) {
      if (!cardPages.has(m[2])) cardPages.set(m[2], m[1]);
    }
    console.log(`  ${ex}：累計 ${cardPages.size} 張卡`);
  }

  let i = 0;
  for (const [num, id] of cardPages) {
    const url = `${BASE}/cardlist/?id=${id}&faq`;
    const html = await get(url);
    if (html) for (const it of parseQA(html)) add(it, "カード", url);
    if (++i % 50 === 0) console.log(`  卡片頁 ${i}/${cardPages.size}，Q&A ${all.size} 條，請求 ${requests}`);
  }

  const list = [...all.values()].sort((a, b) => b.no - a.no);
  mergeZh(list);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "qa.json"), JSON.stringify({ updated: new Date().toISOString(), items: list }));
  const cats = list.reduce((m, x) => (m[x.cat] = (m[x.cat] || 0) + 1, m), {});
  console.log(`✅ 完成：Q&A ${list.length} 條`, cats, `共 ${requests} 次請求`);
})();
