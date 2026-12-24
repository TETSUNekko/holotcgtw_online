// 產生可被搜尋引擎收錄的主推環境靜態頁（vite build 與 build-qa-pages.mjs 之後執行，見 package.json 的 build）
//   dist/oshi/index.html          目錄，依使用率排序
//   dist/oshi/<卡號>/index.html   各主推的使用率、核心卡、近期入賞牌組
// 並把這些網址加進 dist/sitemap.xml。
// 數字與網站「環境分析」的「一般環境」預設條件相同（直接呼叫 metaStats.js）；讀不到資料就讓 build 失敗。
// 頁面不顯示玩家姓名，避免把個人名字送進搜尋引擎。
import fs from "node:fs";
import path from "node:path";
import { loadFrontend, readData, createSection, esc, DIST } from "./static-pages.mjs";

// 期間內入賞達到這個次數才產頁。調高會讓已收錄的網址變成 404，不要調高。
const PAGE_MIN = 10;
const RECENT_MAX = 20;

const [BASE, T, { byKey }, M, { rankLabel }] = await loadFrontend(
  "/src/components/Tournament/tournamentData.js", "/src/utils/imageIndex.js",
  "/src/components/Tournament/metaStats.js", "/src/components/Tournament/tourUi.jsx");
const { days, minPlayers, minSample } = M.META_DEFAULTS;

const index = await readData(T.TOURNAMENT_BASE, "index.json");
if (!index.events?.length) throw new Error("index.json 沒有賽事資料");
const now = M.metaNow(index.events);
const since = now - days * 86400000;
const months = M.monthsBetween(since, now).filter(m => index.months.includes(m));
const decks = Object.assign({}, ...await Promise.all(months.map(m => readData(T.TOURNAMENT_BASE, `decks-${m}.json`))));

const entries = M.toEntries(index.events.filter(ev => !M.isLimited(ev)));
const meta = M.buildMeta({ entries, decks, now });
if (!meta.archetypes.some(a => a.n >= PAGE_MIN)) throw new Error(`最近 ${days} 天沒有主推達到產頁門檻，賽事資料可能不完整`);
// 有主推卡號（m.o）的牌組一定在 decks 檔裡；對不上表示兩個檔案的版本不一致
const lost = meta.archetypes.flatMap(a => a.entries).filter(e => !decks[e.m.d]).length;
if (lost) throw new Error(`有 ${lost} 筆入賞找不到牌組內容，請重新建置；還是不行就檢查 tournament-data 分支`);

// 已經有過頁面的主推要一直保留，否則掉出門檻時被收錄的網址會變 404。
// 賽事資料只增不減，所以不用另外存名單：回頭看「以每個比賽時間為結尾的同長度期間」，任何一段達標過就產頁。
const keep = new Set();
for (const date of new Set(entries.map(e => e.ev.date))) {
  const end = new Date(date).getTime();
  const past = entries.filter(e => new Date(e.ev.date).getTime() <= end);
  for (const a of M.buildMeta({ entries: past, decks: {}, now: end }).archetypes) if (a.n >= PAGE_MIN) keep.add(a.oshi);
}

const all = M.buildMeta({ entries, decks: {}, now, days: 36500 }); // 全部期間，只給掉出門檻的主推列牌組
const list = [...keep].map(id => {
  const i = meta.archetypes.findIndex(a => a.oshi === id);
  const a = meta.archetypes[i] || { oshi: id, n: 0, wins: 0, share: 0, uniqueDecks: 0, enough: false, title: M.titleStats(0, 0) };
  const active = a.n >= PAGE_MIN;
  const source = active ? a.entries : all.archetypes.find(x => x.oshi === id).entries;
  const recent = source.filter(e => e.m.d)
    .sort((x, y) => y.ev.date.localeCompare(x.ev.date) || x.rank - y.rank).slice(0, RECENT_MAX);
  return { ...a, rank: i + 1, active, recent };
}).sort((x, y) => (x.rank || Infinity) - (y.rank || Infinity) || x.oshi.localeCompare(y.oshi));

const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const day = t => new Date(new Date(t).getTime() + 8 * 3600000).toISOString().slice(0, 10); // 台灣日期，不受執行環境時區影響
const colorOf = id => T.cardById(id)?.color?.[0] || null;
const hasQa = id => fs.existsSync(path.join(DIST, "qa", id, "index.html"));
const nameOf = id => (T.cardById(id) ? T.cardLabel(id) : id);
function img(id, width, file, lazy = true) {
  const rel = byKey[T.keyFor(id, file)];
  return rel ? `<img src="${BASE}webpcards/${rel}" alt="${esc(`${nameOf(id)} ${id}`)}" width="${width}" height="${Math.round(width * 1.4)}"${lazy ? ' loading="lazy"' : ""}>` : "";
}

const updated = day(index.updated);
const period = `${day(since)}～${day(now)}（最近 ${days} 天）`;
const CSS = `
.card img{height:auto}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0;padding:0}
.stats div{background:#241d33;border:1px solid #3b3050;border-radius:12px;padding:10px 14px}
.stats dt{font-size:13px;color:#b3a7c7}
.stats dd{margin:0;font-size:1.4rem;font-weight:800;line-height:1.4}
.stats dd small{display:block;font-size:12px;font-weight:400;color:#a89bbd;line-height:1.5}
.note summary{cursor:pointer}
.note{border:1px solid #a8862a66;background:#2e261433;border-radius:10px;padding:10px 14px;font-size:14px;color:#e8d9a8;margin:16px 0}
.cards{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:16px 12px}
.cards li{font-size:13px;line-height:1.5}
.cards img{display:block;width:100%;height:auto;border-radius:6px;margin-bottom:6px}
.cards small{display:block;color:#b3a7c7;font-size:12px}
.rows{list-style:none;margin:0;padding:0}
.rows li{border-bottom:1px solid #3b3050}
.rows a{display:flex;gap:14px;align-items:center;padding:10px 4px;text-decoration:none;color:#eee8fa}
.rows a:hover{background:#241d33}
.rows b{min-width:3.6em;flex-shrink:0}
.rows .win{color:#f4c842}
.rows img{width:56px;height:auto;border-radius:4px;flex-shrink:0}
.rows span{min-width:0;overflow-wrap:anywhere}
.rows small{display:block;color:#b3a7c7;font-size:13px}
.links a{display:inline-block;margin-right:16px}
h2+.sub{margin:-6px 0 12px}
.cards+.sub{margin-top:16px}
@media(max-width:480px){header{gap:10px}header a{font-size:14px}}`;

const { urls, write, finish } = createSection({
  base: BASE, section: "oshi", css: CSS,
  links: [["主推環境", `${BASE}oshi/`], ["規則 Q&A", `${BASE}qa/`], ["牌組建構器", BASE]],
  footer: `資料來源：ブシナビ／Deck Log 公開的日本官方賽事入賞牌組。只反映日本環境，僅供參考，不代表台灣環境或最強構築。統計期間：${period}，資料更新：${updated}`,
});
const CRUMB = ["主推環境", `${BASE}oshi/`];
const NOTE = `<details class="note"><summary>統計期間 ${period}（日本賽事）</summary>資料更新 ${updated}。只計入日本 ${minPlayers} 人以上的官方賽事，不含卡墊賽等限定構築賽。只反映日本環境，僅供參考。</details>`;

const stat = (label, value, note) => `<div><dt>${label}</dt><dd>${value}<small>${note}</small></dd></div>`;
const titleRate = t => (t.enough
  ? stat("奪冠率", pct(t.rate), `進前 8 名 ${t.n} 次中奪冠 ${t.wins} 次，平均為 ${pct(M.TITLE_AVG)}`)
  : stat("奪冠率", "樣本不足", `進前 8 名只有 ${t.n} 次，至少要 ${M.TITLE_MIN} 次`));

function cardGroup(title, desc, cards) {
  if (!cards.length) return "";
  return `<h2>${title}</h2>
<p class="sub">${desc}，共 ${cards.length} 種</p>
<ul class="cards">${cards.map(c => `<li>${img(c.num, 110, c.img)}${hasQa(c.num) ? `<a href="${BASE}qa/${c.num}/">${esc(nameOf(c.num))}</a>` : esc(nameOf(c.num))}<small>${c.num}</small><small>採用率 ${pct(c.rate, 0)}</small><small>平均 ${c.avg.toFixed(1)} 張</small></li>`).join("")}</ul>`;
}

// ── 各主推 ──
for (const a of list) {
  const id = a.oshi, name = nameOf(id), ja = T.cardById(id)?.name;
  const s = a.enough ? M.cardStats(a, decks, colorOf) : null;
  write(`${id}/`, a.active ? updated : day(a.recent[0].ev.date), {
    title: `${name}牌組（${id}）環境使用率與${s ? "核心卡" : "入賞牌組"}｜HoloTCG 繁中`,
    desc: `${name}${ja && ja !== name ? `（${ja}）` : ""} ${id} 牌組在日本大賽環境的數據：最近 ${days} 天使用率 ${pct(a.share)}${a.rank ? `（第 ${a.rank} 名）` : ""}、入賞 ${a.n} 次、冠軍 ${a.wins} 次，附${s ? "核心卡採用率與" : ""}近期入賞牌組。`,
    crumbs: [CRUMB, [`${name}（${id}）`, `${BASE}oshi/${id}/`]],
    body: `<div class="card">${img(id, 130, "", false)}<div>
<h1>${esc(name)}（${id}）牌組與環境數據</h1>
<p class="sub">${ja && ja !== name ? `<span lang="ja">${esc(ja)}</span>・` : ""}日本官方賽事入賞牌組統計</p>
<a class="go" href="${BASE}#meta/${id}">在環境分析中查看</a></div></div>
<dl class="stats">
${stat("使用率", pct(a.share), a.rank ? `第 ${a.rank} 名` : "這段期間沒有入賞")}
${stat("入賞次數", a.n, `全部共 ${meta.total} 次`)}
${stat("冠軍次數", a.wins, "包含分組賽")}
${titleRate(a.title)}
</dl>
${NOTE}
${s ? cardGroup("核心卡", `${pct(M.TIER_CORE, 0)} 以上的牌組都有放`, s.core) + "\n" + cardGroup("常用卡", `${pct(M.TIER_COMMON, 0)}～${pct(M.TIER_CORE, 0)} 的牌組有放`, s.common) + `
<p class="sub">以 ${s.N} 副不重複的牌組計算，同卡號的不同版本合併。</p>`
    : `<h2>核心卡與常用卡</h2>
<p>最近 ${days} 天只有 ${a.uniqueDecks} 副不重複的牌組，少於 ${minSample} 副，樣本太少，不提供卡片統計。</p>`}
<h2>${a.active ? "近期入賞牌組" : "入賞牌組"}</h2>
<p class="sub">${a.active ? `最近 ${days} 天` : `最近 ${days} 天入賞較少，以下包含更早的賽事`}，由新到舊列出 ${a.recent.length} 筆，點選可看完整牌組</p>
<ul class="rows">${a.recent.map(e => `<li><a href="${BASE}#tournament/${e.m.d}"><b${e.rank === 1 ? ' class="win"' : ""}>${rankLabel(e.rank)}</b><span>${esc(e.ev.series || e.ev.title)}<small>${day(e.ev.date)}・${e.ev.players} 人${e.ev.organizer ? `・${esc(e.ev.organizer)}` : ""}</small></span></a></li>`).join("")}</ul>
<h2>相關頁面</h2>
<p class="links">${hasQa(id) ? `<a href="${BASE}qa/${id}/">${esc(name)}（${id}）規則 Q&amp;A</a>` : ""}<a href="${BASE}oshi/">全部主推的環境數據</a></p>`,
  });
}

// ── 目錄 ──
const active = list.filter(a => a.active), faded = list.filter(a => !a.active);
const rows = l => `<ul class="rows">${l.map(a => `<li><a href="${BASE}oshi/${a.oshi}/"><b>${a.rank ? `第 ${a.rank} 名` : "－"}</b>${img(a.oshi, 56)}<span>${esc(nameOf(a.oshi))} 牌組<small>${a.oshi}</small><small>使用率 ${pct(a.share)}・入賞 ${a.n} 次・冠軍 ${a.wins} 次${a.title.enough ? `・奪冠率 ${pct(a.title.rate)}` : ""}</small></span></a></li>`).join("")}</ul>`;
write("", updated, {
  title: "Hololive TCG 主推牌組環境排名｜HoloTCG 繁中",
  desc: `Hololive TCG 日本大賽環境：最近 ${days} 天 ${meta.events} 場賽事、${meta.total} 次入賞的主推牌組使用率排名，附各主推的核心卡與近期入賞牌組。`,
  crumbs: [CRUMB],
  body: `<h1>Hololive TCG 主推牌組環境排名</h1>
<p class="sub">日本官方賽事 ${meta.events} 場、${meta.total} 次入賞，依使用率排序</p>
<a class="go" href="${BASE}#meta">開啟環境分析</a>
${NOTE}
<h2>最近 ${days} 天入賞 ${PAGE_MIN} 次以上</h2>
${rows(active)}
${faded.length ? `<h2>最近入賞較少</h2>
<p class="sub">曾經在 ${days} 天內入賞 ${PAGE_MIN} 次以上的主推</p>
${rows(faded)}` : ""}`,
});

finish();
console.log(`✅ 主推靜態頁：${urls.length} 頁（目錄 1、達標 ${active.length}、曾達標 ${faded.length}）`);
