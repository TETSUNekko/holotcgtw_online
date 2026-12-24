// 靜態頁產生器（build-qa-pages.mjs、build-oshi-pages.mjs、build-copyright-page.mjs）共用的模板與工具
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DIST = path.join(ROOT, "dist");
export const ORIGIN = "https://tetsunekko.github.io";
export const OFFICIAL = "https://hololive-official-cardgame.com";

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// 卡名、統計等規則直接用前端的程式，不另外抄一份。回傳 [BASE, ...各模組]
export async function loadFrontend(...files) {
  const vite = await createServer({ root: ROOT, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
  const mods = [];
  for (const f of files) mods.push(await vite.ssrLoadModule(f));
  await vite.close();
  return [vite.config.base, ...mods];
}

// 讀大賽與 Q&A 資料，跟網站用同一份（dist/data，由 fetch-data.mjs 準備）；讀不到就丟錯讓 build 失敗，避免部署後整批頁面消失。
// 設定 VITE_TOURNAMENT_BASE 時，網站與靜態頁都改讀那個網址
export async function readData(baseUrl, file) {
  if (!/^https?:/.test(baseUrl)) return JSON.parse(fs.readFileSync(path.join(DIST, "data", file), "utf8"));
  const res = await fetch(baseUrl + file, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${file} 讀取失敗：HTTP ${res.status}`);
  return res.json();
}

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

// 一個分區（例如 qa）的頁面：write() 寫出頁面並記下網址，finish() 把網址加進 dist/sitemap.xml
//   links：頁首右側連結 [[文字, 網址]]；footer：頁尾說明（HTML）；css：這個分區額外的樣式
export function createSection({ base: BASE, section, links, footer, css = "" }) {
  // 流量統計碼沿用首頁那段
  const indexHtml = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
  const analytics = indexHtml.match(/<!-- Google Analytics -->[\s\S]*?<!-- End Cloudflare Web Analytics -->/)?.[0];
  if (!analytics) throw new Error("dist/index.html 找不到流量統計碼區塊");

  const urls = [];
  fs.rmSync(path.join(DIST, section), { recursive: true, force: true });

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
<style>${CSS}${css}</style>
${analytics}
</head>
<body>
<header><a class="home" href="${BASE}">HoloTCG 繁中</a>${links.map(([n, h]) => `<a href="${h}">${esc(n)}</a>`).join("")}</header>
<main>
<nav>${trail.map(([n, h], i) => (i === trail.length - 1 ? esc(n) : `<a href="${h}">${esc(n)}</a>`)).join(" › ")}</nav>
${body}
</main>
<footer>${footer}<br>
非官方玩家工具，禁止商業用途。卡片資料 © 2016 COVER Corp. / hololive OFFICIAL CARD GAME</footer>
</body>
</html>
`;
  }

  return {
    urls,
    write(rel, lastmod, opts) {
      const url = `${BASE}${section}/${rel}`;
      const dir = path.join(DIST, section, rel);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "index.html"), page({ url, ...opts }));
      urls.push([url, lastmod]);
    },
    finish() {
      const smFile = path.join(DIST, "sitemap.xml");
      const sm = fs.readFileSync(smFile, "utf8");
      if (sm.includes(`${BASE}${section}/`)) throw new Error(`sitemap.xml 已經有 ${section} 網址，請先重新 vite build`);
      fs.writeFileSync(smFile, sm.replace("</urlset>",
        urls.map(([u, d]) => `  <url><loc>${ORIGIN}${u}</loc>${d ? `<lastmod>${d}</lastmod>` : ""}</url>\n`).join("") + "</urlset>"));
    },
  };
}
