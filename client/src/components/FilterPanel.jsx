// 篩選面板：所有條件一次攤開、可複選。桌機是搜尋列下方的面板；手機全螢幕並分三頁，每頁不用捲動就看得完
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SERIES_LIST, seriesLabel } from "./seriesList";

export const COLORS = [["white", "白"], ["green", "綠"], ["red", "紅"], ["blue", "藍"], ["purple", "紫"], ["yellow", "黃"], ["colorless", "無色"]];
export const TYPES = [["Oshi", "主推卡"], ["Member", "成員卡"], ["Support", "支援卡"], ["Energy", "能量卡"]];
const GRADES = [["debut", "Debut"], ["1st", "1st"], ["2nd", "2nd"], ["buzz", "Buzz"], ["spot", "Spot"]];
const SUBS = [["item", "Item"], ["event", "Event"], ["tool", "Tool"], ["mascot", "Mascot"], ["fan", "Fan"], ["staff", "Staff"]];
// 順序由站長指定（低到高）；SY 只有能量卡在用，放最後
const VERSIONS = ["C", "OC", "U", "R", "RR", "S", "P", "SR", "OSR", "UR", "OUR", "HR", "SEC", "SY"].map(v => [v, v]);
const EFFECTS = [["Collaboration", "聯動"], ["Bloom", "開花"], ["Gift", "贈禮"]];
// 資料夾名稱當按鈕字，沒有正式編號的另外取短名
const SHORT = { hPR: "PR 卡", hBD24: "生日卡", energy: "能量卡", PC_Set: "PC 套組", "2025Live_Set": "2025 Live", Twin_Wafer: "威化餅" };
const series = SERIES_LIST.filter(s => s.value !== "全部彈數").map(s => [s.value, SHORT[s.value] || s.value, s.label]);
const SERIES_GROUPS = [
  ["補充包", series.filter(([v]) => /^h[BE][PB]\d/.test(v))],
  ["起始牌組", series.filter(([v]) => /^h[SY][DS]\d/.test(v) && !/^hSS/.test(v))],
];
SERIES_GROUPS.push(["其他", series.filter(s => !SERIES_GROUPS.some(([, l]) => l.includes(s)))]);
// 標籤排成四欄：依分部、期別、組合排，長的佔兩格放最後，整塊才會切齊
const GROUP_TAGS = ["JP", "EN", "ID", "DEV_IS", "0期生", "1期生", "2期生", "3期生", "4期生", "5期生", "Gamers", "ReGLOSS", "FLOW GLOW",
  "Myth", "Promise", "Advent", "Justice", "ID1期生", "ID2期生", "ID3期生", "秘密結社holoX", "玩樂★巡遊隊！"];
const TRAIT_TAGS = ["LIMITED", "歌", "畫", "酒", "鳥", "獸耳", "海", "料理", "射手", "嬰兒", "語言學", "半精靈", "夏季", "魔法", "食物", "香菇",
  "文化", "恐龍", "Buzz商品", "HoloWitch", "白上的角色", "菈米的酒", "小夜璃實驗室", "卡埃拉的武器"];
// 佔兩格的標籤：角色專用的四個排成兩列剛好填滿；其他的全形字算 2、半形算 1，超過 10 才佔
const WIDE_TAGS = ["白上的角色", "菈米的酒", "小夜璃實驗室", "卡埃拉的武器"];
const isWide = (s) => WIDE_TAGS.includes(s) || [...s].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 2 : 1), 0) > 10;

const LABELS = Object.fromEntries([
  ...TYPES.map(([v, l]) => ["type:" + v, l]), ...GRADES.map(([v, l]) => ["grade:" + v, l]), ...SUBS.map(([v, l]) => ["sub:" + v, l]),
  ...COLORS.map(([v, l]) => ["color:" + v, l]), ...EFFECTS.map(([v, l]) => ["effect:" + v, l]), ...series.map(([v, l]) => ["series:" + v, l]),
]);
export const filterLabel = (k, v) => k === "tag" ? `#${v}` : LABELS[`${k}:${v}`] || v;

const COLOR_HEX = { red: "#ef4444", white: "#f1f5f9", blue: "#3b82f6", green: "#22c55e", yellow: "#facc15", purple: "#a855f7", colorless: "#9ca3af" };
export function ColorDot({ color, size = 11 }) {
  const hex = COLOR_HEX[color];
  return <span style={{
    display: "inline-block", width: size, height: size, borderRadius: "50%", flexShrink: 0, boxSizing: "border-box",
    background: color === "colorless" ? "transparent" : hex, border: color === "colorless" ? `2px dashed ${hex}` : "none",
  }} />;
}

function Group({ title, k, options, cols, filters, onToggle, onHint }) {
  return (
    <div className="flt-group" role="group" aria-label={title}>
      <div className="flt-title">{title}</div>
      <div className="flt-options" style={cols && { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {options.map(([v, label, hint]) => (
          <button key={v} type="button" className={k === "tag" && isWide(label) ? "flt flt-wide" : "flt"} aria-pressed={filters[k].includes(v)} title={hint}
            onMouseEnter={hint && onHint ? () => onHint(v) : undefined}
            onClick={() => { onToggle(k, v); if (hint) onHint?.(v); }}>
            {k === "color" && <ColorDot color={v} />}{v === "colorless" ? "無" : label}
          </button>
        ))}
      </div>
    </div>
  );
}

const TABS = [["basic", "基本"], ["series", "彈數"], ["tag", "標籤"]];

export default function FilterPanel({ filters, onToggle, onTagAll, onClear, onClose, canClear, resultCount, allTags, mobile }) {
  const [tab, setTab] = useState("basic");
  const [hint, setHint] = useState(null);
  const ref = useRef(null);
  useEffect(() => { ref.current.focus(); }, [mobile]); // 鍵盤 Tab 從面板裡開始
  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const g = { filters, onToggle };
  const show = name => !mobile || tab === name;
  const inTab = { basic: ["type", "grade", "sub", "color", "ver", "effect"], series: ["series"], tag: ["tag"] };

  // allTags 新增的標籤沒排進上面的順序時，補在最後
  const traits = [...TRAIT_TAGS, ...allTags.filter(t => !GROUP_TAGS.includes(t) && !TRAIT_TAGS.includes(t))];
  const panel = (
    <div className={mobile ? "flt-panel flt-mobile" : "flt-panel"} role="dialog" aria-label="篩選卡片" ref={ref} tabIndex={-1}>
      {mobile && (
        <div className="flt-tabs">
          {TABS.map(([v, l]) => {
            const n = inTab[v].reduce((s, k) => s + filters[k].length, 0);
            return <button key={v} type="button" aria-pressed={tab === v} onClick={() => setTab(v)}>{l}{n > 0 && <b>{n}</b>}</button>;
          })}
          <button type="button" className="flt-x" aria-label="關閉篩選" onClick={onClose}>✕</button>
        </div>
      )}
      <div className="flt-body">
        {show("basic") && (
          <div className="flt-col">
            <Group title="種類" cols={4} k="type" options={TYPES} {...g} />
            <Group title="成員階級" cols={5} k="grade" options={GRADES} {...g} />
            <Group title="支援類型" cols={3} k="sub" options={SUBS} {...g} />
            <Group title="顏色" cols={7} k="color" options={COLORS} {...g} />
            <Group title="稀有度" cols={7} k="ver" options={VERSIONS} {...g} />
            <Group title="效果" cols={3} k="effect" options={EFFECTS} {...g} />
          </div>
        )}
        {show("series") && (
          <div className="flt-col flt-series">
            {SERIES_GROUPS.map(([title, options]) => <Group key={title} title={title} k="series" options={options} onHint={setHint} {...g} />)}
            <div className="flt-hint">{hint ? seriesLabel(hint) : mobile ? "點選後會顯示商品全名" : "游標移到編號上會顯示商品全名"}</div>
          </div>
        )}
        {show("tag") && (
          <div className="flt-col">
              <Group title="所屬" cols={4} k="tag" options={GROUP_TAGS.map(t => [t, t])} {...g} />
              <Group title="特徵" cols={4} k="tag" options={traits.map(t => [t, t])} {...g} />
              {filters.tag.length > 1 && (
                <label className="flt-all"><input type="checkbox" checked={filters.tagAll} onChange={e => onTagAll(e.target.checked)} />只看同時有這 {filters.tag.length} 個標籤的卡</label>
              )}
          </div>
        )}
      </div>
      <div className="flt-foot">
        <button type="button" className="flt-clear" disabled={!canClear} onClick={onClear}>清空篩選</button>
        <button type="button" className="flt-done" onClick={onClose}>看 {resultCount} 張卡</button>
      </div>
    </div>
  );
  // 手機版掛到 body，才不會被牌組浮動按鈕蓋住
  return mobile ? createPortal(panel, document.body) : panel;
}
