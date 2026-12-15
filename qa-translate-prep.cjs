// Q&A 翻譯前處理：把還沒翻譯（或官方原文改過）的 Q&A 切成批次文字檔，卡名先換成本站中文譯名
// 用法：node qa-translate-prep.cjs [輸出資料夾] [每批條數]
// 翻好的結果放在 qa-zh.json（{ 編號: { h: 原文指紋, q, a } }），由 fetch-qa.cjs 合併進 qa.json
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const outDir = process.argv[2] || path.join(ROOT, "qa-translate");
const size = Number(process.argv[3] || 40);

const qa = JSON.parse(fs.readFileSync(path.join(ROOT, "tournament-data/qa.json"), "utf8"));
const zhFile = path.join(ROOT, "qa-zh.json");
const zh = fs.existsSync(zhFile) ? JSON.parse(fs.readFileSync(zhFile, "utf8")) : {};
const { qaHash: hash } = require("./fetch-qa.cjs");

// 卡號 → 中文名（成員／主推用 searchKeywords[1]，支援卡用 [3]，沒有中文就不換）
const src = path.join(ROOT, "client/src");
const cards = fs.readdirSync(src).filter(f => /^cardList_.*\.json$/.test(f)).flatMap(f => JSON.parse(fs.readFileSync(path.join(src, f), "utf8")));
const isZh = t => typeof t === "string" && /[一-鿿]/.test(t) && !/[぀-ヿ]/.test(t);
const zhName = {};
for (const c of cards) {
  if (zhName[c.id]) continue;
  const kw = c.searchKeywords || [];
  const n = c.type === "Support" ? kw[3] : kw[1];
  // 名稱欄偶爾放的是效果文字（例 hBP01-030 IRyS），太長或有標點就不採用
  // 支援卡的中文欄有時是效果關鍵字（例 hBP01-116 うぱお →「藝能傷害+」），這種不採用
  const okName = n && n.length <= 14 && !/[，。:：]/.test(n) && !/傷害[+\-]|加入手牌/.test(n);
  if (okName && (isZh(n) || (c.type !== "Support" && n !== c.name))) zhName[c.id] = n;
}
// 「hBP01-065〈小鳥遊キアラ〉」→「hBP01-065〈小鳥遊琪亞拉〉」
const subst = t => t.replace(/(h[A-Za-z]+\d*-\d{3})〈([^〉]+)〉/g, (m, id, jp) => zhName[id] ? `${id}〈${zhName[id]}〉` : m);

const todo = qa.items.filter(it => !zh[it.no] || zh[it.no].h !== hash(it)).sort((a, b) => a.no - b.no);
fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(outDir)) if (/^in-\d+\.txt$/.test(f)) fs.unlinkSync(path.join(outDir, f));
let n = 0;
for (let i = 0; i < todo.length; i += size) {
  const batch = todo.slice(i, i + size);
  const txt = batch.map(it => `#${it.no}|${hash(it)}\nQ: ${subst(it.q)}\nA: ${subst(it.a)}`).join("\n\n");
  fs.writeFileSync(path.join(outDir, `in-${String(++n).padStart(2, "0")}.txt`), txt);
}
console.log(`待翻譯 ${todo.length} 條（已翻 ${Object.keys(zh).length} 條），切成 ${n} 批 → ${outDir}`);
