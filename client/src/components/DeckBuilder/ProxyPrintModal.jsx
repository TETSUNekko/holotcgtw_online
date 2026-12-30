// src/components/DeckBuilder/ProxyPrintModal.jsx
// 列印代牌：把牌組排成 A4 每頁 9 張的 PDF（排版在 utils/proxyPdf.js）。樣式沿用 .dlh-*
import React, { useEffect, useMemo, useState } from "react";
import { webpUrlFromKey } from "../../utils/imageIndex";
import { buildProxyPdf, loadAsJpeg, PER_PAGE } from "../../utils/proxyPdf";
import { track } from "../../utils/track";

const MAX = 99;
const group = (cards) => {
  const m = new Map();
  cards.forEach(c => { const r = m.get(c.key); if (r) r.n++; else m.set(c.key, { key: c.key, id: c.id, name: c.name, version: (c.version || "").replace(/^_/, "").replace(".png", ""), n: 1 }); });
  return [...m.values()];
};

export default function ProxyPrintModal({ oshiCards, deckCards, energyCards, onClose }) {
  const sections = useMemo(() => [
    ["主推卡", group(oshiCards)], ["主卡組", group(deckCards)], ["能量卡", group(energyCards)],
  ].filter(([, rows]) => rows.length), [oshiCards, deckCards, energyCards]);
  const rows = sections.flatMap(([, r]) => r);
  const [counts, setCounts] = useState(() => Object.fromEntries(rows.map(r => [r.key, r.n])));
  const [progress, setProgress] = useState(null); // null＝沒在產生，數字＝已處理的卡圖數

  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const sum = (list) => list.reduce((s, r) => s + counts[r.key], 0);
  const total = sum(rows);
  const setOne = (k, n) => setCounts(c => ({ ...c, [k]: Math.max(0, Math.min(MAX, n)) }));
  const setAll = (list, on) => setCounts(c => ({ ...c, ...Object.fromEntries(list.map(r => [r.key, on ? r.n : 0])) }));

  const make = async () => {
    const use = rows.filter(r => counts[r.key] > 0);
    setProgress(0);
    try {
      const images = new Array(use.length);
      let next = 0;
      const worker = async () => {
        while (next < use.length) {
          const i = next++;
          images[i] = await loadAsJpeg(webpUrlFromKey(use[i].key));
          setProgress(p => p + 1);
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      const url = URL.createObjectURL(buildProxyPdf(images, use.flatMap((r, i) => Array(counts[r.key]).fill(i))));
      const a = document.createElement("a");
      a.href = url;
      a.download = `HoloTCG代牌_${total}張.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000); // 手機可能會先開預覽，太早釋放會打不開
      track("proxy_pdf", { value: total });
    } catch {
      alert("有卡圖讀取失敗，請檢查網路後再試一次");
    } finally {
      setProgress(null);
    }
  };

  const kinds = rows.filter(r => counts[r.key] > 0).length;
  return (
    <div className="dlh-back" onClick={onClose}>
      <div className="dlh" role="dialog" aria-label="列印代牌" onClick={e => e.stopPropagation()}>
        <div className="dlh-head">
          <b>🖨 列印代牌</b>
          {total > 0 && <span>{total} 張・A4 共 {Math.ceil(total / PER_PAGE)} 頁</span>}
          <button type="button" aria-label="關閉" onClick={onClose}>✕</button>
        </div>
        {rows.length === 0 ? <p className="dlh-tip">目前沒有牌組。先組好牌組或載入代碼，再回來這裡。</p> : (<>
          <p className="dlh-tip">列印時縮放請選「<b>100%／實際大小</b>」，不要選「符合頁面」。每張 63 × 88 mm，一頁 9 張，附裁切標示。代牌僅供個人練習，不可販售，也不能用於正式比賽。</p>
          <div className="dlh-list">
            {sections.map(([title, list]) => (
              <section key={title}>
                <h3>{title}
                  <button type="button" className="px-all" onClick={() => setAll(list, sum(list) === 0)}>{sum(list) === 0 ? "照牌組張數" : "全部不印"}</button>
                  <span>{sum(list)} 張</span></h3>
                {list.map(r => (
                  <div key={r.key} className="dlh-row" data-done={counts[r.key] === 0}>
                    <img src={webpUrlFromKey(r.key)} alt="" loading="lazy" />
                    <div className="dlh-info">
                      <div><b>{r.id}</b><i>{r.version}</i></div>
                      <div className="dlh-name">{r.name}</div>
                    </div>
                    <div className="px-step">
                      <button type="button" aria-label={`${r.id} 少印一張`} disabled={!counts[r.key]} onClick={() => setOne(r.key, counts[r.key] - 1)}>−</button>
                      <span>{counts[r.key]}</span>
                      <button type="button" aria-label={`${r.id} 多印一張`} disabled={counts[r.key] >= MAX} onClick={() => setOne(r.key, counts[r.key] + 1)}>＋</button>
                    </div>
                  </div>
                ))}
              </section>
            ))}
          </div>
          <button type="button" className="px-go" disabled={!total || progress !== null} onClick={make}>
            {progress !== null ? `產生中… ${progress} / ${kinds}` : total ? "下載 PDF" : "請先選擇要印的卡"}
          </button>
        </>)}
      </div>
    </div>
  );
}
