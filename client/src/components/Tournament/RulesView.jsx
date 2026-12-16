// 規則 Q&A：官方 Q&A（日文原文＋Claude 中文翻譯，可切換）。資料由 fetch-qa.cjs 產生（tournament-data/qa.json），譯文來自 qa-zh.json
import React, { useEffect, useMemo, useState } from "react";
import { track } from "../../utils/track";
import { C, chip, btn, CardThumb } from "./tourUi";
import { TOURNAMENT_BASE, cardLabel, cardById, keyFor } from "./tournamentData";
import { webpUrlFromKey } from "../../utils/imageIndex";
import ZoomModal from "../DeckBuilder/ZoomModal";
import { cardSets } from "../cardsConfig";

const OFFICIAL = "https://hololive-official-cardgame.com";
const DOCS = [
  { label: "規則書・綜合規則", ja: "ルールブック・総合ルール", href: `${OFFICIAL}/rules/` },
  { label: "牌組構築規則", ja: "デッキ構築ルール", href: `${OFFICIAL}/rules/deck-building-rule/` },
  { label: "勘誤", ja: "エラッタ", href: `${OFFICIAL}/rules/errata/` },
  { label: "違規處理", ja: "ペナルティ", href: `${OFFICIAL}/rules/penalty/` },
  { label: "玩家指南", ja: "プレイヤーズガイド", href: `${OFFICIAL}/rules/playersguide/` },
];
const CATS = [
  { v: "all", label: "全部" },
  { v: "ゲームの準備", label: "遊戲準備" },
  { v: "ゲームの進行", label: "遊戲進行" },
  { v: "ゲーム用語", label: "遊戲用語" },
  { v: "大会/イベント", label: "大會・活動" },
  { v: "カード", label: "卡片相關" },
];
const CAT_ZH = Object.fromEntries(CATS.map(c => [c.v, c.label]));

// 中文術語 → 官方日文用語（只用來輔助搜尋，Q&A 內文仍是日文原文）
const GLOSSARY = [
  ["聲援", ["エール"]], ["吶喊", ["エール"]], ["藝能", ["アーツ"]], ["存檔", ["アーカイブ"]],
  ["特殊傷害", ["特殊ダメージ"]], ["傷害", ["ダメージ"]], ["聯動", ["コラボ"]], ["後備", ["バック"]],
  ["中心", ["センター"]], ["開花", ["ブルーム", "Bloom"]], ["綻放", ["ブルーム", "Bloom"]], ["擊倒", ["ダウン"]],
  ["生命", ["ライフ"]], ["休息", ["お休み"]], ["成員", ["ホロメン"]], ["主推", ["推し"]], ["手牌", ["手札"]],
  ["牌組", ["デッキ"]], ["舞台", ["ステージ"]], ["支援", ["サポート"]], ["道具", ["ツール"]], ["吉祥物", ["マスコット"]],
  ["粉絲", ["ファン"]], ["活動", ["イベント"]], ["抽牌", ["引く", "ドロー"]], ["交棒", ["バトンタッチ"]],
  ["表演", ["パフォーマンス"]], ["重抽", ["引き直し"]], ["洗牌", ["シャッフル"]], ["能力", ["能力", "効果"]],
];

let qaCache = null;
const loadQA = () => (qaCache ||= fetch(TOURNAMENT_BASE + "qa.json")
  .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
  .catch(e => { qaCache = null; throw e; }));

// 名字 → 卡號（中／日／英文名都可以，例「琪亞拉」→ hBP01-065…）
const nameIndex = (() => {
  const m = [];
  for (const c of cardSets.flat()) {
    const names = [c.name, ...(c.searchKeywords || []).filter(k => k.length <= 30)].filter(Boolean).join(" ").toLowerCase();
    m.push([c.id, names]);
  }
  return m;
})();

function buildMatcher(raw) {
  const kw = raw.trim().toLowerCase();
  if (!kw) return null;
  const qNo = kw.match(/^q?(\d{1,4})$/);
  const cardNo = kw.match(/^h[a-z]+\d*-\d{3}$/) ? kw.toUpperCase().replace(/^H/, "h") : null;
  const terms = [kw, ...GLOSSARY.filter(([zh]) => kw.includes(zh)).flatMap(([, jp]) => jp.map(j => j.toLowerCase()))];
  const ids = kw.length >= 2 && !cardNo ? new Set(nameIndex.filter(([, n]) => n.includes(kw)).map(([id]) => id)) : new Set();
  return it => {
    if (qNo && it.no === Number(qNo[1])) return true;
    if (cardNo) return it.cards.some(c => c.toLowerCase() === kw);
    const text = `${it.q}\n${it.a}\n${it.zh?.q || ""}\n${it.zh?.a || ""}`.toLowerCase();
    return terms.some(t => text.includes(t)) || it.cards.some(c => ids.has(c));
  };
}

function QAItem({ it, lang, onZoom }) {
  const [peek, setPeek] = useState(false); // 單條切換看另一種語言
  const hasZh = !!it.zh;
  const showZh = hasZh && ((lang === "zh") !== peek);
  const q = showZh ? it.zh.q : it.q;
  const a = showZh ? it.zh.a : it.a;
  const tag = (txt, color) => <span style={{ fontSize: 11, padding: "1px 8px", borderRadius: 10, border: `1px solid ${color}66`, color }}>{txt}</span>;
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 16px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
        <span style={{ fontWeight: 800, color: C.accent }}>Q{it.no}</span>
        <span style={{ fontSize: 12, color: C.sub }}>{it.date}</span>
        {tag(CAT_ZH[it.cat] || it.cat, C.sub)}
        {lang === "zh" && !hasZh && tag(it.zhStale ? "官方原文已更新，譯文待更新" : "尚未翻譯", "#f0a070")}
        <span style={{ marginLeft: "auto", display: "flex", gap: 12, alignItems: "center" }}>
          {hasZh && (
            <span onClick={() => setPeek(!peek)} style={{ fontSize: 12, color: C.accent, cursor: "pointer", userSelect: "none" }}>
              {showZh ? "看日文原文" : "看中文翻譯"}
            </span>
          )}
          <a href={it.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: C.sub, textDecoration: "none" }}
            onMouseEnter={e => e.currentTarget.style.color = C.accent} onMouseLeave={e => e.currentTarget.style.color = C.sub}>官方頁面 ↗</a>
        </span>
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 8 }}>
        <span style={{ fontWeight: 800, color: "#f0739a", flexShrink: 0 }}>Q</span>
        <div style={{ color: C.text, lineHeight: 1.75, whiteSpace: "pre-wrap", fontSize: 14.5 }} lang={showZh ? "zh-TW" : "ja"}>{q}</div>
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <span style={{ fontWeight: 800, color: "#5ba3e0", flexShrink: 0 }}>A</span>
        <div style={{ color: "#d6cbe6", lineHeight: 1.75, whiteSpace: "pre-wrap", fontSize: 14.5 }} lang={showZh ? "zh-TW" : "ja"}>{a}</div>
      </div>
      {it.cards.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12, paddingTop: 10, borderTop: `1px solid ${C.border}` }}>
          {it.cards.map(id => (
            <div key={id} onClick={() => onZoom(it.cards, id)} title="看卡片詳細資料"
              style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 10px 4px 4px", borderRadius: 8, background: C.panel2, cursor: "zoom-in" }}
              onMouseEnter={e => e.currentTarget.style.background = "#2f2547"} onMouseLeave={e => e.currentTarget.style.background = C.panel2}>
              {cardById(id) ? <CardThumb cardNumber={id} size={30} /> : <div style={{ width: 30, height: 42 }} />}
              <div style={{ lineHeight: 1.3 }}>
                <div style={{ fontSize: 12.5, color: C.text }}>{cardById(id) ? cardLabel(id) : id}</div>
                <div style={{ fontSize: 11, color: C.sub }}>{id}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const LANG_KEY = "rulesLang";
export default function RulesView({ query = "", onQuery, onHome, left = 0 }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState(query);
  const [cat, setCat] = useState("all");
  const [limit, setLimit] = useState(30);
  const [lang, setLangState] = useState(() => localStorage.getItem(LANG_KEY) || "zh");
  const setLang = v => { setLangState(v); localStorage.setItem(LANG_KEY, v); track("rules_lang", { value: v }); };

  useEffect(() => { loadQA().then(setData).catch(() => setError(true)); }, []);
  useEffect(() => { setQ(query); }, [query]);
  useEffect(() => setLimit(30), [q, cat]);
  // 搜尋字停止輸入 0.8 秒後才記錄，避免每打一個字就送一次
  useEffect(() => { if (!q.trim()) return; const t = setTimeout(() => track("rules_search", { value: q.trim() }), 800); return () => clearTimeout(t); }, [q]);

  const list = useMemo(() => {
    if (!data) return [];
    const match = buildMatcher(q);
    return data.items.filter(it => (cat === "all" || it.cat === cat) && (!match || match(it)));
  }, [data, q, cat]);
  const counts = useMemo(() => (data?.items || []).reduce((m, it) => (m[it.cat] = (m[it.cat] || 0) + 1, m), {}), [data]);
  const glossHits = GLOSSARY.filter(([zh]) => q.includes(zh));
  // 點相關卡 → 放大卡片（同組牌頁的 ZoomModal），左右鍵切換同一條 Q&A 的其他相關卡
  const [zoom, setZoom] = useState(null);
  const zoomCard = useMemo(() => {
    const id = zoom?.ids[zoom.i];
    const c = id && cardById(id);
    const key = id && keyFor(id);
    return c && key ? { ...c, key } : null;
  }, [zoom]);
  const zoomStep = d => setZoom(z => ({ ...z, i: Math.min(z.ids.length - 1, Math.max(0, z.i + d)) }));
  useEffect(() => {
    if (!zoom) return;
    const h = e => { if (e.key === "Escape") setZoom(null); else if (e.key === "ArrowLeft") zoomStep(-1); else if (e.key === "ArrowRight") zoomStep(1); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [zoom]);

  return (
    <div id="rules-scroll" style={{ position: "fixed", top: 0, right: 0, bottom: 0, left, zIndex: 10000, background: C.bg, color: C.text, overflowY: "auto" }}>
      <div style={{ position: "sticky", top: 0, zIndex: 2, background: `${C.bg}f2`, backdropFilter: "blur(6px)",
        borderBottom: `1px solid ${C.border}`, padding: "12px 20px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        {onHome && <button style={btn()} onClick={onHome}>← 回到組牌</button>}
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>📖 規則 Q&A</div>
          <div style={{ fontSize: 12, color: C.sub }}>官方 Q&A・資料來源：hololive OFFICIAL CARD GAME{data && `・更新於 ${data.updated.slice(0, 10)}`}{data && `・已翻譯 ${data.items.filter(i => i.zh).length}/${data.items.length} 條`}</div>
        </div>
        <div style={{ display: "flex", borderRadius: 20, border: `1px solid ${C.border2}`, overflow: "hidden", flexShrink: 0 }}>
          {[["zh", "中文"], ["ja", "日本語"]].map(([v, l]) => (
            <span key={v} onClick={() => setLang(v)} style={{ padding: "7px 14px", fontSize: 13, cursor: "pointer", userSelect: "none",
              background: lang === v ? "#3d2d55" : C.panel, color: lang === v ? "#e9d5ff" : C.sub, fontWeight: lang === v ? 700 : 400 }}>{l}</span>
          ))}
        </div>
        <div style={{ position: "relative", flex: "1 1 200px", maxWidth: 300, minWidth: 0 }}>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜尋卡名、卡號、Q 編號、規則用語…"
            style={{ width: "100%", boxSizing: "border-box", padding: "8px 34px 8px 14px", borderRadius: 20, border: `1px solid ${C.border2}`, background: C.panel, color: C.text, outline: "none", fontFamily: "inherit", fontSize: 13.5 }} />
          {q && (
            <span onClick={() => { setQ(""); onQuery?.(""); }} title="清除搜尋"
              style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", width: 22, height: 22, borderRadius: "50%",
                display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: C.sub, fontSize: 13, userSelect: "none" }}
              onMouseEnter={e => { e.currentTarget.style.background = C.panel2; e.currentTarget.style.color = C.text; }}
              onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = C.sub; }}>✕</span>
          )}
        </div>
      </div>

      <div style={{ maxWidth: 1000, margin: "0 auto", padding: "16px 16px 60px" }}>
        <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: "12px 16px", marginBottom: 14 }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>{lang === "ja" ? "公式ルール資料" : "官方規則文件"}</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {DOCS.map(d => (
              <a key={d.href} href={d.href} target="_blank" rel="noopener noreferrer" onClick={() => track("rules_doc", { value: d.label })}
                style={{ textDecoration: "none", padding: "7px 12px", borderRadius: 8, background: C.panel2, border: `1px solid ${C.border2}`, color: C.text, fontSize: 13 }}
                onMouseEnter={e => e.currentTarget.style.borderColor = C.accent} onMouseLeave={e => e.currentTarget.style.borderColor = C.border2}>
                {lang === "ja" ? d.ja : d.label} <span style={{ color: C.sub, fontSize: 11.5 }}>↗</span>
              </a>
            ))}
          </div>
        </div>

        <div style={{ fontSize: 12.5, color: "#e8d9a8", border: "1px solid #a8862a66", background: "#2e261433", borderRadius: 10, padding: "8px 14px", marginBottom: 14, lineHeight: 1.7 }}>
          ⚠️ 中文為本站翻譯（卡名、用語依本站譯名），僅供參考；所有裁定以<a href={`${OFFICIAL}/rules/question/`} target="_blank" rel="noopener noreferrer" style={{ color: C.accent }}>官方網站</a>的日文原文為準，有疑問時請按「看日文原文」對照。
          搜尋可以用中文或日文，也可以用中文卡名、卡號、Q 編號。
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          {CATS.map(c => (
            <span key={c.v} style={chip(cat === c.v)} onClick={() => setCat(c.v)}>
              {c.label}{data && <span style={{ opacity: 0.7 }}> {c.v === "all" ? data.items.length : counts[c.v] || 0}</span>}
            </span>
          ))}
        </div>

        {error && <div style={{ padding: 40, textAlign: "center", color: C.sub }}>Q&A 資料讀取失敗，請稍後再試。</div>}
        {!error && !data && <div style={{ padding: 40, textAlign: "center", color: C.sub }}>讀取中…</div>}
        {data && (
          <>
            <div style={{ fontSize: 13, color: C.sub, marginBottom: 10 }}>
              {q.trim() ? `「${q.trim()}」找到 ${list.length} 條` : `共 ${list.length} 條，由新到舊排列`}
              {glossHits.length > 0 && <>・已同時搜尋：{[...new Set(glossHits.flatMap(([, jp]) => jp))].join("、")}</>}
            </div>
            <div style={{ display: "grid", gap: 10 }}>
              {list.slice(0, limit).map(it => <QAItem key={it.no} it={it} lang={lang}
                onZoom={(ids, id) => { setZoom({ ids, i: ids.indexOf(id) }); track("rules_card_zoom", { value: id }); }} />)}
            </div>
            {list.length > limit && (
              <div style={{ textAlign: "center", marginTop: 14 }}>
                <span style={chip(false)} onClick={() => setLimit(limit + 30)}>載入更多（還有 {list.length - limit} 條）</span>
              </div>
            )}
            {list.length === 0 && <div style={{ padding: 30, textAlign: "center", color: C.sub }}>沒有符合的 Q&A，換個關鍵字試試。</div>}
          </>
        )}
      </div>
      {zoomCard && (
        <ZoomModal card={zoomCard} imageUrl={webpUrlFromKey(zoomCard.key)} onClose={() => setZoom(null)}
          onPrev={zoom.i > 0 ? () => zoomStep(-1) : undefined}
          onNext={zoom.i < zoom.ids.length - 1 ? () => zoomStep(1) : undefined} />
      )}
    </div>
  );
}
