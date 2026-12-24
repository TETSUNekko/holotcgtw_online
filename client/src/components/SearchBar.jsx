// SearchBar.jsx
import React, { useState, useRef, useEffect, useCallback } from "react";
import { track } from '../utils/track';
import ReactDOM from "react-dom";
import { SERIES_LIST } from "./seriesList";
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

// alignRight: 子選單往右展開（用於成員卡/支援卡子選單）
// alignEnd: 從 anchor 下方展開、右緣對齊（手機版 ☰ 選單，避免超出螢幕右邊）
function PortalDropdown({ anchorRef, open, children, alignRight = false, alignEnd = false }) {
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!open || !anchorRef.current) return;
    const r = anchorRef.current.getBoundingClientRect();
    if (alignEnd) {
      setPos({ top: r.bottom + window.scrollY + 4, right: document.documentElement.clientWidth - r.right });
    } else if (alignRight) {
      // 子選單：從 anchor 右側展開，垂直對齊頂部
      setPos({ top: r.top + window.scrollY, left: r.right + window.scrollX + 4 });
    } else {
      // 主選單：從 anchor 下方展開
      setPos({ top: r.bottom + window.scrollY + 4, left: r.left + window.scrollX });
    }
  }, [open, anchorRef, alignRight, alignEnd]);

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

// 顏色篩選用的色點（全部顏色＝彩虹、無色＝灰色虛線圈）
const COLOR_HEX = { red: "#ef4444", white: "#f1f5f9", blue: "#3b82f6", green: "#22c55e", yellow: "#facc15", purple: "#a855f7", colorless: "#9ca3af" };
function ColorDot({ color, active, hover, size = 11 }) {
  const hex = COLOR_HEX[color];
  const bg = color === "全部顏色"
    ? "conic-gradient(#ef4444,#facc15,#22c55e,#3b82f6,#a855f7,#ef4444)"
    : color === "colorless" ? "transparent" : hex;
  const glow = hex || "#c084fc";
  return (
    <span className={active ? "color-dot-pulse" : undefined} style={{
      display: "inline-block", width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: bg, border: color === "colorless" ? `2px dashed ${hex}` : "none", boxSizing: "border-box",
      "--dot-glow": glow,
      boxShadow: hover || active ? `0 0 8px 1px ${glow}` : `0 0 3px ${glow}66`,
      transform: hover ? "scale(1.35)" : "scale(1)",
      transition: "transform .18s ease, box-shadow .18s ease",
    }} />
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
  filterType, setFilterType,
  searchTerm, setSearchTerm,
  filterColor, setFilterColor,
  filterGrade, setFilterGrade,
  filterSeries, setFilterSeries,
  supportSubtype, setSupportSubtype,
  filterVersion, setFilterVersion,
  filterEffect, setFilterEffect,
  shareCode, setShareCode,
  onExportImage, exporting,
  onExportCode, onImportCode, onClearDeck,
  selectedTag, setSelectedTag, allTags,
  loading, deckCount, onDrawHand, onOdds, onMyDecks, onTournament, onMeta, onRules,
  mobile = false, // 手機版：篩選收進面板、導覽與連結收進 ☰ 選單
  showMeta = true, // 版權／意見回饋／翻譯圖：桌機版已移到左側選單，只有手機版顯示
}) {
  const [open, setOpen] = useState(null);
  const [memberSub, setMemberSub] = useState(false);
  const [supportSub, setSupportSub] = useState(false);
  const [tagSearch, setTagSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const refs = {
    type: useRef(null), color: useRef(null),
    series: useRef(null), tag: useRef(null),
    version: useRef(null), member: useRef(null), support: useRef(null),
    effect: useRef(null), menu: useRef(null),
  };

  const toggle = (name) => {
    setOpen(p => p === name ? null : name);
    setMemberSub(false); setSupportSub(false);
  };

  const close = useCallback(() => {
    setOpen(null); setMemberSub(false); setSupportSub(false);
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

  const clearAll = () => {
    setSearchTerm(""); setFilterType("全部"); setFilterColor("全部顏色");
    setFilterGrade("全部階級"); setFilterSeries("全部彈數");
    setSupportSubtype("全部"); setFilterVersion("全部版本");
    setFilterEffect("全部效果");
    setSelectedTag("全部標籤"); setTagSearch("");
    track('clear_filters');
  };

  const typeMap = { "全部": "卡片種類", Oshi: "主推卡", Member: "成員卡", Support: "支援卡", Energy: "能量卡" };
  const extraLabel =
    filterType === "Member" && filterGrade !== "全部階級" ? ` · ${filterGrade}` :
    filterType === "Support" && supportSubtype !== "全部" ? ` · ${supportSubtype}` : "";
  const colorMap = { "全部顏色": "顏色", red: "紅", white: "白", blue: "藍", green: "綠", yellow: "黃", purple: "紫", colorless: "無色" };
  const seriesChipLabel = filterSeries === "全部彈數" ? "彈數" : filterSeries;
  const versionLabel = filterVersion === "全部版本" ? "版本" : filterVersion.replace("_", "");
  const tagLabel = (!selectedTag || selectedTag === "全部標籤") ? "標籤" : `#${selectedTag}`;
  const versionList = ["全部版本","_C","_U","_S","_R","_RR","_SR","_UR","_HR","_OC","_OSR","_OUR","_SEC","_P","_SY"];
  const effectMap = { "全部效果": "全部效果", Collaboration: "聯動", Bloom: "開花", Gift: "贈禮" };
  const effectList = ["全部效果", "Collaboration", "Bloom", "Gift"];

  const filterChips = (<>
          {/* 卡片種類 */}
          <div ref={refs.type} style={{ flexShrink: 0 }}>
            <div style={filterType !== "全部" ? CHIP_ON : CHIP} onClick={() => toggle("type")}>
              {typeMap[filterType]}{extraLabel} <span style={{ fontSize: "10px", opacity: 0.6 }}>▾</span>
            </div>
            <PortalDropdown anchorRef={refs.type} open={open === "type"}>
              <DItem onClick={() => { setFilterType("全部"); setFilterGrade("全部階級"); setSupportSubtype("全部"); track('filter_type', {value:'全部'}); close(); }} active={filterType === "全部"}>全部卡片</DItem>
              <DItem onClick={() => { setFilterType("Oshi"); setFilterGrade("全部階級"); setSupportSubtype("全部"); track('filter_type', {value:'Oshi'}); close(); }} active={filterType === "Oshi"}>主推卡</DItem>

              {/* 成員卡 — 子選單往右 */}
              <div ref={refs.member}>
                <DItem onClick={() => { setMemberSub(p => !p); setSupportSub(false); }} active={filterType === "Member"}>
                  <span style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>成員卡 <span>▸</span></span>
                </DItem>
                <PortalDropdown anchorRef={refs.member} open={memberSub} alignRight>
                  {["全部階級","debut","1st","2nd","buzz","spot"].map(g => (
                    <DItem key={g} onClick={() => { setFilterType("Member"); setFilterGrade(g); setSupportSubtype("全部"); track('filter_type', {value:`Member_${g}`}); close(); }} active={filterType === "Member" && filterGrade === g}>{g}</DItem>
                  ))}
                </PortalDropdown>
              </div>

              {/* 支援卡 — 子選單往右 */}
              <div ref={refs.support}>
                <DItem onClick={() => { setSupportSub(p => !p); setMemberSub(false); }} active={filterType === "Support"}>
                  <span style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>支援卡 <span>▸</span></span>
                </DItem>
                <PortalDropdown anchorRef={refs.support} open={supportSub} alignRight>
                  {["全部","item","event","tool","mascot","fan","staff"].map(s => (
                    <DItem key={s} onClick={() => { setFilterType("Support"); setSupportSubtype(s); setFilterGrade("全部階級"); track('filter_type', {value:`Support_${s}`}); close(); }} active={filterType === "Support" && supportSubtype === s}>{s}</DItem>
                  ))}
                </PortalDropdown>
              </div>

              <DItem onClick={() => { setFilterType("Energy"); setFilterGrade("全部階級"); setSupportSubtype("全部"); track('filter_type', {value:'Energy'}); close(); }} active={filterType === "Energy"}>能量卡</DItem>
            </PortalDropdown>
          </div>

          {/* 顏色 */}
          <div ref={refs.color} style={{ flexShrink: 0 }}>
            <div style={filterColor !== "全部顏色" ? CHIP_ON : CHIP} onClick={() => toggle("color")}>
              {filterColor !== "全部顏色" && <ColorDot color={filterColor} size={9} />}
              {colorMap[filterColor] || filterColor} <span style={{ fontSize: "10px", opacity: 0.6 }}>▾</span>
            </div>
            <PortalDropdown anchorRef={refs.color} open={open === "color"}>
              {[["全部顏色","全部顏色"],["red","紅"],["white","白"],["blue","藍"],["green","綠"],["yellow","黃"],["purple","紫"],["colorless","無色"]].map(([v,l]) => (
                <DItem key={v} onClick={() => { setFilterColor(v); track('filter_color', {value:v}); close(); }} active={filterColor === v}>
                  {hover => (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                      <ColorDot color={v} active={filterColor === v} hover={hover} />{l}
                    </span>
                  )}
                </DItem>
              ))}
            </PortalDropdown>
          </div>

          {/* 彈數 */}
          <div ref={refs.series} style={{ flexShrink: 0 }}>
            <div style={filterSeries !== "全部彈數" ? CHIP_ON : CHIP} onClick={() => toggle("series")}>
              {seriesChipLabel} <span style={{ fontSize: "10px", opacity: 0.6 }}>▾</span>
            </div>
            <PortalDropdown anchorRef={refs.series} open={open === "series"}>
              <div style={{ maxHeight: "300px", overflowY: "auto" }}>
                {SERIES_LIST.map(({ value, label }) => (
                  <DItem key={value} onClick={() => { setFilterSeries(value); track('filter_series', {value}); close(); }} active={filterSeries === value}>
                    {label}
                  </DItem>
                ))}
              </div>
            </PortalDropdown>
          </div>

          {/* 標籤 */}
          <div ref={refs.tag} style={{ flexShrink: 0 }}>
            <div style={selectedTag && selectedTag !== "全部標籤" ? CHIP_ON : CHIP} onClick={() => toggle("tag")}>
              {tagLabel} <span style={{ fontSize: "10px", opacity: 0.6 }}>▾</span>
            </div>
            <PortalDropdown anchorRef={refs.tag} open={open === "tag"}>
              <div style={{ width: "180px", maxHeight: "260px", overflowY: "auto" }}>
                <div style={{ padding: "8px 10px", borderBottom: "1px solid #2d2440", position: "sticky", top: 0, background: "#1e1830" }}>
                  <input
                    type="text" value={tagSearch} onChange={e => setTagSearch(e.target.value)}
                    placeholder="搜尋標籤..."
                    style={{
                      width: "100%", background: "#2a2240", border: "1px solid #3d3155",
                      borderRadius: "8px", padding: "4px 10px", fontSize: "13px",
                      color: "#c9b8e0", outline: "none", fontFamily: "inherit",
                    }}
                  />
                </div>
                <DItem onClick={() => { setSelectedTag("全部標籤"); track('filter_tag', {value:'全部標籤'}); close(); setTagSearch(""); }} active={!selectedTag || selectedTag === "全部標籤"}>#全部標籤</DItem>
                {allTags.filter(t => t.includes(tagSearch)).map(tag => (
                  <DItem key={tag} onClick={() => { setSelectedTag(tag); track('filter_tag', {value:tag}); close(); setTagSearch(""); }} active={selectedTag === tag}>#{tag}</DItem>
                ))}
              </div>
            </PortalDropdown>
          </div>

          {/* 版本 */}
          <div ref={refs.version} style={{ flexShrink: 0 }}>
            <div style={filterVersion !== "全部版本" ? CHIP_ON : CHIP} onClick={() => toggle("version")}>
              {versionLabel} <span style={{ fontSize: "10px", opacity: 0.6 }}>▾</span>
            </div>
            <PortalDropdown anchorRef={refs.version} open={open === "version"}>
              <div style={{ maxHeight: "260px", overflowY: "auto" }}>
                {versionList.map(v => (
                  <DItem key={v} onClick={() => { setFilterVersion(v); track('filter_version', {value:v}); close(); }} active={filterVersion === v}>
                    {v === "全部版本" ? "全部版本" : v.replace("_", "")}
                  </DItem>
                ))}
              </div>
            </PortalDropdown>
          </div>

          {/* 聯動效果 */}
          <div ref={refs.effect} style={{ flexShrink: 0 }}>
            <div style={filterEffect !== "全部效果" ? CHIP_ON : CHIP} onClick={() => toggle("effect")}>
              {effectMap[filterEffect] || filterEffect} <span style={{ fontSize: "10px", opacity: 0.6 }}>▾</span>
            </div>
            <PortalDropdown anchorRef={refs.effect} open={open === "effect"}>
              {effectList.map(v => (
                <DItem key={v} onClick={() => { setFilterEffect(v); track('filter_effect', {value:v}); close(); }} active={filterEffect === v}>
                  {effectMap[v]}
                </DItem>
              ))}
            </PortalDropdown>
          </div>

          {/* 分隔 */}
          <div style={{ width: "1px", height: "18px", background: "#2d2440", flexShrink: 0, margin: "0 2px" }} />

          {/* 清空篩選 */}
          <div
            style={{ ...CHIP, border: "1px solid transparent", background: "transparent", color: "#c9b8e0" }}
            onMouseEnter={e => e.currentTarget.style.color = "#9b8ab0"}
            onMouseLeave={e => e.currentTarget.style.color = "#c9b8e0"}
            onClick={clearAll}
          >
            清空篩選
          </div>
  </>);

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

  const activeFilters = [
    filterType !== "全部", filterColor !== "全部顏色", filterSeries !== "全部彈數",
    selectedTag && selectedTag !== "全部標籤", filterVersion !== "全部版本", filterEffect !== "全部效果",
  ].filter(Boolean).length;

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
        <div
          style={{ ...(filtersOpen || activeFilters ? CHIP_ON : CHIP), padding: "6px 12px" }}
          onClick={() => { setFiltersOpen(p => !p); close(); }}
        >
          篩選{activeFilters > 0 && <span style={{ background: "#c084fc", color: "#1e1830", borderRadius: 10, fontSize: "11px", fontWeight: 700, padding: "0 6px", marginLeft: 2 }}>{activeFilters}</span>}
          <span style={{ fontSize: "10px", opacity: 0.6 }}>{filtersOpen ? "▴" : "▾"}</span>
        </div>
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

      {/* 篩選面板（收合） */}
      {filtersOpen && (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px", padding: "8px 10px", background: "#1e1830", borderBottom: "1px solid #2d2440" }}>
          {filterChips}
        </div>
      )}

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
    <div style={{ position: "sticky", top: 0, zIndex: 40 }}>

      {/* Row 1 — 篩選列 */}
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
        </div>

        {filterChips}

        {/* 分隔 */}
        <div style={{ flex: 1 }} />

        {/* 版權 */}
        {showMeta && (
        <span style={{ fontSize: "11px", color: "#c9b8e0", flexShrink: 0 }}>
          卡片 © 2016 COVER Corp.・<a href={LINKS.copyright} target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>版權聲明</a>
        </span>
        )}
      </div>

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