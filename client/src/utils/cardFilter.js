// 卡片篩選：每一類都可以複選。同一類符合任一個就算，不同類要同時符合。
// 網址參數用逗號分隔，例 ?color=red,blue&ver=SR,UR；以前的單選網址（?type=Member&grade=1st、?ver=_SR）照樣能用。
export const FILTER_KEYS = ["type", "grade", "sub", "color", "ver", "effect", "series", "tag"];
export const EMPTY_FILTERS = { ...Object.fromEntries(FILTER_KEYS.map(k => [k, []])), tagAll: false };

export const readFilters = (search) => {
  const sp = new URLSearchParams(search);
  const f = { ...EMPTY_FILTERS, tagAll: sp.get("tagall") === "1" };
  for (const k of FILTER_KEYS) f[k] = [...new Set((sp.get(k) || "").split(",").filter(Boolean))];
  f.ver = f.ver.map(v => v.replace(/^_/, ""));
  // 「成員卡」＋階級＝只看那個階級，跟面板上的選法一致（支援卡同理）
  if (f.grade.length) f.type = f.type.filter(t => t !== "Member");
  if (f.sub.length) f.type = f.type.filter(t => t !== "Support");
  return f;
};

export const writeFilters = (sp, f) => {
  for (const k of FILTER_KEYS) if (f[k].length) sp.set(k, f[k].join(",")); else sp.delete(k);
  if (f.tagAll && f.tag.length > 1) sp.set("tagall", "1"); else sp.delete("tagall");
};

const flip = (list, v) => list.includes(v) ? list.filter(x => x !== v) : [...list, v];
export const toggleFilter = (f, k, v) => {
  const next = { ...f, [k]: flip(f[k], v) };
  // 「全部成員」與個別階級互斥，「全部支援」與個別類型互斥
  if (k === "type" && v === "Member") next.grade = [];
  if (k === "type" && v === "Support") next.sub = [];
  if (k === "grade") next.type = f.type.filter(t => t !== "Member");
  if (k === "sub") next.type = f.type.filter(t => t !== "Support");
  return next;
};

export const countFilters = (f) => FILTER_KEYS.reduce((n, k) => n + f[k].length, 0);

const hit = (list, v) => !list.length || list.includes(v);
const arr = (v) => Array.isArray(v) ? v : [];

// 回傳判斷單張卡的函式
export const cardMatcher = (f, searchTerm) => {
  const q = searchTerm.toLowerCase(); // 迴圈外算一次，別在 3000 多筆裡重算
  const anyKind = !f.type.length && !f.grade.length && !f.sub.length;
  return (card) => {
    const type = card.folder === "energy" ? "Energy" : card.type;
    const keywords = arr(card.searchKeywords);
    if (!(anyKind || f.type.includes(type)
      || (type === "Member" && f.grade.includes(card.grade))
      || (type === "Support" && f.sub.some(s => keywords.includes(s))))) return false;
    if (f.color.length && !arr(card.color).some(c => f.color.includes(c))) return false;
    // 版本可能帶編號（_SR_02、_02_U），拆開比對才不會漏掉同稀有度的異圖
    if (f.ver.length && !(card.version || "").split("_").some(v => f.ver.includes(v))) return false;
    if (!hit(f.effect, card.effectType) || !hit(f.series, card.folder)) return false;
    if (f.tag.length) {
      const has = t => arr(card.tags).includes(t);
      if (!(f.tagAll ? f.tag.every(has) : f.tag.some(has))) return false;
    }
    return !q || (card.id + (card.version || "")).toLowerCase().includes(q)
      || (card.name || "").toLowerCase().includes(q)
      || keywords.some(k => k.toLowerCase().includes(q));
  };
};
