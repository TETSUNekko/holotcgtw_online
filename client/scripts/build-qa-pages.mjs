// 產生可被搜尋引擎收錄的規則 Q&A 靜態頁（vite build 之後執行，見 package.json 的 build）
//   dist/qa/index.html          目錄
//   dist/qa/rules/index.html    一般規則（不屬於特定卡片）
//   dist/qa/<卡號>/index.html   各卡片的 Q&A
// 並把這些網址加進 dist/sitemap.xml。
// 資料來源與網站的「規則 Q&A」相同（tournament-data 分支的 qa.json）；讀不到就讓 build 失敗，避免部署後整批頁面消失。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const ORIGIN = "https://tetsunekko.github.io";
const OFFICIAL = "https://hololive-official-cardgame.com";
const CATS = [
  ["ゲームの準備", "遊戲準備"],
  ["ゲームの進行", "遊戲進行"],
  ["ゲーム用語", "遊戲用語"],
  ["大会/イベント", "大會・活動"],
];

// 卡名規則直接用前端的程式，不另外抄一份
const vite = await createServer({ root: ROOT, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
const BASE = vite.config.base;
const { TOURNAMENT_BASE, cardById, cardLabel, keyFor } = await vite.ssrLoadModule("/src/components/Tournament/tournamentData.js");
const { byKey } = await vite.ssrLoadModule("/src/utils/imageIndex.js");
await vite.close();

const res = await fetch(TOURNAMENT_BASE + "qa.json", { signal: AbortSignal.timeout(30000) });
if (!res.ok) throw new Error(`qa.json 讀取失敗：HTTP ${res.status}`);
const { items, updated } = await res.json();
if (!items?.length) throw new Error("qa.json 沒有資料");

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const short = (s, n) => { const t = s.replace(/\s+/g, " "); return t.length > n ? t.slice(0, n) + "…" : t; };
const zhQ = it => (it.zh || it).q;
const label = id => (cardById(id) ? cardLabel(id) : id);
const imageOf = id => { const rel = byKey[keyFor(id)]; return rel ? `${BASE}webpcards/${rel}` : null; };
const latest = list => list.reduce((m, it) => (it.date > m ? it.date : m), "");

// 流量統計碼沿用首頁那段
const indexHtml = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
const analytics = indexHtml.match(/<!-- Google Analytics -->[\s\S]*?<!-- End Cloudflare Web Analytics -->/)?.[0];
if (!analytics) throw new Error("dist/index.html 找不到流量統計碼區塊");

const CSS = `
*{box-sizing:border-box}
body{margin:0;background:#1a1625;color:#eee8fa;font:16px/1.75 system-ui,"Microsoft JhengHei","Noto Sans TC",sans-serif}
a{color:#c4b2ff}
header,main,footer{max-width:820px;margin:0 auto;padding:0 16px}
header{display:flex;align-items:center;gap:12px;padding-top:14px;padding-bottom:14px;flex-wrap:wrap}
header a{text-decoration:none}
header .home{font-weight:800;color:#eee8fa;margin-right:auto}
nav{font-size:14px;color:#a89bbd;margin:4px 0 12px}
h1{font-size:1.6rem;line-height:1.35;margin:0 0 6px}
h2{font-size:1.2rem;margin:32px 0 12px}
.sub{color:#b3a7c7;font-size:14px;margin:0}
.card{display:flex;gap:18px;align-items:flex-start;margin-bottom:20px}
.card img{width:130px;border-radius:8px;flex-shrink:0}
.go{display:inline-block;margin-top:12px;padding:7px 16px;border-radius:999px;background:#a78bfa;color:#1a1625;font-weight:700;text-decoration:none;font-size:14px}
article{background:#241d33;border:1px solid #3b3050;border-radius:12px;padding:14px 16px;margin:12px 0}
article h3{font-size:1rem;line-height:1.75;margin:0 0 8px;white-space:pre-line}
article p{margin:0;white-space:pre-line;color:#d9cfe8}
.meta{font-size:13px;color:#a89bbd;margin-bottom:6px}
.rel,details{font-size:14px;margin-top:10px;color:#b3a7c7}
summary{cursor:pointer}
details p{font-size:14px;margin-top:6px}
ul.list{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:4px 16px}
ul.list li{font-size:15px}
ul.list small{color:#a89bbd}
footer{color:#a89bbd;font-size:13px;padding-top:28px;padding-bottom:40px}
@media(max-width:480px){.card img{width:96px}h1{font-size:1.35rem}}`;

function page({ url, title, desc, crumbs, body }) {
  const trail = [["HoloTCG 繁中", BASE], ...crumbs];
  const ld = {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, href], i) => ({ "@type": "ListItem", position: i + 1, name, item: ORIGIN + href })),
  };
  return `<!doctype html>
<html lang="zh-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${ORIGIN}${url}">
<link rel="icon" type="image/png" href="${BASE}favicon.png">
<meta name="theme-color" content="#1a1625">
<meta property="og:type" content="article">
<meta property="og:site_name" content="HoloTCG 繁中">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${ORIGIN}${url}">
<meta property="og:image" content="${ORIGIN}${BASE}og-image.png">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<style>${CSS}</style>
${analytics}
</head>
<body>
<header><a class="home" href="${BASE}">HoloTCG 繁中</a><a href="${BASE}qa/">規則 Q&amp;A</a><a href="${BASE}">牌組建構器</a></header>
<main>
<nav>${trail.map(([n, h], i) => (i === trail.length - 1 ? esc(n) : `<a href="${h}">${esc(n)}</a>`)).join(" › ")}</nav>
${body}
</main>
<footer>中文為本站翻譯，僅供參考，所有裁定以<a href="${OFFICIAL}/rules/question/">官方網站</a>的日文原文為準。資料更新：${updated.slice(0, 10)}<br>
非官方玩家工具，禁止商業用途。卡片資料 © 2016 COVER Corp. / hololive OFFICIAL CARD GAME</footer>
</body>
</html>
`;
}

function qaHtml(it, selfId) {
  const main = it.zh || it;
  const lang = it.zh ? "" : ' lang="ja"';
  const rel = it.cards.filter(c => c !== selfId);
  return `<article id="q${it.no}">
<div class="meta">Q${it.no}・${it.date}・<a href="${esc(it.url)}" rel="noopener">官方頁面</a>${it.zh ? "" : "・尚無最新中文翻譯，顯示日文原文"}</div>
<h3${lang}>${esc(main.q)}</h3>
<p${lang}>${esc(main.a)}</p>
${rel.length ? `<div class="rel">相關卡片：${rel.map(c => `<a href="${BASE}qa/${c}/">${esc(label(c))}（${c}）</a>`).join("、")}</div>` : ""}
${it.zh ? `<details><summary>日文原文</summary><p lang="ja">Q. ${esc(it.q)}</p><p lang="ja">A. ${esc(it.a)}</p></details>` : ""}
</article>`;
}

const urls = [];
function write(rel, lastmod, opts) {
  const url = `${BASE}qa/${rel}`;
  const dir = path.join(DIST, "qa", rel);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), page({ url, ...opts }));
  urls.push([url, lastmod]);
}
fs.rmSync(path.join(DIST, "qa"), { recursive: true, force: true });
const QA_CRUMB = ["規則 Q&A", `${BASE}qa/`];

// ── 各卡片 ──
const byCard = new Map();
for (const it of items) for (const c of it.cards) byCard.set(c, [...(byCard.get(c) || []), it]);
const cardIds = [...byCard.keys()].sort();
for (const id of cardIds) {
  const list = byCard.get(id).sort((a, b) => b.no - a.no);
  const name = label(id), ja = cardById(id)?.name, img = imageOf(id);
  write(`${id}/`, latest(list), {
    title: `${name}（${id}）規則 Q&A｜HoloTCG 繁中`,
    desc: `${name} ${id} 的 ${list.length} 條官方規則 Q&A 中文翻譯。${short(zhQ(list[0]), 80)}`,
    crumbs: [QA_CRUMB, [`${name}（${id}）`, `${BASE}qa/${id}/`]],
    body: `<div class="card">${img ? `<img src="${img}" alt="${esc(`${name} ${id}`)}" width="130">` : ""}<div>
<h1>${esc(name)}（${id}）規則 Q&amp;A</h1>
<p class="sub">${ja && ja !== name ? `<span lang="ja">${esc(ja)}</span>・` : ""}共 ${list.length} 條官方 Q&amp;A，附中文翻譯與日文原文</p>
<a class="go" href="${BASE}#rules/${id}">在工具中搜尋這張卡</a></div></div>
${list.map(it => qaHtml(it, id)).join("\n")}`,
  });
}

// ── 一般規則（不屬於任何卡片分類的 Q&A，加上卡片分類中沒有關聯卡的） ──
const general = items.filter(it => it.cat !== "カード" || !it.cards.length);
const groups = [...CATS, ["カード", "卡片相關"]]
  .map(([ja, zh]) => [zh, general.filter(it => it.cat === ja)]).filter(([, l]) => l.length);
const known = groups.reduce((n, [, l]) => n + l.length, 0);
if (known !== general.length) groups.push(["其他", general.filter(it => it.cat !== "カード" && !CATS.some(([ja]) => ja === it.cat))]);
write("rules/", latest(general), {
  title: "一般規則 Q&A｜HoloTCG 繁中",
  desc: `Hololive TCG 官方規則 Q&A 中文翻譯，共 ${general.length} 條：${groups.map(([z]) => z).join("、")}。`,
  crumbs: [QA_CRUMB, ["一般規則", `${BASE}qa/rules/`]],
  body: `<h1>Hololive TCG 一般規則 Q&amp;A</h1>
<p class="sub">共 ${general.length} 條官方 Q&amp;A，附中文翻譯與日文原文</p>
${groups.map(([zh, l]) => `<h2>${zh}（${l.length}）</h2>\n${l.map(it => qaHtml(it)).join("\n")}`).join("\n")}`,
});

// ── 目錄 ──
const sets = Map.groupBy(cardIds, id => id.split("-")[0]);
write("", latest(items), {
  title: "Hololive TCG 規則 Q&A 中文翻譯｜HoloTCG 繁中",
  desc: `Hololive TCG 官方規則 Q&A 中文翻譯，共 ${items.length} 條，可依卡片查詢 ${cardIds.length} 張卡的裁定，附日文原文對照。`,
  crumbs: [QA_CRUMB],
  body: `<h1>Hololive TCG 規則 Q&amp;A 中文翻譯</h1>
<p class="sub">共 ${items.length} 條官方 Q&amp;A，涵蓋 ${cardIds.length} 張卡片</p>
<a class="go" href="${BASE}#rules">用關鍵字搜尋 Q&amp;A</a>
<h2>一般規則</h2>
<p><a href="${BASE}qa/rules/">一般規則 Q&amp;A（${general.length} 條）</a></p>
${[...sets].map(([set, ids]) => `<h2>${set}</h2>
<ul class="list">${ids.map(id => `<li><a href="${BASE}qa/${id}/">${esc(label(id))}</a> <small>${id}・${byCard.get(id).length} 條</small></li>`).join("")}</ul>`).join("\n")}`,
});

// ── sitemap ──
const smFile = path.join(DIST, "sitemap.xml");
const sm = fs.readFileSync(smFile, "utf8");
if (sm.includes(`${BASE}qa/`)) throw new Error("sitemap.xml 已經有 Q&A 網址，請先重新 vite build");
fs.writeFileSync(smFile, sm.replace("</urlset>",
  urls.map(([u, d]) => `  <url><loc>${ORIGIN}${u}</loc>${d ? `<lastmod>${d}</lastmod>` : ""}</url>\n`).join("") + "</urlset>"));

console.log(`✅ Q&A 靜態頁：${urls.length} 頁（卡片 ${cardIds.length}、一般規則 ${general.length} 條）`);
