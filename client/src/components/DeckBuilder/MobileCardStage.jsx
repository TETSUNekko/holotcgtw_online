// src/components/DeckBuilder/MobileCardStage.jsx
import FoilOverlay from "../FoilOverlay";
import { ChevronLeft, ChevronRight } from "lucide-react";
import React, { useLayoutEffect, useRef, useState } from "react";

const CARD_RATIO = 400 / 559;    // 卡圖寬高比
const BAR = 28;                  // 長條寬度。卡圖右邊固定留這麼寬，收起時長條不會壓到卡圖
const TRANS_RATIO = 1120 / 1080; // 翻譯圖寬高比
const TRANS_SCALE = 0.84;        // 翻譯圖寬度＝卡圖寬度的幾成（高度約佔卡圖下方六成）

const FRAME = 3;                 // 翻譯圖外圍的細框
const DROP = 12;                 // 翻譯圖往下超出卡圖的距離，看起來才像浮在上面

// 手機版卡片詳細資訊的圖片區：卡圖依螢幕放到最大，翻譯圖疊在右下。
// 左側長條往右拖＝收起、往左拖＝打開，點一下也能切換。
// 翻譯圖是譯者的設計，要完整照原樣顯示：不裁切、不改色、不遮住來源標示。
// 卡圖大小只看螢幕，跟有沒有翻譯圖、是否收起都無關，翻卡時比例才不會跳動。
export default function MobileCardStage({ imageUrl, transUrl, onTransError, version }) {
  const stageRef = useRef(null);
  const [size, setSize] = useState(null);
  const [open, setOpen] = useState(true);
  const [dragX, setDragX] = useState(null); // 拖曳中的位移（px），null＝沒在拖
  const drag = useRef(null);

  useLayoutEffect(() => {
    const el = stageRef.current;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  let content = null;
  if (size) {
    const cardW = Math.floor(Math.min(size.w - BAR, (size.h - DROP) * CARD_RATIO));
    const cardH = Math.floor(cardW / CARD_RATIO);
    // 手機橫放：高度不夠但左右很空，直接並排，不用疊
    const sideW = Math.floor(cardH * TRANS_RATIO);
    const sideBySide = size.w >= cardW + 8 + sideW;
    const transW = Math.floor(cardW * TRANS_SCALE);
    const closedX = transW + FRAME;
    const x = dragX ?? (open ? 0 : closedX);
    const still = dragX === null ? undefined : "none";
    // 只裁右邊，陰影才不會被切掉；收起時裁到 0，翻譯圖才不會從長條右邊露出來
    const clip = `inset(-40px ${-8 * (1 - x / closedX)}px -40px -40px)`;

    const onDown = (e) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { startX: e.clientX, from: open ? 0 : closedX, x: open ? 0 : closedX, moved: false };
    };
    const onMove = (e) => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      if (!d.moved && Math.abs(dx) < 6) return;
      d.moved = true;
      d.x = Math.max(0, Math.min(closedX, d.from + dx));
      setDragX(d.x);
    };
    const onUp = () => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      setDragX(null);
      if (!d.moved) setOpen(o => !o);
      // 往目標方向拖超過 1/5 就算數，不用拖到底
      else setOpen(d.from === 0 ? d.x < closedX * 0.2 : d.x < closedX * 0.8);
    };
    const onCancel = () => { drag.current = null; setDragX(null); };

    const transImg = (w) => (
      // key：換卡時重建，備援圖的狀態不會留到下一張
      <img key={transUrl} src={transUrl} alt="翻譯圖" onError={onTransError} draggable={false}
        style={{ width: w, height: Math.floor(w / TRANS_RATIO), flex: "0 0 auto", display: "block", borderRadius: 8 }} />
    );

    content = (
      <div className="trans-clip" style={{ position: "relative", flex: "0 0 auto", display: "flex", gap: 8, marginBottom: DROP, clipPath: clip, transition: still,
        transform: transUrl ? undefined : `translateX(${BAR / 2}px)`, // 沒有翻譯圖時把右邊的留白平均分到兩側
        width: sideBySide ? cardW + 8 + sideW : cardW + BAR, height: cardH }}>
        <div style={{ position: "relative", width: cardW, height: cardH, flex: "0 0 auto" }}>
          <img src={imageUrl} alt="原圖" draggable={false}
            style={{ width: "100%", height: "100%", objectFit: "contain", borderRadius: 14, display: "block" }} />
          <FoilOverlay version={version} animated />
        </div>
        {transUrl && sideBySide && transImg(sideW)}
        {transUrl && !sideBySide && (
          <div className="trans-panel" style={{ bottom: -DROP, padding: `${FRAME}px ${FRAME}px ${FRAME}px 0`, transform: `translateX(${x}px)`, transition: still }}>
            <button type="button" className="trans-bar" style={{ width: BAR }}
              aria-label={open ? "收起翻譯圖" : "打開翻譯圖"} aria-expanded={open}
              onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
              onClick={(e) => { if (e.detail === 0) setOpen(o => !o); /* 鍵盤操作；手指與滑鼠由 pointer 事件處理 */ }}>
              <i />
              {open ? <ChevronRight size={18} strokeWidth={2.5} /> : <ChevronLeft size={18} strokeWidth={2.5} />}
              <span>翻譯</span>
              <i />
            </button>
            {transImg(transW)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={stageRef} style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", margin: "6px 0 0" }}>
      {content}
    </div>
  );
}
