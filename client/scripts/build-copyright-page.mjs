// 由根目錄的 COPYRIGHT.md 產生 dist/copyright/index.html（vite build 之後執行，見 package.json 的 build）。
// 要改內容請改 COPYRIGHT.md。只支援該檔案用到的語法：標題、段落、清單、粗體、連結、分隔線。
import fs from "node:fs";
import { loadFrontend, createSection, esc } from "./static-pages.mjs";

const [BASE] = await loadFrontend();
const md = fs.readFileSync(new URL("../../COPYRIGHT.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");

const inline = s => esc(s)
  .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

const block = b => {
  const h = b.match(/^(#{1,2}) (.+)$/);
  if (h) return `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
  if (b.startsWith("- ")) return `<ul>${b.split("\n").map(l => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>`;
  return `<p>${inline(b)}</p>`;
};
const [zh, en] = md.trim().split("\n\n---\n\n").map(part => part.split(/\n{2,}/).map(block).join("\n"));
if (!zh?.startsWith("<h1>") || !en) throw new Error("COPYRIGHT.md 的格式不對，應為中文、分隔線、英文兩段");

const { write, finish } = createSection({
  base: BASE, section: "copyright",
  links: [["主推環境", `${BASE}oshi/`], ["規則 Q&A", `${BASE}qa/`], ["牌組建構器", BASE]],
  footer: "本頁說明本站的權利範圍與使用限制。",
});
write("", null, {
  title: "版權聲明｜HoloTCG 繁中",
  desc: "HoloTCG 繁中卡表生成器的權利範圍、使用限制與聯絡方式。",
  crumbs: [["版權聲明", `${BASE}copyright/`]],
  body: `${zh}\n<div lang="en">\n${en}\n</div>`,
});
finish();
console.log("✅ 版權聲明頁");
