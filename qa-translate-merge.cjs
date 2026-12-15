// 把翻好的批次（out-*.jsonl，每行 {no, h, q, a}）併進 qa-zh.json，再重新合併進 tournament-data/qa.json
// 用法：node qa-translate-merge.cjs <批次資料夾>
const fs = require("fs");
const path = require("path");

const dir = process.argv[2];
if (!dir) { console.error("用法：node qa-translate-merge.cjs <批次資料夾>"); process.exit(1); }
const zhFile = path.join(__dirname, "qa-zh.json");
const zh = fs.existsSync(zhFile) ? JSON.parse(fs.readFileSync(zhFile, "utf8")) : {};
const { qaHash, mergeZhInto } = require("./fetch-qa.cjs");
const qaFile = path.join(process.env.TOURNAMENT_DIR || path.join(__dirname, "tournament-data"), "qa.json");
const byNo = new Map(JSON.parse(fs.readFileSync(qaFile, "utf8")).items.map(it => [it.no, it]));

let added = 0, bad = 0;
for (const f of fs.readdirSync(dir).filter(f => /^out-\d+\.jsonl$/.test(f)).sort()) {
  const lines = fs.readFileSync(path.join(dir, f), "utf8").split(/\r?\n/).filter(l => l.trim());
  lines.forEach((l, i) => {
    try {
      const o = JSON.parse(l);
      if (!o.no || !o.q || !o.a) throw new Error("欄位不完整");
      const src = byNo.get(o.no);
      if (!src) throw new Error(`qa.json 沒有 Q${o.no}`);
      // 指紋以「翻譯當下的官方原文」計算，之後官方改文字就會被偵測到
      zh[o.no] = { h: qaHash(src), q: o.q, a: o.a };
      added++;
    } catch (e) { bad++; console.error(`  ${f} 第 ${i + 1} 行：${e.message}`); }
  });
}
const sorted = Object.fromEntries(Object.entries(zh).sort((a, b) => a[0] - b[0]));
fs.writeFileSync(zhFile, JSON.stringify(sorted, null, 1) + "\n");
console.log(`併入 ${added} 條（錯誤 ${bad}），qa-zh.json 共 ${Object.keys(sorted).length} 條`);

// 重新合併進 qa.json
mergeZhInto(qaFile);
