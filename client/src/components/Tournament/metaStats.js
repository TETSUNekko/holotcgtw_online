// 環境分析的統計核心（純函式，不碰 React，方便用 node 直接驗算）
//
// 雜訊過濾規則（頁面上「統計方式」會照這裡寫的說明）：
//  1. 只算參賽人數 >= minPlayers 的賽事（預設 16 人）：小比賽名次參考價值低
//  2. 卡片統計以「牌組代碼」去重：同一副牌連打好幾場只算一次，避免單一玩家灌票
//  3. 獨立牌組數 < minSample 的推し不做卡片統計（樣本太少，核心卡判斷不可靠）
//  4. 卡片依「卡號」合併，不分版本（SR、異圖等算同一張）
//  0. 一般環境和限定構築賽（卡墊賽）分開算，見 isLimited／limitedCups
//  5. 奪冠率只算「個人賽、不分組、剛好一個冠軍、有完整前 8 名」的賽事：
//     分組賽（每組各有第 1 名）和三人團體賽會讓冠軍數虛增，平均就不是 1/8 了

export const TIER_CORE = 0.8;   // 八成以上牌組都放 → 核心
export const TIER_COMMON = 0.4; // 四成以上 → 常用

export const TITLE_AVG = 1 / 8; // 前 8 名取 1 個冠軍，所以平均 12.5%
export const TITLE_MIN = 30;    // 進前 8 少於這個次數就不顯示奪冠率

const DAY = 86400000;

// 「一般環境」的預設條件（MetaView 的初始值與 scripts/build-oshi-pages.mjs 的靜態頁共用，改這裡兩邊會一起變）
export const META_DEFAULTS = { days: 30, minPlayers: 16, minSample: 10 };

// 統計的「現在」：資料裡有比現在更晚的賽事時以該賽事為準（events 為新→舊）
export const metaNow = events => Math.max(Date.now(), ...events.slice(0, 1).map(e => new Date(e.date).getTime()));

// 期間涵蓋的月份（"YYYY-MM"），用來決定要讀哪些 decks-YYYY-MM.json
export function monthsBetween(fromTs, toTs) {
  const out = [];
  const d = new Date(fromTs); d.setUTCDate(1);
  while (d.getTime() <= toTs) { out.push(d.toISOString().slice(0, 7)); d.setUTCMonth(d.getUTCMonth() + 1); }
  return out;
}

// 賽事 → buildMeta 用的 entries（每位入賞者一筆）
export const toEntries = events => events.flatMap(ev => ev.results.flatMap(r => r.members.map(m => ({ ev, rank: r.rank, m }))));

// 限定構築賽（セレクションカップ＝卡墊賽、エントリーカップ）：只能用指定商品的卡，跟一般環境分開統計。
// 看官方的系列名稱；店家自訂的標題不可靠（有ブルームカップ被取名成セレクションカップ）
export const isLimited = ev => /セレクションカップ|エントリーカップ/.test(ev.series || ev.title || "");

// 把限定構築賽分成一屆一屆：先行開催、振替（補辦）和本賽日期相近，間隔超過 40 天才算下一屆。新的排前面
export function limitedCups(events) {
  const list = events.filter(isLimited).map(ev => ({ ev, t: new Date(ev.date).getTime() })).sort((a, b) => a.t - b.t);
  const cups = [];
  for (const x of list) {
    const c = cups[cups.length - 1];
    if (!c || x.t - c.to > 40 * DAY) cups.push({ from: x.t, to: x.t, events: [x.ev] });
    else { c.to = x.t; c.events.push(x.ev); }
  }
  return cups.map(c => {
    const months = {};
    for (const e of c.events) { const m = e.date.slice(0, 7); months[m] = (months[m] || 0) + 1; }
    const month = Object.entries(months).sort((a, b) => b[1] - a[1])[0][0]; // 場次最多的月份當作名稱
    const kind = /エントリーカップ/.test(c.events[0].series || c.events[0].title) ? "エントリーカップ" : "卡墊賽";
    return { id: month, label: `${kind} ${month.replace("-", "/")}`, from: c.from, to: c.to, ids: new Set(c.events.map(e => e.id)) };
  }).reverse();
}

// 這場賽事能不能拿來算奪冠率（規則 5）
export function titleEligible(ev) {
  const r = ev.results;
  return ev.teamSize === 1
    && new Set(r.map(x => x.group || "")).size === 1
    && r.filter(x => x.rank === 1).length === 1
    && r.filter(x => x.rank <= 8).length === 8;
}

// 奪冠率：進前 8 後拿冠軍的比例。level 用 95% Wilson 區間判斷，區間包含平均值就算「接近平均」（差距可能只是運氣）
export function titleStats(wins, n) {
  if (n < TITLE_MIN) return { n, wins, enough: false };
  const z = 1.96, p = wins / n, d = 1 + z * z / n;
  const mid = (p + z * z / (2 * n)) / d;
  const half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  const lo = Math.max(0, mid - half), hi = mid + half;
  return { n, wins, enough: true, rate: p, lo, hi, level: lo > TITLE_AVG ? "high" : hi < TITLE_AVG ? "low" : "avg" };
}

// entries: [{ ev, rank, m:{ d, o } }]；decks: { code: { o, m, c } }
export function buildMeta({ entries, decks, now = Date.now(), days = META_DEFAULTS.days, minPlayers = META_DEFAULTS.minPlayers, minSample = META_DEFAULTS.minSample }) {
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
  const prevShare = share(prev);

  const okEv = new Map();
  const eligible = ev => {
    if (!okEv.has(ev.id)) okEv.set(ev.id, titleEligible(ev));
    return okEv.get(ev.id);
  };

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
    const top8 = a.entries.filter(e => e.rank <= 8 && eligible(e.ev));
    const prevN = prevShare.get(a.oshi) || 0;
    return {
      oshi: a.oshi, n, wins, top2,
      title: titleStats(top8.filter(e => e.rank === 1).length, top8.length),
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
