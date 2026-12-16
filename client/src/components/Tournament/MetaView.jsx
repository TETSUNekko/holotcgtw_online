// 環境分析：用大賽入賞牌組統計各推し的使用率、核心卡、彈性卡（統計邏輯在 metaStats.js）
import React, { useEffect, useMemo, useState } from "react";
import { track } from "../../utils/track";
import { C, chip, btn, rankLabel, rankColor, CardThumb, TierBadge } from "./tourUi";
import { loadIndex, loadMonth, zhName, cardLabel, cardById, fmtDate } from "./tournamentData";
import { buildMeta, cardStats, TIER_CORE, TIER_COMMON } from "./metaStats";

const PERIODS = [{ v: 30, label: "近 1 個月" }, { v: 60, label: "近 2 個月" }, { v: 90, label: "近 3 個月" }];
const SIZES = [{ v: 16, label: "16 人以上賽事" }, { v: 32, label: "32 人以上賽事" }];
const MIN_SAMPLE = 10;
const GAME_COLOR = { white: "#e2e8f0", green: "#22c55e", red: "#ef4444", blue: "#3b82f6", purple: "#a855f7", yellow: "#facc15", other: "#6b7280" };
const COLOR_ZH = { white: "白", green: "綠", red: "紅", blue: "藍", purple: "紫", yellow: "黃", other: "其他" };
const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const colorOf = id => cardById(id)?.color?.[0] || null;

function monthsBetween(fromTs, toTs) {
  const out = [];
  const d = new Date(fromTs); d.setUTCDate(1);
  while (d.getTime() <= toTs) { out.push(d.toISOString().slice(0, 7)); d.setUTCMonth(d.getUTCMonth() + 1); }
  return out;
}

// ── 資料僅供參考 ─────────────────────────────────────────
function Disclaimer() {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ border: "1px solid #a8862a66", background: "#2e261433", borderRadius: 10, padding: "10px 14px", marginBottom: 16, fontSize: 13, color: "#e8d9a8", lineHeight: 1.7 }}>
      ⚠️ <b>資料僅供參考。</b>統計自日本官方賽事的入賞牌組（ブシナビ／Deck Log），反映的是日本當期環境，
      不代表台灣環境，也不代表「最強構築」。
      <span onClick={() => setOpen(!open)} style={{ color: C.accent, cursor: "pointer", marginLeft: 6, whiteSpace: "nowrap" }}>
        {open ? "收起統計方式 ▴" : "統計方式 ▾"}
      </span>
      {open && (
        <ul style={{ margin: "8px 0 0", paddingLeft: 20, color: "#cfc3a0" }}>
          <li>只計入參賽人數達門檻的賽事（預設 16 人以上），小型比賽的名次參考價值較低。</li>
          <li>使用率 = 該推し的入賞次數 ÷ 全部入賞次數；「冠軍」為第 1 名次數。</li>
          <li>卡片統計以 Deck Log 牌組代碼去重：同一副牌連續參加多場只算一次，避免單一玩家影響結果。</li>
          <li>獨立牌組少於 {MIN_SAMPLE} 副的推し，樣本太少，不提供卡片統計。</li>
          <li>卡片依卡號合併（SR、異圖等不同版本算同一張）。</li>
          <li>分級：核心 ≥ {pct(TIER_CORE, 0)}、常用 ≥ {pct(TIER_COMMON, 0)}、彈性＝其餘有人採用的卡。</li>
                  </ul>
      )}
    </div>
  );
}

function Trend({ a }) {
  if (a.prevShare == null) return null;
  const d = a.share - a.prevShare;
  if (Math.abs(d) < 0.005) return <span style={{ color: C.sub, fontSize: 12 }}>─ 持平</span>;
  return <span style={{ color: d > 0 ? "#4ade80" : "#f87171", fontSize: 12 }}>{d > 0 ? "▲" : "▼"} {(Math.abs(d) * 100).toFixed(1)}</span>;
}

// ── 總覽：推し一覽 ───────────────────────────────────────
function Overview({ meta, onOpen }) {
  const main = meta.archetypes.filter(a => a.enough);
  const minor = meta.archetypes.filter(a => !a.enough);
  return (
    <>
      <div style={{ fontSize: 13, color: C.sub, marginBottom: 10 }}>
        共 {meta.events} 場賽事、{meta.total} 次入賞・點選推し看牌組分析・▲▼ 為與前一期相比的使用率變化（百分點）
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
        {main.map((a, i) => (
          <div key={a.oshi} onClick={() => onOpen(a.oshi)}
            style={{ display: "flex", gap: 12, padding: 12, borderRadius: 12, cursor: "pointer", background: C.panel, border: `1px solid ${C.border}`, transition: "border-color .15s, transform .15s" }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = C.accent; e.currentTarget.style.transform = "translateY(-2px)"; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.transform = "none"; }}>
            <CardThumb cardNumber={a.oshi} size={64} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, color: C.sub }}>#{i + 1}</div>
              <div style={{ fontWeight: 700, fontSize: 15.5, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{zhName(a.oshi)}</div>
              <div style={{ fontSize: 11.5, color: C.sub, marginBottom: 6 }}>{a.oshi}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: 20, fontWeight: 800, color: C.text, fontVariantNumeric: "tabular-nums" }}>{pct(a.share)}</span>
                <Trend a={a} />
              </div>
              <div style={{ fontSize: 12, color: C.sub, marginTop: 2 }}>
                入賞 {a.n} 次{a.wins > 0 && <span style={{ color: C.gold }}>・🏆 {a.wins}</span>}・{a.uniqueDecks} 副牌組
              </div>
            </div>
          </div>
        ))}
      </div>
      {minor.length > 0 && (
        <div style={{ marginTop: 18, fontSize: 13, color: C.sub, lineHeight: 1.9 }}>
          <div style={{ marginBottom: 4 }}>樣本不足（少於 {MIN_SAMPLE} 副牌組），只列出使用率：</div>
          {minor.map(a => (
            <span key={a.oshi} style={{ display: "inline-block", marginRight: 14, whiteSpace: "nowrap" }}>
              {zhName(a.oshi)} <span style={{ fontSize: 11, color: "#6f6285" }}>{a.oshi}</span> <span style={{ color: C.text }}>{pct(a.share)}</span>（{a.n}）
            </span>
          ))}
        </div>
      )}
    </>
  );
}

function CardTile({ c }) {
  return (
    <div title={`${cardLabel(c.num)} ${c.num}\n採用率 ${pct(c.rate)}（${c.decks} 副）\n平均 ${c.avg.toFixed(1)} 張・最多人放 ${c.mode} 張`}
      style={{ width: 110, display: "flex", flexDirection: "column", gap: 4 }}>
      <CardThumb cardNumber={c.num} img={c.img} size={110} />
      <div style={{ height: 5, background: C.panel2, borderRadius: 3, overflow: "hidden" }}>
        <div style={{ width: pct(c.rate), height: "100%", background: "#8b5cf6", borderRadius: 3 }} />
      </div>
      <div style={{ fontSize: 12, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{cardLabel(c.num)}</div>
      <div style={{ fontSize: 11.5, color: C.sub, lineHeight: 1.4, fontVariantNumeric: "tabular-nums" }}>
        採用 <b style={{ color: C.text }}>{pct(c.rate, 0)}</b><br />平均 {c.avg.toFixed(1)} 張
      </div>
    </div>
  );
}

function CardGroup({ title, desc, list }) {
  if (!list.length) return null;
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ marginBottom: 8 }}>
        <span style={{ fontWeight: 700, color: C.text, fontSize: 15 }}>{title}</span>
        <span style={{ fontSize: 12, color: C.sub, marginLeft: 8 }}>{desc}・{list.length} 種</span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>{list.map(c => <CardTile key={c.num} c={c} />)}</div>
    </div>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 14px", minWidth: 110 }}>
      <div style={{ fontSize: 12, color: C.sub }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: C.text, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {sub && <div style={{ fontSize: 11.5, color: C.sub }}>{sub}</div>}
    </div>
  );
}

// ── 單一推し分析 ─────────────────────────────────────────
function Detail({ a, decks, rank, onOpenDeck }) {
  const s = useMemo(() => a.enough ? cardStats(a, decks, colorOf) : null, [a, decks]);
  const recent = useMemo(() => [...a.entries].filter(e => e.rank <= 2 && e.m.d)
    .sort((x, y) => y.ev.date.localeCompare(x.ev.date) || x.rank - y.rank).slice(0, 8), [a]);

  return (
    <div>
      <div style={{ display: "flex", gap: 18, alignItems: "flex-start", flexWrap: "wrap", marginBottom: 18 }}>
        <CardThumb cardNumber={a.oshi} size={120} />
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 13, color: C.sub }}>使用率第 {rank} 名・{a.oshi}</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: C.text, marginBottom: 12 }}>{zhName(a.oshi)}</div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Stat label="使用率" value={pct(a.share)} sub={a.prevShare != null ? <>前一期 {pct(a.prevShare)} <Trend a={a} /></> : null} />
            <Stat label="入賞次數" value={a.n} sub={`前 2 名 ${a.top2} 次`} />
            <Stat label="🏆 冠軍" value={a.wins} sub={`冠軍率 ${pct(a.wins / a.n, 0)}`} />
            <Stat label="獨立牌組" value={a.uniqueDecks} sub="去除重複代碼後" />
          </div>
        </div>
      </div>


      {!s ? (
        <div style={{ padding: 24, textAlign: "center", color: C.sub, background: C.panel, borderRadius: 12 }}>
          這段期間只有 {a.uniqueDecks} 副牌組，樣本太少，不提供卡片統計。可以把期間拉長再看看。
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 18 }}>
            <div style={{ flex: "1 1 100%", background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 16px" }}>
              <div style={{ fontWeight: 700, color: C.text, marginBottom: 10 }}>吶喊牌組顏色 <span style={{ fontSize: 12, color: C.sub, fontWeight: 400 }}>平均張數</span></div>
              <div style={{ display: "flex", gap: 2, height: 16, borderRadius: 4, overflow: "hidden", marginBottom: 8 }}>
                {s.cheer.map(c => <div key={c.color} title={`${COLOR_ZH[c.color] || c.color} ${c.avg.toFixed(1)} 張`} style={{ width: pct(c.share), background: GAME_COLOR[c.color] || GAME_COLOR.other }} />)}
              </div>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 13, color: C.text }}>
                {s.cheer.map(c => (
                  <span key={c.color} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <span style={{ width: 10, height: 10, borderRadius: "50%", background: GAME_COLOR[c.color] || GAME_COLOR.other }} />
                    {COLOR_ZH[c.color] || c.color} {c.avg.toFixed(1)} 張
                  </span>
                ))}
              </div>
            </div>
          </div>

          <CardGroup title="核心卡" desc={`${pct(TIER_CORE, 0)} 以上的牌組都有放`} list={s.core} />
          <CardGroup title="常用卡" desc={`${pct(TIER_COMMON, 0)}～${pct(TIER_CORE, 0)} 的牌組有放`} list={s.common} />
          <CardGroup title="彈性卡" desc={`不到 ${pct(TIER_COMMON, 0)} 的牌組有放，依構築取捨`} list={s.flex} />
        </>
      )}

      {recent.length > 0 && (
        <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 16px" }}>
          <div style={{ fontWeight: 700, color: C.text, marginBottom: 10 }}>近期冠亞軍牌組</div>
          <div style={{ display: "grid", gap: 6 }}>{recent.map((e, i) => <RecentRow key={i} e={e} onOpenDeck={onOpenDeck} />)}</div>
        </div>
      )}
    </div>
  );
}

function RecentRow({ e, onOpenDeck }) {
  return (
    <div onClick={() => onOpenDeck(e.m.d)} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 10px", borderRadius: 8, cursor: "pointer", background: C.panel2 }}
      onMouseEnter={ev => ev.currentTarget.style.background = "#2f2547"} onMouseLeave={ev => ev.currentTarget.style.background = C.panel2}>
      <span style={{ fontWeight: 700, color: rankColor(e.rank), minWidth: 52, flexShrink: 0, whiteSpace: "nowrap" }}>{rankLabel(e.rank)}</span>
      <TierBadge tier={e.ev.tier} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{e.ev.title}</div>
        <div style={{ fontSize: 11.5, color: C.sub }}>{fmtDate(e.ev.date)}・{e.ev.players} 人・{e.m.n}</div>
      </div>
      <span style={{ color: C.accent, fontSize: 12, whiteSpace: "nowrap" }}>看牌組 ›</span>
    </div>
  );
}

// ── 主畫面 ───────────────────────────────────────────────
export default function MetaView({ oshi, onOpenOshi, onBack, onOpenDeck, onHome, left = 0 }) {
  const [index, setIndex] = useState(null);
  const [decks, setDecks] = useState(null);
  const [error, setError] = useState(false);
  const [days, setDays] = useState(30);
  const [minPlayers, setMinPlayers] = useState(16);

  useEffect(() => { loadIndex().then(setIndex).catch(() => setError(true)); }, []);

  // 依期間載入需要的月份牌組
  const now = useMemo(() => index ? Math.max(Date.now(), ...index.events.slice(0, 1).map(e => new Date(e.date).getTime())) : Date.now(), [index]);
  useEffect(() => {
    if (!index) return;
    setDecks(null);
    const months = monthsBetween(now - days * 86400000, now);
    Promise.all(months.map(loadMonth)).then(list => setDecks(Object.assign({}, ...list))).catch(() => setError(true));
  }, [index, days, now]);

  const entries = useMemo(() => (index?.events || []).flatMap(ev => ev.results.flatMap(r => r.members.map(m => ({ ev, rank: r.rank, m })))), [index]);
  const meta = useMemo(() => decks && buildMeta({ entries, decks, now, days, minPlayers, minSample: MIN_SAMPLE }), [entries, decks, now, days, minPlayers]);
  const arch = oshi && meta?.archetypes.find(a => a.oshi === oshi);
  const rank = arch ? meta.archetypes.indexOf(arch) + 1 : 0;

  useEffect(() => { if (oshi) track("meta_oshi", { value: oshi }); }, [oshi]);
  useEffect(() => { document.querySelector("#meta-scroll")?.scrollTo(0, 0); }, [oshi]);

  return (
    <div id="meta-scroll" style={{ position: "fixed", top: 0, right: 0, bottom: 0, left, zIndex: 10000, background: C.bg, color: C.text, overflowY: "auto" }}>
      <div style={{ position: "sticky", top: 0, zIndex: 2, background: `${C.bg}f2`, backdropFilter: "blur(6px)",
        borderBottom: `1px solid ${C.border}`, padding: "12px 20px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        {onHome && !oshi && <button style={btn()} onClick={onHome}>← 回到組牌</button>}
        {oshi && <button style={btn()} onClick={onBack}>← 全部推し</button>}
        <div>
          <div style={{ fontSize: 20, fontWeight: 800 }}>📊 環境分析</div>
          <div style={{ fontSize: 12, color: C.sub }}>日本官方賽事入賞牌組統計・資料來源：ブシナビ / Deck Log{index && `・更新於 ${fmtDate(index.updated)}`}</div>
        </div>
      </div>

      <div style={{ maxWidth: 1280, margin: "0 auto", padding: "16px 16px 60px" }}>
        <Disclaimer />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16, alignItems: "center" }}>
          {PERIODS.map(p => <span key={p.v} style={chip(days === p.v)} onClick={() => setDays(p.v)}>{p.label}</span>)}
          <span style={{ width: 1, height: 20, background: C.border2, margin: "0 4px" }} />
          {SIZES.map(p => <span key={p.v} style={chip(minPlayers === p.v)} onClick={() => setMinPlayers(p.v)}>{p.label}</span>)}
        </div>

        {error && <div style={{ padding: 40, textAlign: "center", color: C.sub }}>資料讀取失敗，請稍後再試。</div>}
        {!error && !meta && <div style={{ padding: 40, textAlign: "center", color: C.sub }}>統計中…</div>}
        {meta && !oshi && <Overview meta={meta} onOpen={onOpenOshi} />}
        {meta && oshi && (arch
          ? <Detail a={arch} decks={decks} rank={rank} onOpenDeck={onOpenDeck} />
          : <div style={{ padding: 40, textAlign: "center", color: C.sub }}>這段期間沒有 {zhName(oshi)} 的入賞紀錄，可以把期間拉長或降低賽事規模門檻。</div>)}
      </div>
    </div>
  );
}
