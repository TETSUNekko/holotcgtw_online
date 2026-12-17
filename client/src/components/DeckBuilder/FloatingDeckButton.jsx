// 手機版「我的牌組」浮動按鈕：像 iPhone 輔助觸控，可以拖到想要的位置，
// 放開後自動貼齊左／右邊，位置存在 localStorage（fabPos）。點一下（沒拖動）才是開關牌組。
import React, { useEffect, useRef, useState } from "react";
import { Folder, X } from "lucide-react";

const SIZE = 60;
const MARGIN = 14;      // 貼邊時離螢幕邊緣的距離
const DRAG_PX = 6;      // 移動超過這個距離才算拖曳，否則當作點擊
const STORE = "fabPos";

const clampY = (y) => Math.min(window.innerHeight - SIZE - MARGIN, Math.max(MARGIN + 60, y));

function loadPos() {
  try {
    const p = JSON.parse(localStorage.getItem(STORE));
    if (p && (p.side === "left" || p.side === "right") && typeof p.y === "number") return { side: p.side, y: clampY(p.y) };
  } catch { /* 沒存過或格式不對就用預設 */ }
  return { side: "right", y: clampY(window.innerHeight - SIZE - 24) };
}

export default function FloatingDeckButton({ open, count = 0, onToggle }) {
  const [pos, setPos] = useState(loadPos);
  const [drag, setDrag] = useState(null); // 拖曳中的即時座標 { x, y }
  const start = useRef(null);

  // 旋轉螢幕／網址列收合造成高度改變時，把按鈕拉回畫面內
  useEffect(() => {
    const h = () => setPos(p => ({ ...p, y: clampY(p.y) }));
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);

  const restX = pos.side === "left" ? MARGIN : window.innerWidth - SIZE - MARGIN;

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { px: e.clientX, py: e.clientY, x: restX, y: pos.y, moved: false };
  };
  const onPointerMove = (e) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.px, dy = e.clientY - s.py;
    if (!s.moved && Math.hypot(dx, dy) < DRAG_PX) return;
    s.moved = true;
    setDrag({
      x: Math.min(window.innerWidth - SIZE, Math.max(0, s.x + dx)),
      y: Math.min(window.innerHeight - SIZE, Math.max(0, s.y + dy)),
    });
  };
  const onPointerUp = () => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (!s.moved) { onToggle(); return; }
    if (drag) {
      const next = { side: drag.x + SIZE / 2 < window.innerWidth / 2 ? "left" : "right", y: clampY(drag.y) };
      setPos(next);
      localStorage.setItem(STORE, JSON.stringify(next));
    }
    setDrag(null);
  };

  return (
    <button
      aria-label={open ? "收起牌組" : "我的牌組"}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { start.current = null; setDrag(null); }}
      style={{
        position: "fixed", left: drag ? drag.x : restX, top: drag ? drag.y : pos.y,
        zIndex: 9999, width: SIZE, height: SIZE, borderRadius: "50%", padding: 0,
        background: "#3d2d55", border: "1px solid #6b3fa0", color: "#e9d5ff",
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        boxShadow: drag ? "0 10px 28px rgba(0,0,0,0.6)" : "0 4px 20px rgba(0,0,0,0.4)",
        opacity: drag ? 0.9 : 1, transform: drag ? "scale(1.08)" : "none",
        transition: drag ? "none" : "left .25s ease, top .25s ease, transform .15s",
        touchAction: "none", userSelect: "none", WebkitUserSelect: "none", cursor: "pointer",
      }}
    >
      {open
        ? <><X size={20} /><span style={{ fontSize: 9, marginTop: 2 }}>收起</span></>
        : <><Folder size={20} /><span style={{ fontSize: 9, marginTop: 2 }}>我的牌組</span></>}
      {!open && count > 0 && (
        <span style={{
          position: "absolute", top: -2, right: -2, minWidth: 20, height: 20, padding: "0 5px", boxSizing: "border-box",
          borderRadius: 10, background: "#7c3aed", color: "#fff", fontSize: 11, fontWeight: 700,
          display: "flex", alignItems: "center", justifyContent: "center", border: "1.5px solid #1a1625",
        }}>{count}</span>
      )}
    </button>
  );
}
