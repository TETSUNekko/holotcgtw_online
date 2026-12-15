// 環境分析的統計核心（純函式，不碰 React，方便用 node 直接驗算）
//
// 雜訊過濾規則（頁面上「統計方式」會照這裡寫的說明）：
//  1. 只算參賽人數 >= minPlayers 的賽事（預設 16 人）：小比賽名次參考價值低
//  2. 卡片統計以「牌組代碼」去重：同一副牌連打好幾場只算一次，避免單一玩家灌票
//  3. 獨立牌組數 < minSample 的推し不做卡片統計（樣本太少，核心卡判斷不可靠）
//  4. 卡片依「卡號」合併，不分版本（SR、異圖等算同一張）

export const TIER_CORE = 0.8;   // 八成以上牌組都放 → 核心
export const TIER_COMMON = 0.4; // 四成以上 → 常用

const DAY = 86400000;

// entries: [{ ev, rank, m:{ d, o } }]；decks: { code: { o, m, c } }
export function buildMeta({ entries, decks, now = Date.now(), days = 30, minPlayers = 16, minSample = 10 }) {
  const since = now - days * DAY;
  const prevSince = since - days * DAY;
  const t = e => new Date(e.ev.date).getTime();
  const sizeOk = e => e.ev.players >= minPlayers && e.m.o;

  const cur = entries.filter(e => sizeOk(e) && t(e) >= since);
  const prev = entries.filter(e => sizeOk(e) && t(e) >= prevSince && t(e) < since);
  const share = list => {
    const m = new Map();
    for (const e of list) m.set(e.m.o, (m.get(e.m.o) || 0) + 1);
    return m;
  };
  const curShare = share(cur), prevShare = share(prev);

  const byOshi = new Map();
  for (const e of cur) {
    let a = byOshi.get(e.m.o);
    if (!a) byOshi.set(e.m.o, a = { oshi: e.m.o, entries: [], codes: new Set() });
    a.entries.push(e);
    if (e.m.d && decks[e.m.d]) a.codes.add(e.m.d);
  }

  const archetypes = [...byOshi.values()].map(a => {
    const n = a.entries.length;
    const wins = a.entries.filter(e => e.rank === 1).length;
    const top2 = a.entries.filter(e => e.rank <= 2).length;
    const prevN = prevShare.get(a.oshi) || 0;
    return {
      oshi: a.oshi, n, wins, top2,
      share: n / cur.length,
      prevShare: prev.length ? prevN / prev.length : null,
      uniqueDecks: a.codes.size,
      enough: a.codes.size >= minSample,
      codes: [...a.codes], entries: a.entries,
    };
  }).sort((x, y) => y.n - x.n);

  return { total: cur.length, prevTotal: prev.length, events: new Set(cur.map(e => e.ev.id)).size, archetypes, minSample };
}

// 單一推し的卡片統計（只在 enough 時呼叫）
export function cardStats(arch, decks, colorOf = () => null) {
  const list = arch.codes.map(c => decks[c]).filter(Boolean);
  const N = list.length;
  const agg = new Map(); // 卡號 → { decks, copies, img, dist[1..4+] }
  const cheer = new Map(); // 顏色 → 總張數
  for (const d of list) {
    const per = new Map();
    for (const [num, cnt, img] of d.m) {
      const p = per.get(num) || { cnt: 0, img };
      p.cnt += cnt; per.set(num, p);
    }
    for (const [num, { cnt, img }] of per) {
      const a = agg.get(num) || { num, img, decks: 0, copies: 0, dist: [0, 0, 0, 0] };
      a.decks++; a.copies += cnt; a.dist[Math.min(cnt, 4) - 1]++;
      agg.set(num, a);
    }
    for (const [num, cnt] of d.c) {
      const col = colorOf(num) || "other";
      cheer.set(col, (cheer.get(col) || 0) + cnt);
    }
  }
  const cards = [...agg.values()].map(a => ({
    ...a, rate: a.decks / N, avg: a.copies / a.decks,
    // 最多人放的張數（例：多數放 4 張）
    mode: a.dist.indexOf(Math.max(...a.dist)) + 1,
  })).sort((x, y) => y.rate - x.rate || y.avg - x.avg);

  const core = cards.filter(c => c.rate >= TIER_CORE);
  const common = cards.filter(c => c.rate >= TIER_COMMON && c.rate < TIER_CORE);
  const flex = cards.filter(c => c.rate < TIER_COMMON); // 其餘全部列出

  const cheerTotal = [...cheer.values()].reduce((s, v) => s + v, 0);
  return {
    N, core, common, flex,
    cheer: [...cheer].map(([color, n]) => ({ color, avg: n / N, share: n / cheerTotal })).sort((a, b) => b.share - a.share),
  };
}
