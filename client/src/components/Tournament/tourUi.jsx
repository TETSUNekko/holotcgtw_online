// 大賽牌組／環境分析共用的樣式與小元件
import React from "react";
import { webpUrlFromKey } from "../../utils/imageIndex";
import { TIERS, keyFor } from "./tournamentData";

export const C = {
  bg: "#15111f", panel: "#1e1830", panel2: "#251d3a", border: "#2d2440", border2: "#3d3155",
  text: "#e9e1f5", sub: "#9b8ab0", accent: "#c084fc", gold: "#f4c842",
};
export const chip = (active, color = C.accent) => ({
  fontSize: 13, padding: "5px 12px", borderRadius: 20, cursor: "pointer", userSelect: "none",
  border: `1px solid ${active ? color : C.border2}`, background: active ? `${color}22` : C.panel,
  color: active ? color : C.sub, whiteSpace: "nowrap", fontFamily: "inherit",
});
export const btn = (color = C.accent) => ({
  fontSize: 13, padding: "7px 14px", borderRadius: 8, cursor: "pointer", fontFamily: "inherit",
  border: `1px solid ${color}88`, background: `${color}1a`, color, whiteSpace: "nowrap",
});

// 單選切換器：一組選項連成一條，比一排獨立按鈕好辨認。options: [{ v, label }]
export function Segmented({ label, options, value, onChange, title }) {
  return (
    <div className="seg" role="group" aria-label={label} title={title}>
      <span className="seg-label">{label}</span>
      <div className="seg-track">
        {options.map(o => <button key={o.v} aria-pressed={o.v === value} onClick={() => onChange(o.v)}>{o.label}</button>)}
      </div>
    </div>
  );
}

export const PERIODS = [
  { v: "14", label: "近 2 週" }, { v: "30", label: "近 1 個月" },
  { v: "90", label: "近 3 個月" }, { v: "all", label: "全部" },
];
export const SIZES = [
  { v: 0, label: "不限人數" }, { v: 16, label: "16 人以上" },
  { v: 32, label: "32 人以上" }, { v: 64, label: "64 人以上" },
];

export const rankLabel = r => (r === 1 ? "冠軍" : r === 2 ? "亞軍" : `第 ${r} 名`);
export const rankColor = r => (r === 1 ? C.gold : r === 2 ? "#cfd6e4" : r <= 4 ? "#d79a6b" : C.sub);

export function CardThumb({ cardNumber, img, size = 44 }) {
  const key = keyFor(cardNumber, img);
  const url = key && webpUrlFromKey(key);
  return url
    ? <img src={url} alt={cardNumber} loading="lazy" style={{ width: size, height: size * 1.4, objectFit: "cover", borderRadius: 4, flexShrink: 0 }} />
    : <div style={{ width: size, height: size * 1.4, borderRadius: 4, background: C.panel2, flexShrink: 0 }} />;
}

export function TierBadge({ tier }) {
  const t = TIERS[tier] || TIERS.C;
  return (
    <span title={`${t.name}：${t.desc}`} style={{
      fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 4,
      color: t.color, border: `1px solid ${t.color}88`, background: `${t.color}1a`, flexShrink: 0,
    }}>{t.label}・{t.name}</span>
  );
}
