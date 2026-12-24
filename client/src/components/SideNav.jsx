// 左側選單（桌機版）：在「組牌」與「大賽牌組」等頁面間切換。手機版不顯示，改用工具列按鈕。
// 底部放意見回饋、翻譯圖來源與「關於」（資料來源、版權、最後更新日）。
import React, { useEffect, useRef, useState } from "react";
import { track } from "../utils/track";
import { changelog } from "./cardsConfig";

export const SIDENAV_WIDTH = 76;

const ITEMS = [
  { key: "builder", img: "nav-builder.webp", label: "組牌" }, // 白エール上的 hololive 標誌（裁自 hY01-001）
  { key: "tournament", icon: "🏆", label: "大賽牌組" },
  { key: "meta", icon: "📊", label: "環境分析" },
  { key: "rules", icon: "📖", label: "規則 Q&A" },
];

export const LINKS = {
  feedback: "https://mail.google.com/mail/?view=cm&fs=1&to=holotcgtw.feedback@gmail.com&su=HoloTCG意見回饋&body=請在此填寫你的意見～",
  translator: "https://www.facebook.com/HoONeko",
  copyright: "https://github.com/TETSUNekko/holotcgtw_online/blob/main/COPYRIGHT.md",
};

const SOURCES = [
  { label: "hololive OFFICIAL CARD GAME", note: "卡片資料・卡圖", href: "https://hololive-official-cardgame.com/" },
  { label: "鳳凰貓 Bushiroad Card Gamer", note: "中文翻譯卡圖", href: LINKS.translator },
  { label: "Deck Log", note: "官方牌組代碼", href: "https://decklog.bushiroad.com/" },
  { label: "ブシナビ", note: "大賽結果", href: "https://www.bushi-navi.com/" },
];

// 最新一則更新公告的日期（changelog 最後一筆，例「12/14 更新內容 : ...」）
const lastUpdate = (changelog[changelog.length - 1] || "").match(/(\d{1,2}\/\d{1,2})/)?.[1];

const FOOT_BTN = {
  width: 64, padding: "7px 0 6px", borderRadius: 10, cursor: "pointer",
  border: "none", outline: "none", background: "transparent", color: "#8b7aa0",
  display: "flex", flexDirection: "column", alignItems: "center", gap: 3,
  textDecoration: "none", fontFamily: "inherit", transition: "background .15s, color .15s",
};
const hoverOn = e => { e.currentTarget.style.background = "#1e1730"; e.currentTarget.style.color = "#c4b5d9"; };
const hoverOff = e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "#8b7aa0"; };

function AboutPanel({ onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const onDown = e => { if (ref.current && !ref.current.contains(e.target) && !e.target.closest?.("[data-about-btn]")) onClose(); };
    const onKey = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [onClose]);

  const a = { color: "#d8c8ee", textDecoration: "none" };
  return (
    <div ref={ref} style={{
      position: "fixed", left: SIDENAV_WIDTH + 8, bottom: 12, width: 320, zIndex: 10003,
      background: "#1a1428", border: "1px solid #3d3155", borderRadius: 12,
      boxShadow: "0 10px 30px #000a", padding: "14px 16px", color: "#c9b8e0", fontSize: 12.5, lineHeight: 1.6,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <div style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0, backgroundColor: "#fff",
          backgroundImage: `url(${import.meta.env.BASE_URL}favicon.png)`, backgroundSize: "135%", backgroundPosition: "center 45%" }} />
        <div>
          <div style={{ fontWeight: 700, color: "#e9d5ff", fontSize: 14 }}>HoloTCG 繁中卡表生成器</div>
          {lastUpdate && (
            <div style={{ fontSize: 11.5, color: "#8b7aa0", display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#22c55e", boxShadow: "0 0 6px #22c55e" }} />
              最後更新 {lastUpdate}
            </div>
          )}
        </div>
      </div>

      <div style={{ color: "#8b7aa0", fontSize: 11.5, marginBottom: 12 }}>
        非營利玩家自製工具，僅供自用與測試，禁止商業用途；生成的卡表不可作為官方比賽用。<br />
        卡片資料 © 2016 COVER Corp. / hololive OFFICIAL CARD GAME<br />
        本站程式與自製翻譯保留權利，未經同意請勿轉載或商用（<a href={LINKS.copyright} target="_blank" rel="noopener noreferrer" style={a}>版權聲明</a>）
      </div>

      <div style={{ color: "#f4c842", fontWeight: 700, fontSize: 12, marginBottom: 6 }}>資料來源</div>
      <div style={{ display: "grid", gap: 4, marginBottom: 12 }}>
        {SOURCES.map(s => (
          <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" style={a}
            onClick={() => track("about_link", { value: s.label })}
            onMouseEnter={e => e.currentTarget.style.color = "#c084fc"} onMouseLeave={e => e.currentTarget.style.color = "#d8c8ee"}>
            ・{s.label} <span style={{ color: "#6f6285", fontSize: 11 }}>{s.note}</span>
          </a>
        ))}
      </div>

      <a href={LINKS.feedback} target="_blank" rel="noopener noreferrer" onClick={() => track("feedback")}
        style={{ display: "block", textAlign: "center", padding: "7px 0", borderRadius: 8,
          border: "1px solid #6b3fa0", background: "#2d1e40", color: "#c084fc", textDecoration: "none", fontWeight: 600 }}>
        💬 意見回饋
      </a>
    </div>
  );
}

export default function SideNav({ active, onNavigate }) {
  const [about, setAbout] = useState(false);
  return (
    <nav style={{
      width: SIDENAV_WIDTH, flexShrink: 0, height: "100vh",
      background: "#120e1a", borderRight: "1px solid #2d2440",
      display: "flex", flexDirection: "column", alignItems: "center",
      padding: "14px 0", gap: 6,
    }}>
      {/* 網站頭像（同 favicon），滑鼠移上去會晃一下；點了回首頁（組牌） */}
      <div className="sidenav-logo" title="HoloTCG 繁中卡表生成器・回到首頁" role="button"
        onClick={() => { if (active !== "builder") { track("nav_logo_home"); onNavigate("builder"); } }} style={{ cursor: "pointer",
        width: 48, height: 48, borderRadius: 14, marginBottom: 14, flexShrink: 0,
        backgroundColor: "#fff", backgroundImage: `url(${import.meta.env.BASE_URL}favicon.png)`,
        backgroundSize: "135%", backgroundPosition: "center 45%", backgroundRepeat: "no-repeat",
        border: "2px solid #6b3fa0", boxShadow: "0 4px 14px #7c3aed44",
      }} />

      {ITEMS.map(it => {
        const on = active === it.key;
        return (
          <button key={it.key}
            onClick={() => { if (!on) { track(`nav_${it.key}`); onNavigate(it.key); } }}
            style={{
              width: 64, padding: "10px 0 8px", borderRadius: 10, cursor: on ? "default" : "pointer",
              border: "none", outline: "none",
              background: on ? "#2d1e40" : "transparent",
              color: on ? "#e9d5ff" : "#8b7aa0",
              display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
              position: "relative", transition: "background .15s, color .15s",
            }}
            onMouseEnter={e => { if (!on) hoverOn(e); }}
            onMouseLeave={e => { if (!on) hoverOff(e); }}
          >
            {on && <span style={{ position: "absolute", left: -6, top: 10, bottom: 10, width: 3, borderRadius: 2, background: "#c084fc" }} />}
            {it.img
              ? <img src={`${import.meta.env.BASE_URL}${it.img}`} alt="" style={{ width: 24, height: 24, borderRadius: "50%", opacity: on ? 1 : 0.8 }} />
              : <span style={{ fontSize: 22, lineHeight: 1 }}>{it.icon}</span>}
            <span style={{ fontSize: 12, fontWeight: on ? 700 : 500 }}>{it.label}</span>
          </button>
        );
      })}

      {/* 底部：意見回饋／翻譯圖／關於 */}
      <div style={{ flex: 1 }} />
      <div style={{ width: 44, height: 1, background: "#2d2440", margin: "4px 0" }} />
      <a href={LINKS.feedback} target="_blank" rel="noopener noreferrer" style={FOOT_BTN} title="意見回饋"
        onClick={() => track("feedback")} onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
        <span style={{ fontSize: 17, lineHeight: 1 }}>💬</span>
        <span style={{ fontSize: 11 }}>意見回饋</span>
      </a>
      <a href={LINKS.translator} target="_blank" rel="noopener noreferrer" style={FOOT_BTN} title="翻譯圖：鳳凰貓 Bushiroad Card Gamer"
        onClick={() => track("translator_link")} onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
        <img src={`${import.meta.env.BASE_URL}hooneko.webp`} alt="鳳凰貓" style={{ width: 26, height: 26, borderRadius: "50%", border: "1px solid #4a3f5c", objectFit: "cover" }} />
        <span style={{ fontSize: 11 }}>翻譯圖</span>
      </a>
      <button data-about-btn style={{ ...FOOT_BTN, ...(about ? { background: "#2d1e40", color: "#e9d5ff" } : {}) }}
        onClick={() => { setAbout(v => !v); if (!about) track("open_about"); }}
        onMouseEnter={e => { if (!about) hoverOn(e); }} onMouseLeave={e => { if (!about) hoverOff(e); }}>
        <span style={{ position: "relative", fontSize: 17, lineHeight: 1 }}>
          ℹ️
          {lastUpdate && <span style={{ position: "absolute", top: -2, right: -5, width: 7, height: 7, borderRadius: "50%",
            background: "#22c55e", boxShadow: "0 0 6px #22c55e" }} />}
        </span>
        <span style={{ fontSize: 11 }}>關於</span>
      </button>
      <div style={{ fontSize: 9.5, color: "#5d5272", textAlign: "center", lineHeight: 1.3, marginTop: 2 }}>
        © 2016<br />COVER Corp.
      </div>

      {about && <AboutPanel onClose={() => setAbout(false)} />}
    </nav>
  );
}
