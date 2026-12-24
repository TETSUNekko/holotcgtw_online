// 把 tournament-data 分支的大賽與 Q&A 資料放進 public/data/（不進版控），網站從同網域的 data/ 讀取。
// build 與 dev 之前自動執行，見 package.json 的 prebuild／predev。
//   來源：設定 TOURNAMENT_DATA_DIR 時讀該資料夾（自動部署用），否則用本機 git 憑證從 origin 取得，repo 公開或私有都能用。
//   拿不到就失敗，不會部署出沒有資料的網站；加上 --dev 時只警告，沿用上次的資料（離線也能開發）。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(CLIENT, "public/data");
const REF = "refs/remotes/origin/tournament-data";
// 不加 safe.directory 的話，專案放在隨身碟（exFAT）時 git 會拒絕執行
const git = (args, opts) => execFileSync("git", ["-c", "safe.directory=*", ...args], { cwd: CLIENT, maxBuffer: 1 << 28, ...opts });

function source() {
  const dir = process.env.TOURNAMENT_DATA_DIR;
  if (dir) return file => fs.readFileSync(path.join(dir, file));
  git(["fetch", "--no-tags", "origin", `+refs/heads/tournament-data:${REF}`], { stdio: "inherit" });
  return file => git(["show", `${REF}:${file}`]);
}

try {
  const read = source();
  // 只放網站用得到的檔案。cache-*.json 是抓資料用的快取，不能公開出去
  const index = read("index.json");
  const { months } = JSON.parse(index);
  if (!months?.length || months.some(m => !/^\d{4}-\d{2}$/.test(m))) throw new Error("index.json 的 months 格式不對");
  const files = { "index.json": index, "qa.json": read("qa.json") };
  for (const m of months) files[`decks-${m}.json`] = read(`decks-${m}.json`);
  for (const buf of Object.values(files)) JSON.parse(buf);

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, buf] of Object.entries(files)) fs.writeFileSync(path.join(OUT, name), buf);
  console.log(`✅ 大賽與 Q&A 資料：${Object.keys(files).length} 個檔案`);
} catch (e) {
  if (!process.argv.includes("--dev")) {
    console.error("❌ 拿不到 tournament-data 分支的資料。repo 是私有的話，請確認這台電腦的 git 已登入有權限的帳號");
    throw e;
  }
  console.warn(`⚠️ 大賽資料沒有更新，沿用上次的資料：${e.message}`);
}
