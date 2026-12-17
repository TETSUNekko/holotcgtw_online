// src/components/DeckBuilder/DeckBuilder.jsx
import React, { useState, useRef, useMemo, useCallback, useEffect, lazy, Suspense } from "react";
import { cardSets, allTags } from "../cardsConfig";
import { byKey, webpUrlFromKey, parseKey } from "../../utils/imageIndex";
import SearchBar from "../SearchBar";
import CardArea from "./CardArea";
import DeckArea from "./DeckArea";
import ZoomModal from "./ZoomModal";
import FloatingDeckButton from "./FloatingDeckButton";
import WelcomeModal from "./WelcomeModal";
import { sortDeckByType } from "../../utils/sort";
import { API_BASE, saveDeck, importDecklog, loadDeck } from "../../utils/api";
import { toKeys, loadCurrent, saveCurrent } from "../../utils/deckStorage";
import DrawHandModal from "./DrawHandModal";
import OddsModal from "./OddsModal";
import MyDecksModal from "./MyDecksModal";
import SideNav, { SIDENAV_WIDTH } from "../SideNav";
const TournamentView = lazy(() => import("../Tournament/TournamentView"));
const MetaView = lazy(() => import("../Tournament/MetaView"));
const RulesView = lazy(() => import("../Tournament/RulesView"));

const folderRank = (f = "") => {
  if (/^hYS\d+$/i.test(f)) return 100;
  if (/^hBP\d+$/i.test(f)) return 200;
  if (/^hSD\d+$/i.test(f)) return 300;
  if (f === "hPR") return 400;
  if (f === "PC_Set") return 500;
  if (f === "energy") return 600;
  return 999;
};

// 篩選條件 ↔ 網址參數：可分享、重整不掉、搜尋引擎可收錄
// ponytail: 用 replaceState 不用 pushState —— 每次打字都推一筆歷史會讓上一頁按不完
const FILTER_DEFAULTS = {
  q: "", type: "全部", color: "全部顏色", grade: "全部階級", series: "全部彈數",
  sub: "全部", ver: "全部版本", effect: "全部效果", tag: "全部標籤",
};
const urlParam = (k) => new URLSearchParams(window.location.search).get(k) ?? FILTER_DEFAULTS[k];

function DeckBuilder() {
  // ── 狀態 ────────────────────────────────────────────────
  // 卡片詳細資訊：source＝"cards"（卡片列表，←→ 依篩選結果翻）或 "deck"（牌組區，←→ 翻牌組裡的卡）
  const [zoom, setZoom] = useState(null); // { source, card }
  const [oshiCards, setOshiCards] = useState([]);
  const [deckCards, setDeckCards] = useState([]);
  const [energyCards, setEnergyCards] = useState([]);
  const [searchTerm, setSearchTerm] = useState(() => urlParam("q"));
  const [filterType, setFilterType] = useState(() => urlParam("type"));
  const [filterColor, setFilterColor] = useState(() => urlParam("color"));
  const [filterGrade, setFilterGrade] = useState(() => urlParam("grade"));
  const [filterSeries, setFilterSeries] = useState(() => urlParam("series"));
  const [supportSubtype, setSupportSubtype] = useState(() => urlParam("sub"));
  const [filterVersion, setFilterVersion] = useState(() => urlParam("ver"));
  const [filterEffect, setFilterEffect] = useState(() => urlParam("effect"));
  const [selectedTag, setSelectedTag] = useState(() => urlParam("tag"));
  const [shareCode, setShareCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [showWelcome, setShowWelcome] = useState(true);
  const [deckVisible, setDeckVisible] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showDrawHand, setShowDrawHand] = useState(false);
  const [showOdds, setShowOdds] = useState(false);
  const [showMyDecks, setShowMyDecks] = useState(false);

  // 大賽牌組頁：用 hash 當路由（#tournament、#tournament/牌組代碼），可分享、上一頁可返回
  const parseHash = () => {
    const m = window.location.hash.match(/^#tournament(?:\/([A-Za-z0-9]+))?/);
    return m ? { deck: m[1] || null } : null;
  };
  // 環境分析頁：#meta、#meta/推し卡號
  const parseMeta = () => {
    const m = window.location.hash.match(/^#meta(?:\/([A-Za-z0-9-]+))?/);
    return m ? { oshi: m[1] || null } : null;
  };
  // 規則 Q&A：#rules、#rules/搜尋字（例 #rules/hBP01-065）
  const parseRules = () => {
    const m = window.location.hash.match(/^#rules(?:\/(.+))?/);
    return m ? { q: m[1] ? decodeURIComponent(m[1]) : "" } : null;
  };
  const [tournament, setTournament] = useState(parseHash);
  const [meta, setMeta] = useState(parseMeta);
  const [rules, setRules] = useState(parseRules);
  const deckReturnHash = useRef(null); // 從環境分析點開牌組時，關閉後回到原本的分析頁
  useEffect(() => {
    const onHash = () => { setTournament(parseHash()); setMeta(parseMeta()); setRules(parseRules()); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => { if (tournament || meta || rules) setShowWelcome(false); }, [tournament, meta, rules]);

  // 拖拉分隔線
  const [cardPanelWidth, setCardPanelWidth] = useState(58); // 百分比
  const isDragging = useRef(false);
  const dragStartX = useRef(0);
  const dragStartWidth = useRef(0);
  const mainRef = useRef(null);
  const deckRef = useRef(null);
  const dividerCleanup = useRef(null);

  //手機板隱藏牌組區
  const [isMobile, setIsMobile] = useState(window.innerWidth < 620);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 620);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  // 篩選條件變動時寫回網址（等於預設值的就不寫，網址保持乾淨）
  useEffect(() => {
    const cur = { q: searchTerm, type: filterType, color: filterColor, grade: filterGrade,
      series: filterSeries, sub: supportSubtype, ver: filterVersion, effect: filterEffect, tag: selectedTag };
    const sp = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(cur)) {
      if (v === FILTER_DEFAULTS[k]) sp.delete(k); else sp.set(k, v);
    }
    const qs = sp.toString();
    // 保留 #tournament 等 hash，不然切換篩選會把大賽頁的網址洗掉
    window.history.replaceState(null, "", (qs ? `?${qs}` : window.location.pathname) + window.location.hash);
  }, [searchTerm, filterType, filterColor, filterGrade, filterSeries, supportSubtype, filterVersion, filterEffect, selectedTag]);

  // ── 卡片資料（memoized，不隨 state 重算）────────────────
  const allCards = useMemo(() => {
    const rawCards = cardSets.flat();
    const uniqueCardMap = new Map();
    rawCards.forEach((card, index) => {
      const key = `${card.id}-${(card.versions || []).join(",")}`;
      if (!uniqueCardMap.has(key)) {
        uniqueCardMap.set(key, { ...card, sortType: card.grade || card.type, _order: index });
      }
    });
    return Array.from(uniqueCardMap.values());
  }, []);

  const indexedCards = useMemo(() => {
    // 建立 id -> 全域順序 的對應表
    const orderMap = new Map(allCards.map(c => [c.id, c._order]));
    // 建立 id@folder -> 該 folder 內的順序 的對應表
    const folderOrderMap = new Map();
    cardSets.flat().forEach((card, index) => {
      const folder = (card.imageFolder || "").replace(/\/$/, "");
      folderOrderMap.set(`${card.id}@${folder}`, index);
    });

    // 建立 id -> 最豐富的 card 資料（優先選有 tags 的版本，避免 reprint 版 tags:"" 蓋掉正確的）
    const baseCardMap = new Map();
    allCards.forEach(c => {
      const prev = baseCardMap.get(c.id);
      const prevTagCount = Array.isArray(prev?.tags) ? prev.tags.length : 0;
      const newTagCount = Array.isArray(c.tags) ? c.tags.length : 0;
      if (!prev || newTagCount > prevTagCount) baseCardMap.set(c.id, c);
    });

    return Object.entries(byKey)
      .map(([key]) => {
        const [idVer, folder] = key.split("@");
        const match = idVer.match(/^(h[A-Za-z]+[0-9]*-\d{3})(.*)$/);
        if (!match) return null;
        const id = match[1];
        const version = match[2] || "_C";
        const baseCard = baseCardMap.get(id) || {};
        return { id, version, folder, key, path: webpUrlFromKey(key), ...baseCard };
      })
      .filter(Boolean)
      .sort((a, b) => {
        // 優先用 id@folder 的順序，確保重刷卡依照所在 set 的 JSON 順序排列
        const orderA = folderOrderMap.get(`${a.id}@${a.folder}`) ?? orderMap.get(a.id) ?? 99999;
        const orderB = folderOrderMap.get(`${b.id}@${b.folder}`) ?? orderMap.get(b.id) ?? 99999;
        if (orderA !== orderB) return orderA - orderB;
        return a.version.localeCompare(b.version);
      });
  }, [allCards]);

  // ── 過濾（memoized，只在篩選條件變動時重算）─────────────
  const filteredCards = useMemo(() => {
    const seen = new Set();
    const q = searchTerm.toLowerCase(); // 迴圈外算一次，別在 2000+ 筆裡重算
    return indexedCards.filter((card) => {
      const isEnergy = card.folder === "energy" || card.type === "Energy";
      const matchType =
        filterType === "全部" ||
        card.type === filterType ||
        (filterType === "Energy" && isEnergy);
      const matchSearch =
        (card.id + (card.version || '')).toLowerCase().includes(q) ||
        (card.name && card.name.toLowerCase().includes(q)) ||
        (card.searchKeywords && card.searchKeywords.some(k => k.toLowerCase().includes(q)));
      const matchColor = filterColor === "全部顏色" || (Array.isArray(card.color) && card.color.includes(filterColor));
      const matchGrade = filterGrade === "全部階級" || card.grade === filterGrade;
      const matchSubtype = supportSubtype === "全部" || (Array.isArray(card.searchKeywords) && card.searchKeywords.includes(supportSubtype));
      const matchTag = !selectedTag || selectedTag === "全部標籤" || (Array.isArray(card.tags) && card.tags.includes(selectedTag));
      const matchSeries = filterSeries === "全部彈數" || card.folder === filterSeries;
      const matchVersion = filterVersion === "全部版本" || card.version === filterVersion;
      const matchEffect = filterEffect === "全部效果" || card.effectType === filterEffect;
      if (!(matchType && matchSearch && matchColor && matchGrade && matchSubtype && matchTag && matchSeries && matchVersion && matchEffect)) return false;
      const k = `${card.id}|${card.version}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [indexedCards, searchTerm, filterType, filterColor, filterGrade, filterSeries, filterVersion, filterEffect, supportSubtype, selectedTag]);

  // ── 加入卡片 ─────────────────────────────────────────────
  const handleAddCard = useCallback((card, version) => {
    const safeVersion = (version || card.version || "_C").replace(".png", "");
    const key = `${card.id}${safeVersion}@${card.folder}`;
    const newCard = { ...card, version, folder: card.folder, key };

    if (card.type === "Oshi") {
      setOshiCards(prev => [...prev, newCard]);
    } else if (card.type === "Energy") {
      setEnergyCards(prev => [...prev, newCard]);
    } else {
      setDeckCards(prev => sortDeckByType([...prev, newCard]));
    }
  }, []);

  // 從牌組移除一張（同 key 的最後一張）
  const handleRemoveOne = useCallback((card) => {
    const setFn = card.type === "Oshi" ? setOshiCards : card.type === "Energy" ? setEnergyCards : setDeckCards;
    setFn(prev => {
      const i = prev.map(c => c.key).lastIndexOf(card.key);
      return i < 0 ? prev : prev.filter((_, j) => j !== i);
    });
  }, []);

  // 牌組中每個版本（key）的張數：卡片列表的「×N」與詳細資訊的加減列共用
  const deckCounts = useMemo(() => {
    const m = {};
    for (const c of [...oshiCards, ...deckCards, ...energyCards]) m[c.key] = (m[c.key] || 0) + 1;
    return m;
  }, [oshiCards, deckCards, energyCards]);
  // 牌組裡不重複的卡（從牌組區打開詳細資訊時，←→ 在這裡面翻）
  const deckUnique = useMemo(() => {
    const seen = new Set();
    return [...oshiCards, ...deckCards, ...energyCards].filter(c => !seen.has(c.key) && seen.add(c.key));
  }, [oshiCards, deckCards, energyCards]);

  // ── Zoom ─────────────────────────────────────────────────
  const handleZoom = useCallback((url, cardData) => setZoom({ source: "cards", card: cardData }), []);
  const handleZoomDeck = useCallback((cardData) => setZoom({ source: "deck", card: cardData }), []);
  const zoomList = zoom?.source === "deck" ? deckUnique : filteredCards;
  // 用 key 找位置：牌組區把這張減到 0 張時清單會變短，詳細資訊仍顯示原本那張
  const zoomIndex = zoom ? zoomList.findIndex(c => c.key === zoom.card.key) : -1;
  const zoomCard = zoom?.card || null;
  const zoomImageUrl = zoomCard?.key ? webpUrlFromKey(zoomCard.key) : "";

  const showAdjacentCard = useCallback((direction) => {
    const next = zoomList[zoomIndex + direction];
    if (zoomIndex >= 0 && next) setZoom(z => ({ ...z, card: next }));
  }, [zoomIndex, zoomList]);
  // 預載相鄰卡片的卡圖與翻譯圖：翻譯圖比卡圖大不少，先抓起來放瀏覽器快取，
  // 按左右箭頭翻卡時就不會再等一次下載。
  useEffect(() => {
    if (zoomIndex < 0) return;
    const base = import.meta.env.BASE_URL || "/";
    for (const d of [1, -1]) {
      const n = zoomList[zoomIndex + d];
      if (!n?.key) continue;
      const urls = [webpUrlFromKey(n.key)];
      const e = parseKey(n.key);
      if (e) urls.push(`${base}webpcards/${e.folder}-trans/${e.id}.webp`);
      for (const u of urls) { if (u) new Image().src = u; }
    }
  }, [zoomIndex, zoomList]);


  // ── 匯出代碼 ─────────────────────────────────────────────
  const groupByCard = useCallback((cards) => {
    const map = new Map();
    for (const c of cards) {
      if (!c.key) continue;
      if (!map.has(c.key)) map.set(c.key, { key: c.key, count: 0 });
      map.get(c.key).count++;
    }
    return Array.from(map.values());
  }, []);

  const handleExportCode = useCallback(async () => {
    const payload = {
      oshi: groupByCard(oshiCards),
      deck: groupByCard(deckCards),
      energy: groupByCard(energyCards),
    };
    try {
      const { code } = await saveDeck(payload);
      setShareCode(code);
      // 回傳連結而不是純代碼：貼到 Discord / X 會顯示牌組預覽圖
      return `${API_BASE}/d/${code}`;
    } catch {
      alert("❌ 匯出失敗");
      return null;
    }
  }, [oshiCards, deckCards, energyCards, groupByCard]);

  // ── 匯出圖片 ─────────────────────────────────────────────
  const handleExportImage = useCallback(async () => {
    setExporting(true);
    try {
      const payload = {
        oshi: groupByCard(oshiCards),
        deck: groupByCard(deckCards),
        energy: groupByCard(energyCards),
      };
      const res = await fetch(`${API_BASE}/export-deck`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("後端匯出失敗");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const previewWindow = window.open("", "_blank");
      if (!previewWindow) { alert("❌ 預覽視窗被瀏覽器阻擋，請允許本站彈出視窗再試一次"); return; }
      previewWindow.document.open();
      previewWindow.document.write(`
        <html><head><title>Deck Export</title>
        <style>body{margin:0;background:#1a1625;display:flex;justify-content:center;align-items:flex-start;min-height:100vh;overflow:auto;}
        img{max-width:100%;height:auto;object-fit:contain;display:block;}</style></head>
        <body><img src="${url}" /></body></html>
      `);
      previewWindow.document.close();
    } catch (err) {
      console.error(err);
      alert("❌ 匯出失敗，請檢查 console");
    } finally {
      setExporting(false);
    }
  }, [oshiCards, deckCards, energyCards, groupByCard]);

  // ── 匯入代碼 ─────────────────────────────────────────────
  // 代碼匯入與本機存檔共用：把 [{key}] / [{id,version,count}] 還原成完整卡片物件
  const attachCardData = useCallback((list) =>
    list.flatMap((item) => {
      const { key, id, version, count } = typeof item === "string" ? { key: item } : item;
      let matchKey = key;
      if (!matchKey && id && version) {
        const candidate = `${id}${version}`;
        matchKey = Object.keys(byKey).find(k => k.startsWith(candidate));
        if (!matchKey) {
          for (const v of [`${version}_U`, `${version}_C`]) {
            matchKey = Object.keys(byKey).find(k => k.startsWith(`${id}${v}`));
            if (matchKey) break;
          }
        }
        // 本站沒有這個版本的卡圖（例如特殊版エール）→ 退回同卡號的任一版本，張數才不會少
        if (!matchKey) matchKey = Object.keys(byKey).find(k => k.startsWith(`${id}_`));
        if (!matchKey) return [];
      }
      const entry = parseKey(matchKey);
      if (!entry) return [];
      const baseCard = allCards.find(c => c.id === entry.id) || {};
      return Array.from({ length: count || 1 }, () => ({
        ...baseCard, id: entry.id, version: entry.version,
        folder: entry.folder, key: matchKey,
        filename: `${entry.id}${entry.version}.png`,
        path: webpUrlFromKey(matchKey),
      }));
    }), [allCards]);

  // 進站還原：網址帶 ?code= 優先（別人分享的連結），否則還原上次編輯的內容
  const restored = useRef(false);
  useEffect(() => {
    const shared = new URLSearchParams(window.location.search).get("code");
    if (shared) {
      setShareCode(shared);
      loadDeck(shared)
        .then(data => {
          setOshiCards(attachCardData(data.oshi || []));
          setDeckCards(sortDeckByType(attachCardData(data.main || data.deck || [])));
          setEnergyCards(attachCardData(data.energy || []));
        })
        .catch(() => alert("❌ 這個分享連結的牌組讀不到，可能已過期（代碼保存 90 天）"))
        .finally(() => { restored.current = true; });
      return;
    }
    const saved = loadCurrent();
    if (saved) {
      setOshiCards(attachCardData(saved.oshi || []));
      setDeckCards(sortDeckByType(attachCardData(saved.deck || [])));
      setEnergyCards(attachCardData(saved.energy || []));
    }
    restored.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 牌組一有變動就寫回暫存
  // ponytail: 還原完成前不寫，否則掛載當下的空牌組會先把暫存洗掉
  useEffect(() => {
    if (!restored.current) return;
    saveCurrent({ oshi: toKeys(oshiCards), deck: toKeys(deckCards), energy: toKeys(energyCards) });
  }, [oshiCards, deckCards, energyCards]);

  const handleImportCode = useCallback(async () => {
    setLoading(true);
    try {
      // 可貼代碼或整個 Deck Log 網址（.../view/XXXXX）
      const raw = shareCode.trim();
      const urlCode = raw.match(/decklog[^/]*\/(?:[a-z]{2}\/)?view\/([A-Za-z0-9]+)/i)?.[1];
      const code = (urlCode || raw).toUpperCase();
      let data;
      if (urlCode || code.length === 5) {
        data = await importDecklog(code);
      } else {
        // Deck Log 代碼現在也有 6 碼，跟本站分享代碼撞長度：先查本站，查無（404）再當 Deck Log 代碼
        try {
          data = await loadDeck(code);
        } catch (e) {
          if (!/HTTP 404/.test(e.message)) throw e;
          data = await importDecklog(code);
        }
      }
      setOshiCards(attachCardData(data.oshi || []));
      setDeckCards(attachCardData(data.main || data.deck || []));
      setEnergyCards(attachCardData(data.energy || []));
      alert("✅ 匯入成功");
    } catch (error) {
      alert(`❌ 無法讀取該代碼：${error.message || "不明錯誤"}`);
    } finally {
      setLoading(false);
    }
  }, [shareCode, attachCardData]);

  // ── 拖拉分隔線 ───────────────────────────────────────────
  useEffect(() => {
    return () => { if (dividerCleanup.current) dividerCleanup.current(); };
  }, []);

  const handleDividerMouseDown = useCallback((e) => {
    isDragging.current = true;
    dragStartX.current = e.clientX;
    dragStartWidth.current = cardPanelWidth;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const onMove = (e) => {
      if (!isDragging.current || !mainRef.current) return;
      const totalWidth = mainRef.current.offsetWidth;
      const delta = e.clientX - dragStartX.current;
      const newPct = Math.min(Math.max(dragStartWidth.current + (delta / totalWidth) * 100, 25), 78);
      setCardPanelWidth(newPct);
    };
    const onUp = () => {
      isDragging.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      dividerCleanup.current = null;
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    dividerCleanup.current = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [cardPanelWidth]);

  const allImageFolders = useMemo(() => Array.from(new Set(
    allCards.map(c => (c.imageFolder || "").replace(/^\//, "").replace(/\/$/, "")).filter(Boolean)
  )), [allCards]);

  // ── Render ────────────────────────────────────────────────
  const goPage = (page) => {
    if (page === "tournament" || page === "meta" || page === "rules") window.location.hash = page;
    else { window.history.pushState(null, "", window.location.pathname + window.location.search); setTournament(null); setMeta(null); setRules(null); }
  };

  return (
    <div style={{ display: "flex", height: "100vh", maxHeight: "100vh", background: "#1a1625" }}>
    {/* 左側選單（桌機） */}
    {!isMobile && <SideNav active={tournament ? "tournament" : meta ? "meta" : rules ? "rules" : "builder"} onNavigate={goPage} />}
    <div style={{
      display: "flex", flexDirection: "column", flex: 1, minWidth: 0,
      height: "100vh", maxHeight: "100vh",
      background: "#1a1625",
    }}>
      {/* 搜尋列 */}
      <SearchBar
        searchTerm={searchTerm} setSearchTerm={setSearchTerm}
        filterType={filterType} setFilterType={setFilterType}
        filterColor={filterColor} setFilterColor={setFilterColor}
        filterGrade={filterGrade} setFilterGrade={setFilterGrade}
        filterSeries={filterSeries} setFilterSeries={setFilterSeries}
        supportSubtype={supportSubtype} setSupportSubtype={setSupportSubtype}
        shareCode={shareCode} setShareCode={setShareCode}
        filterVersion={filterVersion} setFilterVersion={setFilterVersion}
        filterEffect={filterEffect} setFilterEffect={setFilterEffect}
        selectedTag={selectedTag} setSelectedTag={setSelectedTag}
        allTags={allTags} loading={loading}
        onExportImage={handleExportImage} exporting={exporting}
        onExportCode={handleExportCode}
        onImportCode={handleImportCode}
        onClearDeck={() => {
          if (window.confirm("確定要清空整副牌組嗎？")) {
            setOshiCards([]); setDeckCards([]); setEnergyCards([]); setShareCode("");
          }
        }}
        deckCount={deckCards.length}
        onDrawHand={() => setShowDrawHand(true)}
        onOdds={() => setShowOdds(true)}
        onMyDecks={() => setShowMyDecks(true)}
        onTournament={isMobile ? () => goPage("tournament") : undefined}
        onMeta={isMobile ? () => goPage("meta") : undefined}
        onRules={isMobile ? () => goPage("rules") : undefined}
        showMeta={isMobile}
        mobile={isMobile}
      />

      {/* 主區域 */}
      <div ref={mainRef} style={{ display: "flex", flex: 1, overflow: "hidden", position: "relative" }}>
        {/* 卡片區 */}
        <div style={{ width: isMobile ? "100%" : `${cardPanelWidth}%`, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          <CardArea
            filteredCards={filteredCards}
            filterSeries={filterSeries}
            filterVersion={filterVersion}
            onAddCard={handleAddCard}
            onZoom={handleZoom}
            deckCounts={deckCounts}
            allFolders={allImageFolders}
          />
        </div>

        {/* 拖拉分隔線 */}
        {!isMobile && (
        <div
          onMouseDown={handleDividerMouseDown}
          style={{
            width: "6px", flexShrink: 0,
            background: "#1a1625", cursor: "col-resize",
            display: "flex", alignItems: "center", justifyContent: "center",
            borderLeft: "1px solid #2d2440", borderRight: "1px solid #2d2440",
            transition: "background 0.15s",
          }}
          onMouseEnter={e => e.currentTarget.style.background = "#2d2440"}
          onMouseLeave={e => e.currentTarget.style.background = "#1a1625"}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            {[...Array(5)].map((_, i) => (
              <div key={i} style={{ width: "2px", height: "2px", borderRadius: "50%", background: "#4a3f5c" }} />
            ))}
          </div>
        </div>
        )}

        {/* 牌組區 - 手機隱藏容器，但 DeckArea 本身永遠 render */}
        {!isMobile ? (
          <div style={{ flex: 1, overflow: "hidden", minWidth: 0 }}>
            <DeckArea
              ref={deckRef}
              oshiCards={oshiCards} deckCards={deckCards} energyCards={energyCards}
              setOshiCards={setOshiCards} setDeckCards={setDeckCards} setEnergyCards={setEnergyCards}
              onZoomDeck={handleZoomDeck}
              deckVisible={deckVisible}
              allFolders={allImageFolders}
            />
          </div>
        ) : (
          <DeckArea
            ref={deckRef}
            oshiCards={oshiCards} deckCards={deckCards} energyCards={energyCards}
            setOshiCards={setOshiCards} setDeckCards={setDeckCards} setEnergyCards={setEnergyCards}
            onZoomDeck={handleZoomDeck}
            deckVisible={deckVisible}
            allFolders={allImageFolders}
          />
        )}
      </div>

      {/* Zoom 彈窗 */}
      {zoomCard && (
        <ZoomModal
          card={zoomCard} imageUrl={zoomImageUrl}
          onClose={() => setZoom(null)}
          onPrev={zoomIndex > 0 ? () => showAdjacentCard(-1) : undefined}
          onNext={zoomIndex >= 0 && zoomIndex < zoomList.length - 1 ? () => showAdjacentCard(1) : undefined}
          deckCount={deckCounts[zoomCard.key] || 0}
          onAdd={() => handleAddCard(zoomCard, zoomCard.version)}
          onRemove={() => handleRemoveOne(zoomCard)}
        />
      )}

      {/* 歡迎彈窗 */}
      <WelcomeModal show={showWelcome} onClose={() => setShowWelcome(false)} />

      {/* 手機浮動按鈕 */}
      {!showWelcome && !zoomCard && isMobile && (
        <FloatingDeckButton open={deckVisible} onToggle={() => setDeckVisible(v => !v)}
          count={oshiCards.length + deckCards.length + energyCards.length} />
      )}

      {showDrawHand && (
        <DrawHandModal
          deckCards={deckCards}
          onClose={() => setShowDrawHand(false)}
          onZoom={handleZoom}
        />
      )}

      {showOdds && (
        <OddsModal deckCards={deckCards} onClose={() => setShowOdds(false)} />
      )}

      {tournament && (
        <Suspense fallback={null}>
          <TournamentView
            deckCode={tournament.deck}
            left={isMobile ? 0 : SIDENAV_WIDTH}
            onOpenDeck={(code) => { window.location.hash = `tournament/${code}`; }}
            onCloseDeck={() => {
              const back = deckReturnHash.current; deckReturnHash.current = null;
              window.location.hash = back || "tournament";
            }}
            onClose={() => goPage("builder")}
            onImport={(d) => {
              if ((oshiCards.length || deckCards.length || energyCards.length) &&
                  !window.confirm("要用這副大賽牌組取代目前編輯中的牌組嗎？\n（目前的牌組可以先用「我的牌組」存起來）")) return;
              setOshiCards(attachCardData(d.oshi));
              setDeckCards(sortDeckByType(attachCardData(d.deck)));
              setEnergyCards(attachCardData(d.energy));
              window.history.pushState(null, "", window.location.pathname + window.location.search);
              setTournament(null);
            }}
          />
        </Suspense>
      )}

      {meta && (
        <Suspense fallback={null}>
          <MetaView
            oshi={meta.oshi}
            left={isMobile ? 0 : SIDENAV_WIDTH}
            onOpenOshi={(id) => { window.location.hash = `meta/${id}`; }}
            onBack={() => { window.location.hash = "meta"; }}
            onHome={isMobile ? () => goPage("builder") : undefined}
            onOpenDeck={(code) => { deckReturnHash.current = window.location.hash.slice(1); window.location.hash = `tournament/${code}`; }}
          />
        </Suspense>
      )}

      {rules && (
        <Suspense fallback={null}>
          <RulesView
            query={rules.q}
            left={isMobile ? 0 : SIDENAV_WIDTH}
            onHome={isMobile ? () => goPage("builder") : undefined}
            onQuery={(q) => { window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#rules${q ? `/${encodeURIComponent(q)}` : ""}`); }}
          />
        </Suspense>
      )}

      {showMyDecks && (
        <MyDecksModal
          current={{ oshi: toKeys(oshiCards), deck: toKeys(deckCards), energy: toKeys(energyCards) }}
          onLoad={(d) => {
            setOshiCards(attachCardData(d.oshi || []));
            setDeckCards(sortDeckByType(attachCardData(d.deck || [])));
            setEnergyCards(attachCardData(d.energy || []));
          }}
          onClose={() => setShowMyDecks(false)}
        />
      )}
    </div>
    </div>
  );
}

export default DeckBuilder;