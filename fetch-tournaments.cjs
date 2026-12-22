// fetch-tournaments.cjs — 從ブシナビ抓 hOCG 大賽結果，再從 Deck Log 抓入賞牌組
//
// 用法：
//   node fetch-tournaments.cjs                 # 增量：沒資料時抓近 6 個月，有資料時只回頭檢查近 30 天
//   node fetch-tournaments.cjs --since=2026-06-14
//   node fetch-tournaments.cjs --delay=2000    # 每次請求間隔（毫秒），預設 2000，請勿調低
//
// 輸出（預設 ./tournament-data/，可用環境變數 TOURNAMENT_DIR 改）：
//   cache-events.json / cache-decks.json   內部快取（續抓用）
//   index.json                             前端用：賽事＋名次＋牌組代碼＋推し卡號
//   decks-YYYY-MM.json                     前端用：該月賽事出現的牌組內容
//
// ブシナビ API 非公開，務必維持低頻率（單執行緒、每次間隔 ≥ 2 秒）。

const fs = require('fs');
const path = require('path');

const OUT = process.env.TOURNAMENT_DIR || path.join(__dirname, 'tournament-data');
const BN = 'https://api-user.bushi-navi.com/api/user';
const DL = 'https://decklog.bushiroad.com/system/app/api/view/';
const GAME_ID = 10; // hololive OFFICIAL CARD GAME
const UA = 'Mozilla/5.0 (holotcgtw tournament sync; low-frequency)';

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] ?? true] : [a, true];
}));
const DELAY = Math.max(1500, Number(args.delay) || 2000);
const DAY = 86400000;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); } catch { return d; } };
const writeJson = (f, v) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(v));

let reqCount = 0;
async function req(url, opts = {}, tries = 4) {
  for (let i = 0; i < tries; i++) {
    await sleep(i === 0 ? DELAY : DELAY * 5 * i);
    reqCount++;
    try {
      const res = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers || {}) } });
      if (res.status === 404) return null;
      if (res.ok) return await res.json();
      console.warn(`  ! HTTP ${res.status} ${url}`);
      if (res.status === 403) throw new Error('403 被拒絕，停止執行以免造成負擔');
    } catch (e) {
      if (String(e.message).startsWith('403')) throw e;
      console.warn(`  ! ${e.message} ${url}`);
    }
  }
  return null;
}

const bnHeaders = {
  'X-Accept-Version': 'v1',
  Origin: 'https://www.bushi-navi.com',
  Referer: 'https://www.bushi-navi.com/',
};
const bn = p => req(BN + p, { headers: bnHeaders });
const decklog = code => req(DL + code, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json;charset=UTF-8', Referer: `https://decklog.bushiroad.com/view/${code}` },
});

// ── 賽事等級 ───────────────────────────────────────────────
// S：WGP 決勝、エクストリーマーカップ Final、Grand Stage
// A：エクストリーマーカップ エリア予選、ぐるっとツアー／トリオチャレンジ 決勝、ブルームカップDX
// B：官方店賽（ブルームカップ、セレクションカップ）
// C：エントリーカップ（及其他未列出的賽事）
function tierOf(title) {
  const t = title || '';
  if (/WGP/.test(t) && !/ブルームカップ/.test(t)) return 'S';
  if (/エクストリーマーカップ.*Final|Grand Stage/i.test(t)) return 'S';
  if (/エクストリーマーカップ|ぐるっとツアー|トリオチャレンジ|ブルームカップDX/.test(t)) return 'A';
  if (/ブルームカップ|セレクションカップ/.test(t)) return 'B';
  return 'C';
}

// 名次資料有兩種格式：primary_result（一般）與 grouped_rankings（分組賽），結構相同
function parseResults(s) {
  const out = [];
  for (const src of [s.primary_result, s.grouped_rankings]) {
    if (!src || Array.isArray(src)) continue;
    for (const [group, teams] of Object.entries(src)) {
      for (const t of Object.values(teams || {})) {
        out.push({
          rank: t.rank,
          group: group || '',
          team: t.team_name || '',
          members: (t.team_member || []).map(m => ({
            n: m.player_name || '',
            d: m.deck_recipe_id || '',
            on: m.deck_param1 || '',
          })),
        });
      }
    }
  }
  out.sort((a, b) => a.group.localeCompare(b.group) || a.rank - b.rank);
  return out;
}

function compactDeck(d) {
  const pick = l => (l || []).map(c => [c.card_number, c.num, c.img || '']);
  return { t: d.title || '', o: pick(d.p_list), m: pick(d.list), c: pick(d.sub_list) };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const events = readJson('cache-events.json', {}); // id → event
  const decks = readJson('cache-decks.json', {});   // code → compact deck（null = 未公開）
  const hasData = Object.keys(events).length > 0;

  const since = args.since
    ? new Date(args.since)
    : new Date(Date.now() - (hasData ? 30 : 183) * DAY);
  const recheckAfter = Date.now() - 30 * DAY; // 30 天內沒有名次的賽事會重抓
  console.log(`📅 抓取 ${since.toISOString().slice(0, 10)} 之後的賽事（間隔 ${DELAY}ms）`);

  // 1) 賽事列表
  const list = [];
  for (let offset = 0; ; offset += 100) {
    const r = await bn(`/event/result/list?game_title_id%5B%5D=${GAME_ID}&limit=100&offset=${offset}`);
    const evs = r?.success?.events || [];
    list.push(...evs.filter(e => new Date(e.start_datetime) >= since));
    console.log(`  列表 offset=${offset}：${evs.length} 筆`);
    if (evs.length < 100 || new Date(evs[evs.length - 1].start_datetime) < since) break;
  }
  console.log(`📋 範圍內共 ${list.length} 場賽事`);

  // 2) 各賽事名次
  let done = 0;
  const save = () => { writeJson('cache-events.json', events); writeJson('cache-decks.json', decks); };
  for (const e of list) {
    const id = String(e.event_id);
    const old = events[id];
    const needFetch = !old || (old.results.length === 0 && new Date(old.date) >= recheckAfter);
    if (needFetch) {
      const r = await bn(`/event/result/detail/${id}`);
      const s = r?.success;
      if (!s) continue;
      const det = s.event_detail || {};
      const series = (det.series_title || e.event_series_title || '').trim();
      const title = (det.event_title || e.event_title || series).trim();
      events[id] = {
        id: Number(id),
        date: e.start_datetime,
        title,
        series,
        organizer: e.organizer_name || '',
        place: det.place || e.place || '',
        pref: e.pref_code || null,
        format: det.game_format_name || e.game_format_name || '',
        players: s.joined_player_count || e.joined_player_count || 0,
        teamSize: det.team_count || e.team_count || 1,
        tier: tierOf(series + ' ' + title),
        results: parseResults(s),
      };
    }

    // 3) 牌組內容
    for (const res of events[id].results) {
      for (const m of res.members) {
        if (!m.d || m.d in decks) continue;
        const d = await decklog(m.d);
        decks[m.d] = d && d.list ? compactDeck(d) : null;
      }
    }
    if (++done % 10 === 0) {
      save();
      console.log(`  進度 ${done}/${list.length}，牌組 ${Object.keys(decks).length}，請求 ${reqCount}`);
    }
  }
  save();

  // 4) 產出前端檔案
  const evList = Object.values(events).sort((a, b) => b.date.localeCompare(a.date));
  const byMonth = {};
  for (const e of evList) {
    const month = e.date.slice(0, 7);
    for (const r of e.results) for (const m of r.members) {
      const d = m.d && decks[m.d];
      if (d) {
        m.o = d.o[0]?.[0] || '';
        (byMonth[month] ||= {})[m.d] = d;
      }
    }
  }
  for (const f of fs.readdirSync(OUT)) if (/^decks-\d{4}-\d{2}\.json$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  for (const [month, ds] of Object.entries(byMonth)) writeJson(`decks-${month}.json`, ds);
  writeJson('index.json', {
    updated: new Date().toISOString(),
    months: Object.keys(byMonth).sort().reverse(),
    events: evList,
  });
  const deckTotal = Object.values(decks).filter(Boolean).length;
  console.log(`✅ 完成：${evList.length} 場賽事、${deckTotal} 副牌組，共 ${reqCount} 次請求`);
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });
