// S 稀有度＝閃卡，但官方卡圖看不出來，所以在圖上疊一層 CSS 彩虹光澤（不改圖檔）。
// 父層要有 position: relative；想要滑過時掃光，父層加 className="foil-host"。
import React from "react";

// _S、_S_02、_S_2、_02_S 都是 S；_SR／_SY／_SEC 不是
export const isFoil = (version) => /^(_\d+)?_S(_\d+)?$/.test((version || "").replace(".png", ""));

// animated：持續掃光（放大檢視用）；badgeBottom：左下角「S」標記離底部的距離；badge={false} 不顯示標記
export default function FoilOverlay({ version, animated = false, badge = true, badgeBottom = 4 }) {
  if (!isFoil(version)) return null;
  return (
    <div className={`foil${animated ? " foil-animated" : ""}`} aria-hidden="true">
      <div className="foil-face">
        {badge && <span className="foil-badge" style={{ bottom: badgeBottom }}>S</span>}
      </div>
    </div>
  );
}
