// 環境分析：用大賽入賞牌組統計各推し的使用率、核心卡、彈性卡（統計邏輯在 metaStats.js）
import React, { useEffect, useMemo, useState } from "react";
import { track } from "../../utils/track";
import { C, btn, Segmented, rankLabel, rankColor, CardThumb, TierBadge } from "./tourUi";
import { loadIndex, loadMonth, zhName, cardLabel, cardById, fmtDate } from "./tournamentData";
import { buildMeta, cardStats, TIER_CORE, TIER_COMMON, TITLE_AVG, TITLE_MIN, META_DEFAULTS, metaNow, monthsBetween, toEntries, isLimited, limitedCups } from "./metaStats";

const PERIODS = [{ v: 30, label: "1 個月" }, { v: 60, label: "2 個月" }, { v: 90, label: "3 個月" }];
const SIZES = [{ v: 16, label: "16 人以上" }, { v: 32, label: "32 人以上" }];
const SORTS = [{ v: "share", label: "使用率" }, { v: "title", label: "奪冠率" }];
const MIN_SAMPLE = META_DEFAULTS.minSample;
const GAME_COLOR = { white: "#e2e8f0", green: "#22c55e", red: "#ef4444", blue: "#3b82f6", purple: "#a855f7", yellow: "#facc15", other: "#6b7280" };
const COLOR_ZH = { white: "白", green: "綠", red: "紅", blue: "藍", purple: "紫", yellow: "黃", other: "其他" };
const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const colorOf = id => cardById(id)?.color?.[0] || null;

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
          <li>「一般環境」是可以使用所有卡的標準賽；「卡墊賽」（セレクションカップ）只能用指定商品的卡，環境不同，所以每一屆分開統計。</li>
          <li>只計入參賽人數達門檻的賽事（預設 16 人以上），小型比賽的名次參考價值較低。</li>
          <li>使用率 = 該推し的入賞次數 ÷ 全部入賞次數；「冠軍」為第 1 名次數。</li>
          <li>奪冠率 = 進入前 8 名後拿到冠軍的比例，平均為 {pct(TITLE_AVG)}。只算個人賽且不分組的賽事；進前 8 少於 {TITLE_MIN} 次不顯示。</li>
          <li>「高於／低於平均」代表差距在統計上夠明顯（95% 信賴區間不含平均值）；標示「接近平均」的，差距可能只是運氣。奪冠率不是對戰勝率。</li>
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

const LEVEL = {
  high: { label: "高於平均", color: "#4ade80" },
  avg: { label: "接近平均", color: C.sub },
  low: { label: "低於平均", color: "#f87171" },
};

// 卡片上的一個指標：標題、數字、補充、長條（mark＝平均線的位置）
function Metric({ label, value, note, noteColor = C.sub, fill, color, mark, title }) {
  return (
    <div title={title} style={{ minWidth: 0 }}>
      <div style={{ fontSize: 11.5, color: C.sub }}>{label}</div>
      <div style={{ fontSize: value ? 19 : 13, lineHeight: "26px", fontWeight: value ? 800 : 400, color: value ? C.text : "#7d7092", fontVariantNumeric: "tabular-nums" }}>{value || "樣本不足"}</div>
      <div style={{ position: "relative", height: 4, borderRadius: 2, background: "#ffffff14", margin: "3px 0 4px" }}>
        {value && <div style={{ width: `${Math.min(100, fill * 100)}%`, height: "100%", borderRadius: 2, background: color }} />}
        {value && mark != null && <div style={{ position: "absolute", left: `${mark * 100}%`, top: -2, width: 2, height: 8, background: C.gold }} />}
      </div>
      <div style={{ fontSize: 11.5, minHeight: 17, color: noteColor, whiteSpace: "nowrap" }}>{note}</div>
    </div>
  );
}

const RANK_BG = { 1: "#f4c842", 2: "#cfd6e4", 3: "#d79a6b" };

function OshiCard({ a, maxShare, onOpen }) {
  const color = GAME_COLOR[colorOf(a.oshi)] || GAME_COLOR.other;
  const T = a.title, L = T.enough ? LEVEL[T.level] : null;
  return (
    <button className="meta-card" style={{ "--c": color }} onClick={() => onOpen(a.oshi)}>
      <div style={{ position: "relative", flexShrink: 0, alignSelf: "flex-start" }}>
        <CardThumb cardNumber={a.oshi} size={76} />
        <span title={`使用率第 ${a.shareRank} 名`} style={{ position: "absolute", top: -6, left: -6, minWidth: 24, height: 24, padding: "0 6px", borderRadius: 12,
          display: "grid", placeItems: "center", fontSize: 12.5, fontWeight: 800, boxShadow: "0 2px 6px #0009",
          background: RANK_BG[a.shareRank] || "#3a2f55", color: RANK_BG[a.shareRank] ? "#1a1625" : C.text }}>{a.shareRank}</span>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 15.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{zhName(a.oshi)}</div>
        <div style={{ fontSize: 11.5, color: C.sub, marginBottom: 6 }}>{a.oshi}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <Metric label="使用率" value={pct(a.share)} note={<Trend a={a} />} fill={a.share / maxShare} color={color} />
          <Metric label="奪冠率" value={T.enough ? pct(T.rate) : null} note={L ? L.label : `進前 8 僅 ${T.n} 次`} noteColor={L ? L.color : "#7d7092"}
            fill={T.rate / 0.25} mark={TITLE_AVG / 0.25} color={T.level === "avg" ? "#8f82a8" : L?.color}
            title={T.enough ? `進前 8 名 ${T.n} 次，奪冠 ${T.wins} 次\n可能範圍 ${pct(T.lo, 0)}～${pct(T.hi, 0)}・平均 ${pct(TITLE_AVG)}` : undefined} />
        </div>
        <div style={{ fontSize: 11.5, color: C.sub, marginTop: 4 }}>
          入賞 {a.n} 次{a.wins > 0 && <span style={{ color: C.gold }}>・🏆 {a.wins}</span>}・{a.uniqueDecks} 副牌組
        </div>
      </div>
    </button>
  );
}

// ── 總覽：推し一覽 ───────────────────────────────────────
function Overview({ meta, onOpen, cup, sort, setSort }) {
  const ranked = meta.archetypes.filter(a => a.enough).map((a, i) => ({ ...a, shareRank: i + 1 }));
  const minor = meta.archetypes.filter(a => !a.enough);
  const maxShare = ranked[0]?.share || 1;
  // 依奪冠率排序時，樣本不足的排在最後
  const main = sort === "share" ? ranked
    : [...ranked].sort((x, y) => (y.title.enough - x.title.enough) || (y.title.rate || 0) - (x.title.rate || 0) || y.n - x.n);
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px 16px", marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 14, color: C.text }}><b>{meta.events}</b> 場賽事・<b>{meta.total.toLocaleString()}</b> 次入賞</div>
          <div style={{ fontSize: 12, color: C.sub }}>{!cup && "▲▼ 與前一期相比（百分點）・"}<span style={{ color: C.gold }}>┃</span>平均奪冠率 {pct(TITLE_AVG)}</div>
        </div>
        <Segmented label="排序" options={SORTS} value={sort} onChange={setSort} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 290px), 1fr))", gap: 12 }}>
        {main.map(a => <OshiCard key={a.oshi} a={a} maxShare={maxShare} onOpen={onOpen} />)}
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
            <Stat label="🏆 冠軍" value={a.wins} sub="包含分組賽" />
            <Stat label="奪冠率" value={a.title.enough ? pct(a.title.rate) : "樣本不足"}
              sub={a.title.enough
                ? <>前 8 名 {a.title.n} 次中奪冠 {a.title.wins} 次<br /><span style={{ color: LEVEL[a.title.level].color }}>{LEVEL[a.title.level].label}</span>（平均 {pct(TITLE_AVG)}，可能範圍 {pct(a.title.lo, 0)}～{pct(a.title.hi, 0)}）</>
                : `進前 8 名只有 ${a.title.n} 次，至少要 ${TITLE_MIN} 次`} />
            <Stat label="獨立牌組" value={a.uniqueDecks} sub="去除重複代碼後" />
          </div>
        </div>
      </div>


      {!s ? (
        <div style={{ padding: 24, textAlign: "center", color: C.sub, background: C.panel, borderRadius: 12 }}>
          目前的條件只有 {a.uniqueDecks} 副牌組，樣本太少，不提供卡片統計。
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
  const [env, setEnv] = useState("std"); // "std"＝一般環境、"cup"＝卡墊賽
  const [cupId, setCupId] = useState(null); // 哪一屆卡墊賽，預設最新一屆
  const [sort, setSort] = useState("share");
  const [days, setDays] = useState(META_DEFAULTS.days);
  const [minPlayers, setMinPlayers] = useState(META_DEFAULTS.minPlayers);

  useEffect(() => { loadIndex().then(setIndex).catch(() => setError(true)); }, []);

  const cups = useMemo(() => index ? limitedCups(index.events) : [], [index]);
  const cup = useMemo(() => env === "cup" ? cups.find(c => c.id === cupId) || cups[0] || null : null, [cups, env, cupId]);

  // 依期間載入需要的月份牌組
  const now = useMemo(() => index ? metaNow(index.events) : Date.now(), [index]);
  useEffect(() => {
    if (!index) return;
    setDecks(null);
    let stale = false; // 快速切換時，忽略比較晚回來的舊請求
    const months = cup ? monthsBetween(cup.from, cup.to) : monthsBetween(now - days * 86400000, now);
    Promise.all(months.map(loadMonth)).then(list => { if (!stale) setDecks(Object.assign({}, ...list)); }).catch(() => { if (!stale) setError(true); });
    return () => { stale = true; };
  }, [index, days, now, cup]);

  const entries = useMemo(() => toEntries((index?.events || []).filter(ev => cup ? cup.ids.has(ev.id) : !isLimited(ev))), [index, cup]);
  const meta = useMemo(() => decks && buildMeta({ entries, decks, now, minPlayers, minSample: MIN_SAMPLE,
    // 卡墊賽看整屆，沒有「前一期」可比
    days: cup ? (now - cup.from) / 86400000 + 1 : days }), [entries, decks, now, days, minPlayers, cup]);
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
        <div className="meta-toolbar">
          {cups.length > 0 && (
            <div className="meta-tabs" role="group" aria-label="環境">
              {[["std", "一般環境", "所有卡都能用"], ["cup", "卡墊賽", "只能用指定商品的卡"]].map(([v, name, desc]) => (
                <button key={v} aria-pressed={env === v} onClick={() => setEnv(v)}><b>{name}</b><span>{desc}</span></button>
              ))}
            </div>
          )}
          <div className="meta-filters">
            {cup
              ? <Segmented label="屆次" options={cups.map(c => ({ v: c.id, label: c.label.replace("卡墊賽 ", "") }))} value={cup.id} onChange={setCupId}
                  title={`${fmtDate(cup.from)}～${fmtDate(cup.to)}`} />
              : <Segmented label="最近" options={PERIODS} value={days} onChange={setDays} />}
            <Segmented label="賽事規模" options={SIZES} value={minPlayers} onChange={setMinPlayers} />
          </div>
        </div>

        {error && <div style={{ padding: 40, textAlign: "center", color: C.sub }}>資料讀取失敗，請稍後再試。</div>}
        {!error && !meta && <div style={{ padding: 40, textAlign: "center", color: C.sub }}>統計中…</div>}
        {meta && !oshi && <Overview meta={meta} onOpen={onOpenOshi} cup={cup} sort={sort} setSort={setSort} />}
        {meta && !oshi && !cup && (
          <div style={{ marginTop: 18, fontSize: 12, color: C.sub }}>
            想分享某位主推的數據，可以用<a href={`${import.meta.env.BASE_URL}oshi/`} target="_blank" rel="noopener noreferrer" style={{ color: C.accent }}>依主推整理的頁面</a>。
          </div>
        )}
        {meta && oshi && (arch
          ? <Detail a={arch} decks={decks} rank={rank} onOpenDeck={onOpenDeck} />
          : <div style={{ padding: 40, textAlign: "center", color: C.sub }}>{cup ? cup.label : "這段期間"}沒有 {zhName(oshi)} 的入賞紀錄，可以{cup ? "切換環境" : "把期間拉長"}或降低賽事規模門檻。</div>)}
      </div>
    </div>
  );
}
