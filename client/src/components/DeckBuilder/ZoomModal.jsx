// src/components/DeckBuilder/ZoomModal.jsx
import { parseKey } from "../../utils/imageIndex";
import { seriesLabel } from "../seriesList";
import FoilOverlay from "../FoilOverlay";
import MobileCardStage from "./MobileCardStage";
import { Plus, Minus, Copy, Check } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";

// deckCount／onAdd／onRemove：組牌頁才傳，顯示「－ 牌組中 N 張 ＋」；規則 Q&A 等頁面不傳就不顯示。
// 鍵盤：Esc 關閉、←→ 換卡、+／- 加減一張（組牌頁）。
function ZoomModal({ card, imageUrl, onClose, onPrev, onNext, deckCount = 0, onAdd, onRemove }) {
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [showTranslated, setShowTranslated] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(""); // 剛複製的文字，1.5 秒後清掉
  const copyTimer = useRef(null);
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  const copy = async (e, value) => {
    e.stopPropagation();
    try { await navigator.clipboard.writeText(value); } catch { window.prompt("無法自動複製，請手動複製", value); return; }
    setCopied(value);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(""), 1500);
  };

  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  // 鍵盤操作：用 ref 拿最新的 callback，listener 只掛一次
  const keys = useRef({});
  keys.current = { onClose, onPrev, onNext, onAdd, onRemove: deckCount > 0 ? onRemove : undefined };
  useEffect(() => {
    const h = (e) => {
      if (e.target.closest?.("input, textarea")) return;
      const k = keys.current;
      const fn = { Escape: k.onClose, ArrowLeft: k.onPrev, ArrowRight: k.onNext, "+": k.onAdd, "=": k.onAdd, "-": k.onRemove }[e.key];
      if (fn) { e.preventDefault(); fn(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // 每次換卡時重置翻譯圖狀態
  useEffect(() => {
    setShowTranslated(true);
  }, [card?.key]);

  // 卡圖 400x559、翻譯圖 1120x1080，原始尺寸差很多。
  // 兩邊共用同一個高度才不會一大一小；上限 620px 是避免 559px 的卡圖被放大到糊掉。
  const IMG_H = "min(70vh, 600px)";

  if (!card || !imageUrl) return null;

  const entry = card.key ? parseKey(card.key) : null;
  const base = import.meta.env.BASE_URL || "/";
  let primary = null;
  let fallback = null;

  if (entry) {
    primary = `${base}webpcards/${entry.folder}-trans/${entry.id}.webp`;
    const prefix = entry.id.split("-")[0];
    fallback = `${base}webpcards/${prefix}-trans/${entry.id}.webp`;
  }

  const handleError = (e) => {
    if (primary && fallback && !e.currentTarget.dataset.fallback) {
      e.currentTarget.dataset.fallback = "true";
      e.currentTarget.src = fallback;
    } else {
      setShowTranslated(false);
    }
  };

  const cardId = card.id || entry?.id || "";
  const version = (card.version || entry?.version || "").replace("_", "");
  // 這張卡圖所在的資料夾就是它收錄的商品（同一卡號重印在不同彈時，各自顯示各自的）
  const setName = seriesLabel(entry?.folder || card.folder);
  const rutenUrl = `https://www.ruten.com.tw/find/?q=${encodeURIComponent(cardId)}`;
  const shopeeUrl = `https://shopee.tw/search?keyword=${encodeURIComponent(cardId)}`;

  const handleDownload = async () => {
    if (!imageUrl || downloading) return;
    setDownloading(true);
    try {
      const res = await fetch(imageUrl);
      const blob = await res.blob();
      // 轉成 PNG（如果原本是 webp 也統一存成 .png 副檔名）
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${cardId}${card.version || ""}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert("下載失敗，請稍後再試");
    } finally {
      setDownloading(false);
    }
  };

  const shopBtnStyle = (mobile) => ({
    display: "inline-flex", alignItems: "center", gap: mobile ? "4px" : "6px",
    padding: mobile ? "7px 11px" : "10px 22px",
    borderRadius: "20px",
    fontSize: mobile ? "12px" : "15px",
    fontWeight: 600, cursor: "pointer",
    border: "1.5px solid", textDecoration: "none",
    whiteSpace: "nowrap",
  });

  const countBtn = (mobile) => ({
    width: mobile ? 44 : 46, height: mobile ? 40 : 42, borderRadius: 12, border: "1.5px solid",
    padding: 0, cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center",
  });

  const buttons = (mobile) => cardId && (
    <div style={{ display: "flex", gap: "6px", flexWrap: mobile ? "nowrap" : "wrap", justifyContent: "center" }}>
      <button
        onClick={handleDownload}
        disabled={downloading}
        style={{
          ...shopBtnStyle(mobile),
          borderColor: "#6b3fa0",
          color: downloading ? "#4a3f5c" : "#c084fc",
          background: "rgba(107,63,160,0.12)",
          cursor: downloading ? "not-allowed" : "pointer",
          opacity: downloading ? 0.6 : 1,
        }}
      >
        {downloading ? "⏳" : "⬇"} {mobile ? "下載" : "下載圖片"}
      </button>
      <a href={rutenUrl} target="_blank" rel="noopener noreferrer"
        style={{ ...shopBtnStyle(mobile), borderColor: "#e05c2a", color: "#f87c4a", background: "rgba(224,92,42,0.12)" }}
        onClick={e => e.stopPropagation()}
      >
        🛒 {mobile ? "露天" : "露天查卡"}
      </a>
      <a href={shopeeUrl} target="_blank" rel="noopener noreferrer"
        style={{ ...shopBtnStyle(mobile), borderColor: "#e05c2a", color: "#f87c4a", background: "rgba(224,92,42,0.12)" }}
        onClick={e => e.stopPropagation()}
      >
        🛍 {mobile ? "蝦皮" : "蝦皮查卡"}
      </a>
    </div>
  );

  // 牌組加減列
  const deckBar = (mobile) => onAdd && (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: mobile ? 10 : 12 }}>
      <button onClick={(e) => { e.stopPropagation(); onRemove?.(); }} disabled={!deckCount} aria-label="從牌組移除一張" title="從牌組移除一張（-）"
        style={{ ...countBtn(mobile), borderColor: deckCount ? "#f87171" : "#4a3f5c", color: deckCount ? "#fca5a5" : "#4a3f5c",
          background: deckCount ? "rgba(220,38,38,0.15)" : "transparent", cursor: deckCount ? "pointer" : "not-allowed" }}><Minus size={22} strokeWidth={3} /></button>
      <div style={{ minWidth: mobile ? 86 : 104, textAlign: "center", color: "#e9d5ff", fontSize: mobile ? 13 : 15, lineHeight: 1.2 }}>
        牌組中 <b style={{ fontSize: mobile ? 20 : 24, color: deckCount ? "#c084fc" : "#8b7aa0", margin: "0 2px" }}>{deckCount}</b> 張
      </div>
      <button onClick={(e) => { e.stopPropagation(); onAdd(); }} aria-label="加入牌組" title="加入牌組（+）"
        style={{ ...countBtn(mobile), borderColor: "#c084fc", color: "#fff", background: "#7c3aed" }}><Plus size={22} strokeWidth={3} /></button>
    </div>
  );

  // 卡號與卡名：點了就複製
  const copyBtn = (value, label, style) => (
    <button type="button" className="zoom-copy" style={style} onClick={e => copy(e, value)} title={`複製${label}`} aria-label={`複製${label} ${value}`}>
      <span>{value}</span>{copied === value ? <Check size={13} strokeWidth={3} color="#5dbf94" /> : <Copy size={12} />}
    </button>
  );

  // 卡號＋卡名＋收錄彈數
  const info = (mobile) => cardId && (
    <div style={{ textAlign: mobile ? "left" : "center", lineHeight: 1.45, minWidth: 0 }}>
      <div style={{ color: "#f0e6ff", fontWeight: 700, fontSize: mobile ? "14px" : "16px", display: "flex", alignItems: "center", justifyContent: mobile ? "flex-start" : "center", gap: 6 }}>
        {copyBtn(cardId, "卡號", { flex: "0 0 auto" })}
        {version && <span style={{ flex: "0 0 auto", fontSize: mobile ? "11px" : "12px", padding: "1px 7px", borderRadius: 10, background: "#3d2d55", color: "#d8c4f5", fontWeight: 600 }}>{version}</span>}
        {card.name && copyBtn(card.name, "卡名", { minWidth: 0 })}
      </div>
      {copied ? <div role="status" style={{ color: "#5dbf94", fontSize: mobile ? "11.5px" : "13px" }}>已複製：{copied}</div> : setName && (
        <div style={{ color: "#b8a6d0", fontSize: mobile ? "11.5px" : "13px",
          ...(mobile ? { overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" } : {}) }}>
          📦 {setName}
        </div>
      )}
    </div>
  );

  // 手機版的左右切換：放在底部操作列兩側，不壓到卡圖
  const navBtn = (onClick, label) => (
    <button
      onClick={(e) => { e.stopPropagation(); onClick?.(); }}
      disabled={!onClick}
      aria-label={label === "←" ? "上一張" : "下一張"}
      style={{
        flex: "0 0 auto", width: 44, height: 40, borderRadius: 10,
        fontSize: "20px", color: "white",
        background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.18)",
        cursor: onClick ? "pointer" : "default",
        visibility: onClick ? "visible" : "hidden",
      }}
    >{label}</button>
  );

  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 10000,
        background: "rgba(0,0,0,0.88)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
      onClick={onClose}
    >
      {isMobile ? (
        /* ── 手機版：上方卡號／彈數、中間卡圖＋可收起的翻譯圖、下方 ← 按鈕 → ── */
        <div
          style={{
            display: "flex", flexDirection: "column",
            width: "100%", height: "100%", boxSizing: "border-box",
            padding: "12px 8px 14px",
          }}
          onClick={e => e.stopPropagation()}
        >
          <div style={{ minHeight: 40, paddingRight: 52, display: "flex", alignItems: "center" }}>
            {info(true)}
          </div>
          <MobileCardStage imageUrl={imageUrl} version={entry?.version}
            transUrl={showTranslated ? primary : null} onTransError={handleError} />
          {onAdd && <div style={{ paddingTop: 10, position: "relative", zIndex: 1 /* 在翻譯圖的陰影上面 */ }}>{deckBar(true)}</div>}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, paddingTop: 10, position: "relative", zIndex: 1 }}>
            {navBtn(onPrev, "←")}
            {buttons(true)}
            {navBtn(onNext, "→")}
          </div>
        </div>
      ) : (
        /* ── 桌面版：左原圖，右翻譯圖＋卡號／彈數＋按鈕 ── */
        <div
          style={{
            display: "flex", flexDirection: "row",
            alignItems: "center",
            gap: "16px", padding: "24px 40px",
            boxSizing: "border-box", overflow: "auto",
            maxHeight: "100vh",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ position: "relative", flex: "0 0 auto", display: "flex" }}>
            <img src={imageUrl} alt="原圖"
              style={{ height: IMG_H, width: "auto", maxWidth: "40vw", objectFit: "contain", borderRadius: "8px" }}
            />
            <FoilOverlay version={entry?.version} animated />
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", flex: "0 0 auto", maxWidth: "48vw" }}>
            {primary && showTranslated && (
              <img key={primary} src={primary} alt="翻譯圖"
                style={{ height: IMG_H, width: "auto", maxWidth: "48vw", objectFit: "contain", borderRadius: "8px" }}
                onError={handleError}
              />
            )}
            {info(false)}
            {deckBar(false)}
            {buttons(false)}
          </div>
        </div>
      )}

      {/* 桌機版左右箭頭（手機版在底部操作列） */}
      {!isMobile && onPrev && (
        <button
          onClick={(e) => { e.stopPropagation(); onPrev(); }}
          style={{
            position: "fixed", left: "12px", top: "50%",
            transform: "translateY(-50%)",
            fontSize: "26px", color: "white",
            background: "rgba(0,0,0,0.45)", border: "none",
            borderRadius: "8px", padding: "8px 12px",
            cursor: "pointer", zIndex: 10001,
          }}
          onMouseEnter={e => e.currentTarget.style.background = "rgba(0,0,0,0.75)"}
          onMouseLeave={e => e.currentTarget.style.background = "rgba(0,0,0,0.45)"}
        >←</button>
      )}

      {!isMobile && onNext && (
        <button
          onClick={(e) => { e.stopPropagation(); onNext(); }}
          style={{
            position: "fixed", right: "12px", top: "50%",
            transform: "translateY(-50%)",
            fontSize: "26px", color: "white",
            background: "rgba(0,0,0,0.45)", border: "none",
            borderRadius: "8px", padding: "8px 12px",
            cursor: "pointer", zIndex: 10001,
          }}
          onMouseEnter={e => e.currentTarget.style.background = "rgba(0,0,0,0.75)"}
          onMouseLeave={e => e.currentTarget.style.background = "rgba(0,0,0,0.45)"}
        >→</button>
      )}

      {/* 關閉按鈕 */}
      <button
        onClick={(e) => { e.stopPropagation(); onClose(); }}
        style={{
          position: "fixed", top: isMobile ? "12px" : "16px", right: isMobile ? "10px" : "16px",
          zIndex: 10001, background: "rgba(0,0,0,0.5)",
          border: "1px solid rgba(255,255,255,0.2)",
          color: "white", borderRadius: "50%",
          width: "40px", height: "40px",
          fontSize: "18px", cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}
        onMouseEnter={e => e.currentTarget.style.background = "rgba(0,0,0,0.8)"}
        onMouseLeave={e => e.currentTarget.style.background = "rgba(0,0,0,0.5)"}
      >✕</button>
    </div>
  );
}

export default ZoomModal;
