// 牌組存在瀏覽器本機（localStorage）。只存 imageIndex 的 key 字串，
// 一副牌約 1KB，放幾百副都不會碰到 5MB 上限。
const DECKS = "holotcg.decks";
const CURRENT = "holotcg.current";

const read = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; }
  catch { return fallback; }   // 手動改壞或舊格式殘留時不要整站掛掉
};
const write = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; }
  catch { return false; }      // 無痕模式 / 容量滿
};

// 卡片陣列 → key 陣列（同一張重複幾次就存幾個，還原時順序不變）
export const toKeys = (cards) => cards.map(c => c.key).filter(Boolean);

export const listDecks = () => read(DECKS, []);

export const saveDeck = (name, payload) => {
  const decks = listDecks();
  const now = Date.now();
  const i = decks.findIndex(d => d.name === name);
  const entry = { id: i >= 0 ? decks[i].id : String(now), name, updated: now, ...payload };
  if (i >= 0) decks[i] = entry; else decks.unshift(entry);
  return write(DECKS, decks) ? entry : null;
};

export const removeDeck = (id) => write(DECKS, listDecks().filter(d => d.id !== id));

export const renameDeck = (id, name) =>
  write(DECKS, listDecks().map(d => (d.id === id ? { ...d, name, updated: Date.now() } : d)));

// ── 備份檔 ──────────────────────────────────────────────
// 只含「我的牌組」已存檔的牌組。以後要加別的資料（例如收藏）就在最外層加新欄位；
// 舊版網站讀了會出錯的改法才需要把 version 加 1。
const BACKUP = { app: "holotcgtw", type: "deck-backup", version: 1 };
const MAX_BYTES = 10 * 1024 * 1024; // localStorage 上限約 5MB，正常的備份檔不會更大
const MAX_DECKS = 5000;
const MAX_CARDS = 1000;             // 一副牌的張數上限，避免惡意檔案載入後讓網頁卡死
const PARTS = ["oshi", "deck", "energy"];
const KEY_RE = /^h[A-Za-z]{1,6}\d{0,3}-\d{3}(_[A-Za-z0-9_]{1,20})?@[A-Za-z0-9_]{1,24}$/; // 同 server.js

export const makeBackup = () => JSON.stringify({
  ...BACKUP,
  exportedAt: new Date().toISOString(),
  decks: listDecks().map(({ name, updated, oshi, deck, energy }) => ({ name, updated, oshi, deck, energy })),
});

// 檔案內容不可信：只挑需要的欄位重組，格式不對就回傳 null
const cleanDeck = (d) => {
  if (typeof d?.name !== "string" || !PARTS.every(p => Array.isArray(d[p]))) return null;
  if (PARTS.reduce((n, p) => n + d[p].length, 0) > MAX_CARDS) return null;
  if (!PARTS.every(p => d[p].every(k => typeof k === "string" && KEY_RE.test(k)))) return null;
  return {
    name: d.name.trim().slice(0, 200) || "未命名牌組",
    updated: d.updated > 0 && d.updated <= Date.now() ? Number(d.updated) : Date.now(),
    oshi: d.oshi, deck: d.deck, energy: d.energy,
  };
};

// 讀備份檔 → { decks, bad（內容不正確的副數）, exportedAt }；不能用時丟出可以直接顯示的中文錯誤
export const readBackup = async (file) => {
  if (file.size > MAX_BYTES) throw new Error("檔案太大（上限 10MB），這不是本站的備份檔");
  let data;
  const text = await file.text().catch(() => { throw new Error("讀不到這個檔案，請重新選擇"); });
  try { data = JSON.parse(text); }
  catch { throw new Error("檔案已損壞，或不是本站的備份檔"); }
  if (data?.app !== BACKUP.app || data.type !== BACKUP.type) throw new Error("這不是本站「我的牌組」的備份檔");
  if (data.version > BACKUP.version) throw new Error("這個備份檔的版本比較新，請重新整理網站後再試一次");
  if (data.version !== BACKUP.version || !Array.isArray(data.decks)) throw new Error("備份檔內容不完整，無法還原");
  if (!data.decks.length) throw new Error("這個備份檔裡沒有牌組");
  if (data.decks.length > MAX_DECKS) throw new Error(`備份檔的牌組太多（上限 ${MAX_DECKS} 副），無法還原`);
  const decks = data.decks.map(cleanDeck).filter(Boolean);
  if (!decks.length) throw new Error("備份檔裡的牌組內容都不正確，無法還原");
  return { decks, bad: data.decks.length - decks.length, exportedAt: Date.parse(data.exportedAt) };
};

// 合併規則：現有牌組一律不動。同名且內容相同 → 略過；同名但內容不同 → 新增為「名稱（備份）」。
// 比對時忽略「（備份）」字尾，同一個檔案還原兩次才不會重複新增。
const baseName = (n) => n.replace(/（備份(?: \d+)?）$/, "");
const signature = (d) => JSON.stringify([baseName(d.name), ...PARTS.map(p => [...(d[p] || [])].sort())]);
export const planRestore = (incoming) => {
  const decks = listDecks();
  const names = new Set(decks.map(d => d.name));
  const seen = new Set(decks.map(signature));
  const now = Date.now();
  const added = [];
  let renamed = 0;
  for (const d of incoming) {
    const sig = signature(d);
    if (seen.has(sig)) continue;
    let name = d.name;
    for (let i = 1; names.has(name); i++) name = `${baseName(d.name)}（備份${i > 1 ? ` ${i}` : ""}）`;
    if (name !== d.name) renamed++;
    seen.add(sig);
    names.add(name);
    added.push({ ...d, id: `${now}-${added.length}`, name });
  }
  return { added, renamed, all: [...added, ...decks] };
};

// 寫入失敗（空間不足）時 localStorage 會維持原樣，現有牌組不受影響
export const restoreDecks = (incoming) => {
  const plan = planRestore(incoming); // 確認期間別的分頁可能改過，重新算一次
  return write(DECKS, plan.all) ? plan : null;
};

// 編輯中的暫存：關掉分頁再回來不會白做
export const loadCurrent = () => read(CURRENT, null);
export const saveCurrent = (payload) => write(CURRENT, payload);
