// 自動部署前的安全檢查：跟線上（gh-pages 分支）比較，卡圖或頁面異常偏少就中止，避免把正式站蓋壞。
// 用法：node scripts/check-dist.mjs   （可用環境變數 GITHUB_TOKEN 避開 API 次數限制）
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), "../dist");
const LIVE = "https://api.github.com/repos/TETSUNekko/holotcgtw/git/trees/gh-pages?recursive=1";
// [名稱, 比對規則, 最低數量, 至少要有線上的幾成]
const RULES = [
  ["卡圖", /^webpcards\/.+\.(webp|png)$/, 5000, 0.99],
  ["Q&A 頁", /^qa\/.*index\.html$/, 400, 0.95],
  ["主推頁", /^oshi\/.*index\.html$/, 10, 0.95],
];

const token = process.env.GITHUB_TOKEN;
const res = await fetch(LIVE, { signal: AbortSignal.timeout(30000), headers: token ? { Authorization: `Bearer ${token}` } : {} });
if (!res.ok) throw new Error(`讀不到線上的檔案清單：HTTP ${res.status}`);
const { tree, truncated } = await res.json();
if (truncated || !tree?.length) throw new Error("線上的檔案清單不完整，無法比較");
const live = tree.filter(f => f.type === "blob").map(f => f.path);
const local = fs.readdirSync(DIST, { recursive: true }).map(f => f.replaceAll("\\", "/"));

const errors = [];
for (const [name, re, min, ratio] of RULES) {
  const count = l => l.filter(f => re.test(f)).length;
  const now = count(local), was = count(live), need = Math.max(min, Math.ceil(was * ratio));
  console.log(`${name}：這次 ${now}，線上 ${was}，至少要 ${need}`);
  if (now < need) errors.push(`${name}只有 ${now}，少於 ${need}`);
}

const html = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
const scripts = [...html.matchAll(/(?:src|href)="\/holotcgtw\/(assets\/[^"]+)"/g)].map(m => m[1]);
if (!scripts.some(f => f.endsWith(".js"))) errors.push("index.html 沒有載入程式檔");
for (const f of scripts) if (!local.includes(f)) errors.push(`缺少 ${f}`);
// 延遲載入的程式檔（大賽、環境分析、Q&A…）也要在
for (const f of local.filter(f => /^assets\/.+\.js$/.test(f))) {
  const refs = fs.readFileSync(path.join(DIST, f), "utf8").matchAll(/["'`](?:\.\/|assets\/)([\w-]+\.(?:js|css))["'`]/g);
  for (const [, r] of refs) if (!local.includes(`assets/${r}`)) errors.push(`${f} 引用的 assets/${r} 不存在`);
}
const urls = (fs.readFileSync(path.join(DIST, "sitemap.xml"), "utf8").match(/<loc>/g) || []).length;
const pages = local.filter(f => /^(qa|oshi)\/.*index\.html$/.test(f)).length;
if (urls < pages) errors.push(`sitemap 只有 ${urls} 個網址，少於 ${pages} 頁`);

if (errors.length) {
  console.error(`❌ 中止部署：\n- ${errors.join("\n- ")}\n確定要減少的話，改用 deploy.sh 手動部署。`);
  process.exit(1);
}
console.log("✅ 檢查通過");
