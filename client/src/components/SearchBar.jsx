// SearchBar.jsx
import React, { useState, useRef, useEffect, useCallback } from "react";
import { track } from '../utils/track';
import ReactDOM from "react-dom";
import FilterPanel, { COLORS, TYPES, ColorDot, filterLabel } from "./FilterPanel";
import { FILTER_KEYS, countFilters } from "../utils/cardFilter";
import { LINKS } from "./SideNav";

const CHIP = {
  display: "inline-flex", alignItems: "center", gap: "5px",
  padding: "5px 14px", borderRadius: "20px",
  border: "1px solid #3d3155", background: "#2a2240",
  color: "#c9b8e0", fontSize: "13px", cursor: "pointer",
  whiteSpace: "nowrap", flexShrink: 0, userSelect: "none",
};
const CHIP_ON = { ...CHIP, border: "1px solid #c084fc", background: "#3d2d55", color: "#e9d5ff" };
const BTN = {
  fontSize: "13px", padding: "6px 16px", borderRadius: "20px",
  border: "1px solid", cursor: "pointer", fontWeight: 500,
  whiteSpace: "nowrap", fontFamily: "inherit", lineHeight: 1.4,
};

const FEEDBACK_URL = "https://mail.google.com/mail/?view=cm&fs=1&to=holotcgtw.feedback@gmail.com&su=HoloTCG意見回饋&body=請在此填寫你的意見～";
const MENU_LINK = { display: "block", padding: "9px 16px", fontSize: "13px", color: "#c9b8e0", textDecoration: "none", whiteSpace: "nowrap" };

// alignEnd: 從 anchor 下方展開、右緣對齊（手機版 ☰ 選單，避免超出螢幕右邊）
function PortalDropdown({ anchorRef, open, children, alignEnd = false }) {
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!open || !anchorRef.current) return;
    const r = anchorRef.current.getBoundingClientRect();
    if (alignEnd) {
      setPos({ top: r.bottom + window.scrollY + 4, right: document.documentElement.clientWidth - r.right });
    } else {
      // 主選單：從 anchor 下方展開
      setPos({ top: r.bottom + window.scrollY + 4, left: r.left + window.scrollX });
    }
  }, [open, anchorRef, alignEnd]);

  if (!open) return null;

  return ReactDOM.createPortal(
    <div data-searchbar-dropdown style={{
      position: "absolute", top: pos.top, left: pos.left, right: pos.right,
      // 手機上長選項（彈數名稱）不要超出螢幕
      maxWidth: pos.left != null ? `calc(100vw - ${pos.left}px - 8px)` : "calc(100vw - 16px)",
      background: "#1e1830", border: "1px solid #3d3155",
      borderRadius: "12px", zIndex: 99999,
      minWidth: "140px", boxShadow: "0 12px 32px rgba(0,0,0,0.6)",
      overflow: "hidden",
    }}>
      {children}
    </div>,
    document.body
  );
}

function DItem({ onClick, children, active }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        padding: "8px 16px", fontSize: "13px", cursor: "pointer",
        color: active ? "#e9d5ff" : "#c9b8e0",
        background: active ? "#3d2d55" : hover ? "#2a2240" : "transparent",
        whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
      }}
    >
      {typeof children === "function" ? children(hover) : children}
    </div>
  );
}

function SearchBar({
  searchTerm, setSearchTerm,
  filters, onToggleFilter, onTagAll, onClearFilters, resultCount,
  shareCode, setShareCode,
  onExportImage, exporting,
  onExportCode, onImportCode, onClearDeck,
  allTags,
  loading, deckCount, onDrawHand, onOdds, onMyDecks, onDeckLog, onProxy, onTournament, onMeta, onRules,
  mobile = false, // 手機版：篩選收進面板、導覽與連結收進 ☰ 選單
  showMeta = true, // 版權／意見回饋／翻譯圖：桌機版已移到左側選單，只有手機版顯示
}) {
  const [open, setOpen] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const barRef = useRef(null);
  const filterBtnRef = useRef(null);
  // 放不下三欄、工具列也快折行時，改用全螢幕分頁
  const [narrow, setNarrow] = useState(window.innerWidth < 1024);
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 1024);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const tabbed = mobile || narrow;

  const refs = { menu: useRef(null) };

  const toggle = (name) => {
    setOpen(p => p === name ? null : name);
  };

  const close = useCallback(() => {
    setOpen(null);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      const clickedChip = Object.values(refs).some(r => r.current?.contains(e.target));
      const dropdowns = document.querySelectorAll("[data-searchbar-dropdown]");
      const clickedDropdown = Array.from(dropdowns).some(d => d.contains(e.target));
      if (!clickedChip && !clickedDropdown) close();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [close]);

  const closeFilters = useCallback(() => { setFiltersOpen(false); filterBtnRef.current?.focus(); }, []);
  // 桌機：點面板外面只關面板，不會順便點開底下的卡片
  useEffect(() => {
    if (!filtersOpen || tabbed) return;
    const onOutside = e => { if (!barRef.current?.contains(e.target)) { e.preventDefault(); e.stopPropagation(); setFiltersOpen(false); } };
    document.addEventListener("click", onOutside, true);
    return () => document.removeEventListener("click", onOutside, true);
  }, [filtersOpen, tabbed]);

  const handleCopyCode = async () => {
    track('share_code');
    const link = await onExportCode();
    if (link) {
      navigator.clipboard.writeText(link)
        .then(() => alert(`📋 已複製分享連結！
貼到 Discord / X 會顯示牌組預覽圖。

${link}`))
        .catch(() => alert(`❌ 無法自動複製，請手動複製：
${link}`));
    }
  };

  const clearAll = () => { setSearchTerm(""); onClearFilters(); track('clear_filters'); };
  const toggleFilter = (k, v) => {
    if (!filters[k].includes(v)) track(k === "ver" ? "filter_version" : `filter_${k}`, { value: v });
    onToggleFilter(k, v);
  };
  const activeFilters = countFilters(filters);

  const filterButton = (
    <button ref={filterBtnRef} type="button" aria-expanded={filtersOpen}
      style={{ ...(filtersOpen || activeFilters ? CHIP_ON : CHIP), fontFamily: "inherit" }}
      onClick={() => { setFiltersOpen(p => !p); close(); }}>
      篩選{activeFilters > 0 && <span style={{ background: "#c084fc", color: "#1e1830", borderRadius: 10, fontSize: "11px", fontWeight: 700, padding: "0 6px" }}>{activeFilters}</span>}
      <span style={{ fontSize: "10px", opacity: 0.6 }}>{filtersOpen ? "▴" : "▾"}</span>
    </button>
  );
  const quick = (k, options, label) => (
    <div className="flt-quick" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} type="button" className="flt" aria-pressed={filters[k].includes(v)} aria-label={l} title={l} onClick={() => toggleFilter(k, v)}>
          {k === "color" ? <ColorDot color={v} size={13} /> : l}
        </button>
      ))}
    </div>
  );
  const panel = filtersOpen && (
    <FilterPanel filters={filters} onToggle={toggleFilter} onTagAll={onTagAll} onClear={clearAll} onClose={closeFilters}
      canClear={activeFilters > 0 || !!searchTerm} resultCount={resultCount} allTags={allTags} mobile={tabbed} />
  );
  // 已選條件：點一下就移除，不用再打開面板
  const activeChips = activeFilters > 0 && (
    <div className="flt-active">
      {FILTER_KEYS.flatMap(k => filters[k].map(v => (
        <button key={k + v} type="button" onClick={() => toggleFilter(k, v)} aria-label={`移除 ${filterLabel(k, v)}`}>{filterLabel(k, v)} <span aria-hidden="true">✕</span></button>
      )))}
      <button type="button" className="flt-reset" onClick={clearAll}>全部清除</button>
    </div>
  );

  const clearDeckBtn = (
    <button style={{ ...BTN, borderColor: "#3d3155", color: "#9b8ab0", background: "#2a2240" }} onClick={() => { track('clear_deck'); onClearDeck(); }}>🧹 清空牌組</button>
  );

  const toolButtons = (<>
          {!mobile && clearDeckBtn}

          <button
            style={{ ...BTN, borderColor: "#6b3fa0", color: "#c084fc", background: "#2d1e40" }}
            onClick={() => { track('my_decks'); onMyDecks(); }}
          >
            📁 我的牌組／備份
          </button>
        
          <button
            style={{ ...BTN, borderColor: "#2d6e50", color: "#5dbf94", background: "#1a3028" }}
            onClick={() => {
              if (deckCount !== 50) {
                alert(`❌ 主卡組需要剛好 50 張才能模擬起手（目前 ${deckCount} 張）`);
                return;
              }
              track('draw_hand');
              onDrawHand();
            }}
          >
            🃏 起手測試
          </button>

          <button
            style={{ ...BTN, borderColor: "#6b3fa0", color: "#c084fc", background: "#2d1e40" }}
            onClick={() => { track('deck_odds'); onOdds(); }}
          >
            🎲 起手機率
          </button>

          <button
            style={{
              ...BTN,
              borderColor: exporting ? "#1a4a32" : "#2d6e50",
              color: exporting ? "#3a7a5a" : "#5dbf94",
              background: "#1a3028",
              opacity: exporting ? 0.7 : 1,
              cursor: exporting ? "not-allowed" : "pointer",
            }}
            onClick={() => { track('export_image'); onExportImage(); }}
            disabled={exporting}
          >
            {exporting ? "⏳ 匯出中..." : "🖼 匯出圖片"}
          </button>
          <button style={{ ...BTN, borderColor: "#1e4a7a", color: "#5ba3e0", background: "#162033" }} onClick={handleCopyCode}>🔗 分享代碼</button>
          <button style={{ ...BTN, borderColor: "#1e4a7a", color: "#5ba3e0", background: "#162033" }} onClick={() => { track('decklog_helper'); onDeckLog(); }}>📋 Deck Log 對照</button>
          <button style={{ ...BTN, borderColor: "#2d6e50", color: "#5dbf94", background: "#1a3028" }} onClick={() => { track('proxy_print'); onProxy(); }}>🖨 列印代牌</button>
  </>);

  const codeInput = (<>
          <input
            type="text" placeholder={mobile ? "輸入分享代碼或 Deck Log 代碼..." : "輸入代碼..."}
            value={shareCode} onChange={e => setShareCode(e.target.value)}
            style={{
              fontSize: "13px", padding: "6px 12px", borderRadius: "20px",
              border: "1px solid #3d3155", background: "#2a2240",
              color: "#c9b8e0", width: mobile ? "auto" : "110px", flex: mobile ? 1 : undefined, minWidth: 0, outline: "none", fontFamily: "inherit",
            }}
          />
          <button style={{ ...BTN, borderColor: "#6b3fa0", color: "#c084fc", background: "#2d1e40" }} onClick={() => { track('import_code'); onImportCode(); }}>
            {loading ? "讀取中..." : "📥 讀取代碼"}
          </button>
  </>);

  if (mobile) return (
    <div style={{ position: "sticky", top: 0, zIndex: 40 }}>
      {/* Row 1 — 搜尋＋篩選開關＋選單 */}
      <div style={{ display: "flex", alignItems: "center", gap: "6px", padding: "8px 10px", background: "#1e1830", borderBottom: "1px solid #2d2440" }}>
        <div style={{
          flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: "6px",
          background: "#2a2240", border: "1px solid #3d3155", borderRadius: "20px", padding: "6px 12px",
        }}>
          <span style={{ fontSize: "13px", color: "#4a3f5c" }}>🔍</span>
          <input
            type="text" placeholder="搜尋卡號或名稱..."
            value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
            style={{ flex: 1, minWidth: 0, background: "none", border: "none", outline: "none", fontSize: "14px", color: "#c9b8e0", fontFamily: "inherit" }}
          />
          {searchTerm && <span onClick={() => setSearchTerm("")} style={{ color: "#9b8ab0", fontSize: "13px", cursor: "pointer", padding: "0 2px" }}>✕</span>}
        </div>
        {filterButton}
        <div ref={refs.menu} style={{ flexShrink: 0 }}>
          <div style={{ ...(open === "menu" ? CHIP_ON : CHIP), padding: "6px 11px", fontSize: "15px" }} onClick={() => toggle("menu")} aria-label="選單">☰</div>
          <PortalDropdown anchorRef={refs.menu} open={open === "menu"} alignEnd>
            <div style={{ minWidth: 190 }}>
              {onTournament && <DItem onClick={() => { close(); track('open_tournament'); onTournament(); }}>🏆 大賽牌組</DItem>}
              {onMeta && <DItem onClick={() => { close(); track('open_meta'); onMeta(); }}>📊 環境分析</DItem>}
              {onRules && <DItem onClick={() => { close(); track('open_rules'); onRules(); }}>📖 規則 Q&A</DItem>}
              <div style={{ height: 1, background: "#2d2440", margin: "4px 0" }} />
              <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" style={MENU_LINK}>✉️ 意見回饋</a>
              <a href="https://www.facebook.com/HoONeko" target="_blank" rel="noopener noreferrer" style={MENU_LINK}>🎨 翻譯圖：鳳凰貓</a>
              <div style={{ padding: "6px 14px 8px", fontSize: "11px", color: "#7a6a90", lineHeight: 1.6 }}>
                卡片 © 2016 COVER Corp.<br />
                程式與自製翻譯：<a href={LINKS.copyright} target="_blank" rel="noopener noreferrer" style={{ color: "#a99bc0" }}>保留權利</a>
              </div>
            </div>
          </PortalDropdown>
        </div>
      </div>

      {activeChips}
      {panel}

      {/* Row 2 — 牌組工具（可左右滑） */}
      <div style={{ position: "relative", background: "#1a1625" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "6px", padding: "7px 10px", overflowX: "auto", scrollbarWidth: "none", msOverflowStyle: "none" }}>
          {toolButtons}
          {clearDeckBtn}
          <div style={{ flex: "0 0 14px" }} />
        </div>
        <div style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 24, pointerEvents: "none", background: "linear-gradient(to right, transparent, #1a1625)" }} />
      </div>

      {/* Row 3 — 代碼 */}
      <div style={{ display: "flex", alignItems: "center", gap: "6px", padding: "0 10px 8px", background: "#1a1625", borderBottom: "1px solid #2d2440" }}>
        {codeInput}
      </div>
    </div>
  );

  return (
    <div ref={barRef} style={{ position: "sticky", top: 0, zIndex: 40 }}>

      {/* Row 1 — 篩選列 */}
      <div style={{ position: "relative", zIndex: 1 }}>
      <div style={{
        display: "flex", alignItems: "center", gap: "8px",
        padding: "8px 16px", background: "#1e1830",
        borderBottom: "1px solid #2d2440",
        overflowX: "auto", msOverflowStyle: "none", scrollbarWidth: "none",
        flexWrap: "wrap",
      }}>

        {/* 搜尋框 */}
        <div style={{
          display: "flex", alignItems: "center", gap: "6px",
          background: "#2a2240", border: "1px solid #3d3155",
          borderRadius: "20px", padding: "5px 12px", flexShrink: 0,
        }}>
          <span style={{ fontSize: "13px", color: "#4a3f5c" }}>🔍</span>
          <input
            type="text" placeholder="搜尋卡號或名稱..."
            value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
            style={{
              background: "none", border: "none", outline: "none",
              fontSize: "13px", color: "#c9b8e0", width: "130px", fontFamily: "inherit",
            }}
          />
          {searchTerm && <span role="button" aria-label="清除搜尋字" onClick={() => setSearchTerm("")} style={{ color: "#9b8ab0", fontSize: "13px", cursor: "pointer" }}>✕</span>}
        </div>

        {filterButton}
        {quick("type", TYPES, "種類")}
        {quick("color", COLORS, "顏色")}

        {/* 分隔 */}
        <div style={{ flex: 1 }} />

        {/* 版權 */}
        {showMeta && (
        <span style={{ fontSize: "11px", color: "#c9b8e0", flexShrink: 0 }}>
          卡片 © 2016 COVER Corp.・<a href={LINKS.copyright} target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>版權聲明</a>
        </span>
        )}
      </div>

      {panel}
      </div>
      {activeChips}

      {/* Row 2 — 操作列 */}
      <div style={{
        display: "flex", alignItems: "center", gap: "8px",
        padding: "7px 16px", background: "#1a1625",
        borderBottom: "1px solid #2d2440",
        flexWrap: "wrap",
      }}>
        {/* 桌機版改由左側選單進入，只有手機版顯示這顆 */}
        {onTournament && (
        <button
          style={{ ...BTN, borderColor: "#a8862a", color: "#f4c842", background: "#2e2614", fontWeight: 700 }}
          onClick={() => { track('open_tournament'); onTournament(); }}
        >
          🏆 大賽牌組
        </button>
        )}
        {onMeta && (
        <button
          style={{ ...BTN, borderColor: "#6b3fa0", color: "#c084fc", background: "#2d1e40", fontWeight: 700 }}
          onClick={() => { track('open_meta'); onMeta(); }}
        >
          📊 環境分析
        </button>
        )}
        {onRules && (
        <button
          style={{ ...BTN, borderColor: "#3b6ea8", color: "#7cb8f0", background: "#16263a", fontWeight: 700 }}
          onClick={() => { track('open_rules'); onRules(); }}
        >
          📖 規則 Q&A
        </button>
        )}

        {toolButtons}
        {codeInput}
        <div style={{ flex: 1 }} />
        {showMeta && (<>
        <a href={FEEDBACK_URL}
          target="_blank" rel="noopener noreferrer"
          style={{ fontSize: "12px", color: "#c9b8e0", textDecoration: "underline" }}>意見回饋</a>
        <span style={{ fontSize: "12px", color: "#3d3155" }}>｜</span>
        <a href="https://www.facebook.com/HoONeko"
          target="_blank" rel="noopener noreferrer"
          style={{ fontSize: "12px", color: "#c9b8e0", textDecoration: "underline" }}>翻譯圖：鳳凰貓</a>
        </>)}
      </div>
    </div>
  );
}

export default SearchBar;