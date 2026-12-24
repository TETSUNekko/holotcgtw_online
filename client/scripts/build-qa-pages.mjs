// 產生可被搜尋引擎收錄的規則 Q&A 靜態頁（vite build 之後執行，見 package.json 的 build）
//   dist/qa/index.html          目錄
//   dist/qa/rules/index.html    一般規則（不屬於特定卡片）
//   dist/qa/<卡號>/index.html   各卡片的 Q&A
// 並把這些網址加進 dist/sitemap.xml。
// 資料來源與網站的「規則 Q&A」相同（tournament-data 分支的 qa.json）；讀不到就讓 build 失敗，避免部署後整批頁面消失。
import { loadFrontend, readData, createSection, esc, OFFICIAL } from "./static-pages.mjs";

const CATS = [
  ["ゲームの準備", "遊戲準備"],
  ["ゲームの進行", "遊戲進行"],
  ["ゲーム用語", "遊戲用語"],
  ["大会/イベント", "大會・活動"],
];

const [BASE, { TOURNAMENT_BASE, cardById, cardLabel, keyFor }, { byKey }] = await loadFrontend(
  "/src/components/Tournament/tournamentData.js", "/src/utils/imageIndex.js");

const { items, updated } = await readData(TOURNAMENT_BASE, "qa.json");
if (!items?.length) throw new Error("qa.json 沒有資料");

const short = (s, n) => { const t = s.replace(/\s+/g, " "); return t.length > n ? t.slice(0, n) + "…" : t; };
const zhQ = it => (it.zh || it).q;
const label = id => (cardById(id) ? cardLabel(id) : id);
const imageOf = id => { const rel = byKey[keyFor(id)]; return rel ? `${BASE}webpcards/${rel}` : null; };
const latest = list => list.reduce((m, it) => (it.date > m ? it.date : m), "");

const { urls, write, finish } = createSection({
  base: BASE, section: "qa",
  links: [["主推環境", `${BASE}oshi/`], ["規則 Q&A", `${BASE}qa/`], ["牌組建構器", BASE]],
  footer: `中文為本站翻譯，僅供參考，所有裁定以<a href="${OFFICIAL}/rules/question/">官方網站</a>的日文原文為準。資料更新：${updated.slice(0, 10)}`,
});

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

finish();
console.log(`✅ Q&A 靜態頁：${urls.length} 頁（卡片 ${cardIds.length}、一般規則 ${general.length} 條）`);
