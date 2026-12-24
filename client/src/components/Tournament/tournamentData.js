// 大賽資料：由 fetch-tournaments.cjs 產生，GitHub Actions 每天推到 tournament-data 分支。
// 建置時 scripts/fetch-data.mjs 會把它複製進網站的 data/，所以要重新部署才會更新
import { byKey } from "../../utils/imageIndex";
import { cardSets } from "../cardsConfig";

export const TOURNAMENT_BASE =
  import.meta.env.VITE_TOURNAMENT_BASE || `${import.meta.env.BASE_URL}data/`;

const cache = {};
function getJson(file) {
  if (!cache[file]) {
    cache[file] = fetch(TOURNAMENT_BASE + file)
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .catch(e => { delete cache[file]; throw e; });
  }
  return cache[file];
}
export const loadIndex = () => getJson("index.json");
// 一次載入一個月的全部牌組（環境分析用）
export const loadMonth = ym => getJson(`decks-${ym}.json`).catch(() => ({}));
export async function loadDeck(code, date) {
  const decks = await getJson(`decks-${date.slice(0, 7)}.json`);
  return decks[code] || null;
}

export const TIERS = {
  S: { label: "S", name: "頂級賽事", desc: "WGP 決勝、エクストリーマーカップ Final", color: "#f4c842" },
  A: { label: "A", name: "大型賽事", desc: "エリア予選、ぐるっとツアー、ブルームカップDX", color: "#f0739a" },
  B: { label: "B", name: "官方店賽", desc: "ブルームカップ、セレクションカップ", color: "#a78bfa" },
  C: { label: "C", name: "エントリーカップ", desc: "新彈發售時的店家賽事", color: "#7c8aa5" },
};

export const PREF = ["", "北海道", "青森", "岩手", "宮城", "秋田", "山形", "福島", "茨城", "栃木", "群馬",
  "埼玉", "千葉", "東京", "神奈川", "新潟", "富山", "石川", "福井", "山梨", "長野", "岐阜", "静岡", "愛知",
  "三重", "滋賀", "京都", "大阪", "兵庫", "奈良", "和歌山", "鳥取", "島根", "岡山", "廣島", "山口", "德島",
  "香川", "愛媛", "高知", "福岡", "佐賀", "長崎", "熊本", "大分", "宮崎", "鹿兒島", "沖繩"];

// 卡號 → 本站卡片資料（中文名在 searchKeywords[1]）
let cardInfo;
export function cardById(id) {
  if (!cardInfo) {
    cardInfo = new Map();
    for (const c of cardSets.flat()) if (!cardInfo.has(c.id)) cardInfo.set(c.id, c);
  }
  return cardInfo.get(id);
}
// 卡片顯示名稱：成員＝中文名＋階級（例「AZKi 1st」）；支援卡＝中文名（沒有中文就用日文原名）
const isZh = t => typeof t === "string" && /[\u4e00-\u9fff]/.test(t) && !/[\u3040-\u30ff]/.test(t);
export function cardLabel(id) {
  const c = cardById(id);
  if (!c) return id;
  const kw = c.searchKeywords || [];
  // 名稱欄偶爾是效果文字（例 hBP01-030 IRyS、hBP01-116 うぱお 的「藝能傷害+」），這種改用日文原名
  const ok = n => n && n.length <= 14 && !/[，。:：]/.test(n) && !/傷害[+-]|加入手牌/.test(n);
  if (c.type === "Support") return isZh(kw[3]) && ok(kw[3]) ? kw[3] : c.name;
  const nm = ok(kw[1]) ? kw[1] : c.name;
  if (c.type === "Member") return `${nm}${c.grade ? ` ${c.grade}` : ""}`;
  return nm;
}

export function zhName(id, fallback = "") {
  const c = cardById(id);
  return c?.searchKeywords?.[1] || c?.name || fallback || id;
}

// Deck Log 的圖檔路徑（例 "hBP08/hBP01-062_C_02.png"）→ 本站 imageIndex 的 key
const FOLDER_ALIAS = { COMMON: "energy" };
const allKeys = Object.keys(byKey);
export function keyFor(cardNumber, img = "") {
  const m = img.match(/^([^/]+)\/(.+)\.png$/);
  if (m) {
    const folder = FOLDER_ALIAS[m[1]] || m[1];
    const exact = `${m[2]}@${folder}`;
    if (byKey[exact]) return exact;
    const ver = m[2].slice(cardNumber.length);
    const sameVer = allKeys.find(k => k.startsWith(`${cardNumber}${ver}@`));
    if (sameVer) return sameVer;
  }
  return allKeys.find(k => k.startsWith(`${cardNumber}_`)) || null;
}

export const fmtDate = iso => {
  const d = new Date(iso);
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
};
