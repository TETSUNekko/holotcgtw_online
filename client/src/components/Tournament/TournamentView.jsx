// 大賽牌組：ブシナビ大賽結果 + Deck Log 牌表（資料由 fetch-tournaments.cjs 產生）
import React, { useEffect, useMemo, useState } from "react";
import { webpUrlFromKey } from "../../utils/imageIndex";
import { track } from "../../utils/track";
import { loadIndex, loadDeck, TIERS, PREF, zhName, cardById, keyFor, fmtDate } from "./tournamentData";

const C = {
  bg: "#15111f", panel: "#1e1830", panel2: "#251d3a", border: "#2d2440", border2: "#3d3155",
  text: "#e9e1f5", sub: "#9b8ab0", accent: "#c084fc", gold: "#f4c842",
};
const chip = (active, color = C.accent) => ({
  fontSize: 13, padding: "5px 12px", borderRadius: 20, cursor: "pointer", userSelect: "none",
  border: `1px solid ${active ? color : C.border2}`, background: active ? `${color}22` : C.panel,
  color: active ? color : C.sub, whiteSpace: "nowrap", fontFamily: "inherit",
});
const btn = (color = C.accent) => ({
  fontSize: 13, padding: "7px 14px", borderRadius: 8, cursor: "pointer", fontFamily: "inherit",
  border: `1px solid ${color}88`, background: `${color}1a`, color, whiteSpace: "nowrap",
});

const PERIODS = [
  { v: "14", label: "近 2 週" }, { v: "30", label: "近 1 個月" },
  { v: "90", label: "近 3 個月" }, { v: "all", label: "全部" },
];
const SIZES = [
  { v: 0, label: "不限人數" }, { v: 16, label: "16 人以上" },
  { v: 32, label: "32 人以上" }, { v: 64, label: "64 人以上" },
];

const rankLabel = r => (r === 1 ? "冠軍" : r === 2 ? "亞軍" : `第 ${r} 名`);
const rankColor = r => (r === 1 ? C.gold : r === 2 ? "#cfd6e4" : r <= 4 ? "#d79a6b" : C.sub);

function CardThumb({ cardNumber, img, size = 44 }) {
  const key = keyFor(cardNumber, img);
  const url = key && webpUrlFromKey(key);
  return url
    ? <img src={url} alt={cardNumber} loading="lazy" style={{ width: size, height: size * 1.4, objectFit: "cover", borderRadius: 4, flexShrink: 0 }} />
    : <div style={{ width: size, height: size * 1.4, borderRadius: 4, background: C.panel2, flexShrink: 0 }} />;
}

function TierBadge({ tier }) {
  const t = TIERS[tier] || TIERS.C;
  return (
    <span title={`${t.name}：${t.desc}`} style={{
      fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 4,
      color: t.color, border: `1px solid ${t.color}88`, background: `${t.color}1a`, flexShrink: 0,
    }}>{t.label}・{t.name}</span>
  );
}

// ── 推し使用率 ─────────────────────────────────────────────
function UsageChart({ entries, oshiFilter, setOshiFilter }) {
  const rows = useMemo(() => {
    const m = new Map();
    for (const e of entries) {
      const k = e.m.o || e.m.on;
      if (!k) continue;
      const r = m.get(k) || { key: k, card: e.m.o, name: e.m.o ? zhName(e.m.o, e.m.on) : e.m.on, n: 0, wins: 0 };
      r.n++;
      if (e.rank === 1) r.wins++;
      m.set(k, r);
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [entries]);
  const total = rows.reduce((s, r) => s + r.n, 0);
  if (!total) return null;
  const max = rows[0].n;

  // 全部推し列在固定高度的捲動區（約 7 列），不再用「顯示全部／收合」把頁面撐長
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 16px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
        <span style={{ fontWeight: 700, fontSize: 17, color: C.text }}>推し使用率</span>
        <span style={{ fontSize: 13, color: C.sub }}>共 {total} 副入賞牌組・{rows.length} 種推し・點選推し可篩選</span>
      </div>
      <div className="tour-usage-scroll" style={{ display: "grid", gap: 6, maxHeight: 520, overflowY: "auto", paddingRight: 6 }}>
        {rows.map((r, i) => {
          const active = oshiFilter === r.key;
          return (
            <div key={r.key} onClick={() => setOshiFilter(active ? null : r.key)}
              style={{ display: "flex", alignItems: "center", gap: 12, cursor: "pointer", padding: "4px 8px", borderRadius: 8,
                background: active ? `${C.accent}22` : "transparent", outline: active ? `1px solid ${C.accent}` : "none" }}>
              <div style={{ width: 22, textAlign: "right", fontSize: 13, color: C.sub, fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>{i + 1}</div>
              {r.card ? <CardThumb cardNumber={r.card} size={48} /> : <div style={{ width: 48, flexShrink: 0 }} />}
              <div style={{ width: 170, fontSize: 15, fontWeight: 600, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flexShrink: 0 }} title={`${r.name} ${r.card || ""}`}>
                {r.name}
                {r.card && <div style={{ fontSize: 12, fontWeight: 400, color: C.sub }}>{r.card}</div>}
              </div>
              <div style={{ flex: 1, height: 18, background: C.panel2, borderRadius: 9, overflow: "hidden" }}>
                <div style={{ width: `${(r.n / max) * 100}%`, height: "100%", borderRadius: 9,
                  background: "linear-gradient(90deg,#7c3aed,#c084fc)" }} />
              </div>
              <div style={{ width: 150, textAlign: "right", fontSize: 14, color: C.sub, fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
                <b style={{ color: C.text, fontSize: 15 }}>{((r.n / total) * 100).toFixed(1)}%</b>（{r.n}）
                {r.wins > 0 && <span style={{ color: C.gold }}> 🏆{r.wins}</span>}
              </div>
            </div>
          );
        })}
      </div>
      <style>{`.tour-usage-scroll::-webkit-scrollbar{width:8px}.tour-usage-scroll::-webkit-scrollbar-thumb{background:${C.border};border-radius:4px}.tour-usage-scroll{scrollbar-width:thin;scrollbar-color:${C.border} transparent}`}</style>
    </div>
  );
}

// ── 單一入賞牌組列 ─────────────────────────────────────────
function EntryRow({ e, onOpen, showEvent }) {
  const hasDeck = !!e.m.d;
  return (
    <div onClick={() => hasDeck && onOpen(e)}
      style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 8,
        background: C.panel2, cursor: hasDeck ? "pointer" : "default", border: `1px solid ${C.border}` }}>
      <div style={{ width: 56, fontSize: 13, fontWeight: 700, color: rankColor(e.rank), flexShrink: 0 }}>
        {rankLabel(e.rank)}
        {e.group && <div style={{ fontSize: 10, color: C.sub, fontWeight: 400 }}>{e.group} 組</div>}
      </div>
      {e.m.o ? <CardThumb cardNumber={e.m.o} size={34} /> : <div style={{ width: 34 }} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {e.m.o ? zhName(e.m.o, e.m.on) : e.m.on || "（未填推し）"}
        </div>
        <div style={{ fontSize: 12, color: C.sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {e.m.n}{e.team && `（${e.team}）`}
          {showEvent && <> ・ {fmtDate(e.ev.date)} {e.ev.title}</>}
        </div>
      </div>
      <span style={{ fontSize: 12, color: hasDeck ? C.accent : C.border2, flexShrink: 0 }}>{hasDeck ? "看牌組 →" : "未公開"}</span>
    </div>
  );
}

// ── 牌組內容 ───────────────────────────────────────────────
function DeckModal({ entry, onClose, onImport }) {
  const [deck, setDeck] = useState(undefined);
  const code = entry.m.d;
  useEffect(() => {
    loadDeck(code, entry.ev.date).then(setDeck).catch(() => setDeck(null));
  }, [code, entry.ev.date]);

  const missing = useMemo(() => {
    if (!deck) return [];
    return [...deck.o, ...deck.m, ...deck.c].filter(([n, , img]) => !keyFor(n, img)).map(([n]) => n);
  }, [deck]);

  const doImport = () => {
    const toItems = list => list.map(([n, count, img]) => ({ key: keyFor(n, img), count })).filter(x => x.key);
    onImport({ oshi: toItems(deck.o), deck: toItems(deck.m), energy: toItems(deck.c) });
    track("tournament_import", { code });
  };
  const copyLink = () => {
    navigator.clipboard?.writeText(window.location.href);
    alert("✅ 已複製這副牌組的連結");
  };

  const grid = (list) => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(92px,1fr))", gap: 8 }}>
      {list.map(([n, count, img]) => {
        const key = keyFor(n, img);
        const url = key && webpUrlFromKey(key);
        return (
          <div key={n + img} style={{ position: "relative" }} title={`${zhName(n)} ${n}`}>
            {url
              ? <img src={url} alt={n} loading="lazy" style={{ width: "100%", borderRadius: 6, display: "block" }} />
              : <div style={{ aspectRatio: "400/559", borderRadius: 6, background: C.panel2, color: C.sub, fontSize: 11,
                  display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center" }}>{n}<br />本站無圖</div>}
            <span style={{ position: "absolute", right: 4, bottom: 4, background: "#000c", color: "#fff", fontSize: 12,
              fontWeight: 700, padding: "1px 7px", borderRadius: 10 }}>×{count}</span>
          </div>
        );
      })}
    </div>
  );
  const sum = l => l.reduce((s, [, c]) => s + c, 0);

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "#000b", zIndex: 10001,
      display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: "24px 12px" }}>
      <div onClick={e => e.stopPropagation()} style={{ width: "100%", maxWidth: 980, background: C.bg,
        border: `1px solid ${C.border2}`, borderRadius: 14, padding: 20 }}>
        <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
          {deck?.o?.[0] && <CardThumb cardNumber={deck.o[0][0]} img={deck.o[0][2]} size={90} />}
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
              <TierBadge tier={entry.ev.tier} />
              <span style={{ fontWeight: 700, color: rankColor(entry.rank) }}>{rankLabel(entry.rank)}</span>
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, color: C.text }}>
              {entry.m.o ? zhName(entry.m.o, entry.m.on) : entry.m.on}
              {deck?.t && deck.t !== entry.m.on && <span style={{ fontSize: 14, color: C.sub, fontWeight: 400 }}>　「{deck.t}」</span>}
            </div>
            <div style={{ fontSize: 13, color: C.sub, marginTop: 4, lineHeight: 1.6 }}>
              玩家：{entry.m.n}{entry.team && `（隊伍：${entry.team}）`}<br />
              {fmtDate(entry.ev.date)}　{entry.ev.title}<br />
              {entry.ev.organizer}{entry.ev.pref ? `（${PREF[entry.ev.pref]}）` : ""}・{entry.ev.players} 人參賽
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button style={btn(C.gold)} disabled={!deck} onClick={doImport}>📥 匯入組牌器</button>
            <a style={{ ...btn("#5ba3e0"), textDecoration: "none" }} href={`https://decklog.bushiroad.com/view/${code}`} target="_blank" rel="noopener noreferrer">Deck Log ↗</a>
            <button style={btn()} onClick={copyLink}>🔗 複製連結</button>
            <button style={btn(C.sub)} onClick={onClose}>✕</button>
          </div>
        </div>

        <div style={{ marginTop: 18 }}>
          {deck === undefined && <div style={{ color: C.sub, padding: 30, textAlign: "center" }}>讀取牌組中…</div>}
          {deck === null && <div style={{ color: C.sub, padding: 30, textAlign: "center" }}>這副牌組在 Deck Log 上未公開或已刪除。</div>}
          {deck && <>
            {missing.length > 0 && (
              <div style={{ fontSize: 12, color: "#f0a070", marginBottom: 10 }}>
                ⚠️ 有 {missing.length} 種卡本站還沒有卡圖（{missing.join("、")}），匯入時會略過。
              </div>
            )}
            <div style={{ color: C.text, fontWeight: 700, margin: "4px 0 8px" }}>主牌組 <span style={{ color: C.sub, fontWeight: 400 }}>{sum(deck.m)} 張</span></div>
            {grid(deck.m)}
            <div style={{ color: C.text, fontWeight: 700, margin: "16px 0 8px" }}>吶喊牌組 <span style={{ color: C.sub, fontWeight: 400 }}>{sum(deck.c)} 張</span></div>
            {grid(deck.c)}
          </>}
        </div>
      </div>
    </div>
  );
}

// ── 主畫面 ─────────────────────────────────────────────────
export default function TournamentView({ deckCode, onOpenDeck, onCloseDeck, onClose, onImport }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState("events");
  const [tiers, setTiers] = useState(["S", "A", "B", "C"]);
  const [period, setPeriod] = useState("30");
  const [minPlayers, setMinPlayers] = useState(0);
  const [q, setQ] = useState("");
  const [oshiFilter, setOshiFilter] = useState(null);
  const [openEvent, setOpenEvent] = useState(null);
  const [limit, setLimit] = useState(30);

  const load = () => { setError(false); loadIndex().then(setData).catch(() => setError(true)); };
  useEffect(load, []);
  useEffect(() => setLimit(30), [tab, tiers, period, minPlayers, q, oshiFilter]);

  // 全部入賞牌組攤平（每位隊員一筆）
  const allEntries = useMemo(() => (data?.events || []).flatMap(ev =>
    ev.results.flatMap(r => r.members.map(m => ({ ev, rank: r.rank, group: r.group, team: r.team, m })))), [data]);

  const filtered = useMemo(() => {
    if (!data) return { events: [], entries: [] };
    const since = period === "all" ? 0 : Date.now() - Number(period) * 86400000;
    const kw = q.trim().toLowerCase();
    const evOk = ev => tiers.includes(ev.tier) && new Date(ev.date).getTime() >= since && ev.players >= minPlayers;
    // 推し名：日文／中文／英文（searchKeywords 中的名字，排除長的效果文字），讓 moona、kaela 這類英文也搜得到
    const entryText = e => `${e.m.n} ${e.m.on} ${e.m.o ? (cardById(e.m.o)?.searchKeywords || []).filter(k => k.length <= 30).join(" ") : ""} ${e.ev.title} ${e.ev.organizer}`.toLowerCase();
    const base = allEntries.filter(e => evOk(e.ev) && (!kw || entryText(e).includes(kw)));
    const entries = oshiFilter ? base.filter(e => (e.m.o || e.m.on) === oshiFilter) : base;
    const evIds = new Set(entries.map(e => e.ev.id));
    const events = data.events.filter(ev => evOk(ev) && (evIds.has(ev.id) || (!kw && !oshiFilter && ev.results.length === 0)));
    return { base, events, entries };
  }, [data, allEntries, tiers, period, minPlayers, q, oshiFilter]);

  const deckEntry = useMemo(() => deckCode && allEntries.find(e => e.m.d === deckCode), [deckCode, allEntries]);

  const toggleTier = t => setTiers(p => p.includes(t) ? (p.length > 1 ? p.filter(x => x !== t) : p) : [...p, t]);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: C.bg, color: C.text, overflowY: "auto" }}>
      {/* 標題列 */}
      <div style={{ position: "sticky", top: 0, zIndex: 2, background: `${C.bg}f2`, backdropFilter: "blur(6px)",
        borderBottom: `1px solid ${C.border}`, padding: "12px 20px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <button style={btn()} onClick={onClose}>← 回到組牌</button>
        <div>
          <div style={{ fontSize: 20, fontWeight: 800 }}>🏆 大賽牌組</div>
          <div style={{ fontSize: 11, color: C.sub }}>
            日本官方賽事入賞牌組・資料來源：ブシナビ／Deck Log{data && `・更新於 ${fmtDate(data.updated)}`}
          </div>
        </div>
        <div style={{ flex: 1 }} />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜尋推し、玩家、店家…"
          style={{ fontSize: 13, padding: "7px 14px", borderRadius: 20, border: `1px solid ${C.border2}`,
            background: C.panel, color: C.text, width: 220, outline: "none", fontFamily: "inherit" }} />
      </div>

      <div style={{ maxWidth: 1280, margin: "0 auto", padding: "16px 16px 60px" }}>
        {error && (
          <div style={{ textAlign: "center", padding: 60, color: C.sub }}>
            大賽資料讀取失敗，請檢查網路後 <span style={{ ...chip(true), display: "inline-block" }} onClick={load}>重試</span>
          </div>
        )}
        {!data && !error && <div style={{ textAlign: "center", padding: 60, color: C.sub }}>讀取大賽資料中…</div>}

        {data && <>
          {/* 篩選 */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
            {Object.entries(TIERS).map(([k, t]) => (
              <span key={k} style={chip(tiers.includes(k), t.color)} title={t.desc} onClick={() => toggleTier(k)}>{t.label}・{t.name}</span>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
            {PERIODS.map(p => <span key={p.v} style={chip(period === p.v)} onClick={() => setPeriod(p.v)}>{p.label}</span>)}
            <span style={{ width: 1, height: 18, background: C.border2 }} />
            {SIZES.map(s => <span key={s.v} style={chip(minPlayers === s.v)} onClick={() => setMinPlayers(s.v)}>{s.label}</span>)}
          </div>

          <UsageChart entries={filtered.base} oshiFilter={oshiFilter} setOshiFilter={setOshiFilter} />

          {/* 分頁 */}
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
            <span style={chip(tab === "events")} onClick={() => setTab("events")}>依賽事（{filtered.events.length}）</span>
            <span style={chip(tab === "decks")} onClick={() => setTab("decks")}>依牌組（{filtered.entries.length}）</span>
            {oshiFilter && (
              <span style={chip(true, C.gold)} onClick={() => setOshiFilter(null)}>
                推し：{allEntries.find(e => (e.m.o || e.m.on) === oshiFilter)?.m.o ? zhName(oshiFilter) : oshiFilter} ✕
              </span>
            )}
          </div>

          {tab === "events" && filtered.events.slice(0, limit).map(ev => {
            const open = openEvent === ev.id || !!oshiFilter || !!q.trim();
            const entries = filtered.entries.filter(e => e.ev.id === ev.id);
            return (
              <div key={ev.id} style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, marginBottom: 10 }}>
                <div onClick={() => setOpenEvent(openEvent === ev.id ? null : ev.id)}
                  style={{ display: "flex", gap: 10, alignItems: "center", padding: "12px 14px", cursor: "pointer", flexWrap: "wrap" }}>
                  <span style={{ color: C.sub, fontSize: 13, width: 82, fontVariantNumeric: "tabular-nums" }}>{fmtDate(ev.date)}</span>
                  <TierBadge tier={ev.tier} />
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{ev.title}</div>
                    <div style={{ fontSize: 12, color: C.sub }}>
                      {ev.organizer}{ev.pref ? `・${PREF[ev.pref]}` : ""}
                      {ev.teamSize > 1 && <span style={{ color: "#5dbf94" }}>・{ev.teamSize} 人隊伍賽</span>}
                    </div>
                  </div>
                  <span style={{ fontSize: 13, color: C.text }}>👥 {ev.players} 人</span>
                  <span style={{ color: C.sub }}>{open ? "▾" : "▸"}</span>
                </div>
                {open && (
                  <div style={{ display: "grid", gap: 6, padding: "0 14px 14px" }}>
                    {entries.length === 0 && <div style={{ fontSize: 13, color: C.sub }}>主辦單位尚未公布名次。</div>}
                    {entries.map((e, i) => <EntryRow key={i} e={e} onOpen={e2 => onOpenDeck(e2.m.d)} />)}
                  </div>
                )}
              </div>
            );
          })}

          {tab === "decks" && (
            <div style={{ display: "grid", gap: 6 }}>
              {filtered.entries.slice(0, limit).map((e, i) => <EntryRow key={i} e={e} showEvent onOpen={e2 => onOpenDeck(e2.m.d)} />)}
            </div>
          )}

          {(tab === "events" ? filtered.events.length : filtered.entries.length) > limit && (
            <div style={{ textAlign: "center", marginTop: 14 }}>
              <span style={chip(false)} onClick={() => setLimit(limit + 30)}>載入更多</span>
            </div>
          )}
          {(tab === "events" ? filtered.events.length : filtered.entries.length) === 0 && (
            <div style={{ textAlign: "center", padding: 40, color: C.sub }}>沒有符合條件的資料，試著放寬篩選條件。</div>
          )}
        </>}
      </div>

      {deckEntry && <DeckModal entry={deckEntry} onClose={onCloseDeck} onImport={onImport} />}
    </div>
  );
}
