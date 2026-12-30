// Deck Log 對照清單：把目前的牌組列成卡號＋張數，一鍵複製卡號，讓使用者自己到官方 Deck Log 登錄。
// 只提供清單與連結，不連線、不操作 Deck Log（官方條款禁止自動化工具）
import React, { useEffect, useMemo, useState } from "react";
import { webpUrlFromKey } from "../../utils/imageIndex";
import { track } from "../../utils/track";

const SITES = [["國際站", "https://decklog-en.bushiroad.com/ja/create?c=108"], ["日本站", "https://decklog.bushiroad.com/create?c=9"]];
const STORE = "holotcg.decklogDone"; // 切去 Deck Log 時手機可能會重新載入本站，所以進度要存起來
// 進度只屬於同一副牌：牌組有任何變動就從頭來，寧可重勾也不要讓人漏登錄
const readDone = (deck) => {
  try { const s = JSON.parse(localStorage.getItem(STORE)); return new Set(s.deck === deck ? s.done : []); } catch { return new Set(); }
};

const group = (cards) => {
  const m = new Map();
  cards.forEach(c => { const r = m.get(c.key); if (r) r.n++; else m.set(c.key, { key: c.key, id: c.id, name: c.name, version: c.version, n: 1 }); });
  // 稀有度在前、異圖編號在後（_02_U、_U_02 都顯示「U 02」），同卡號的不同異圖才分得出來
  return [...m.values()].map(r => ({ ...r, mark: `${r.key}x${r.n}`,
    rarity: (r.version || "").split("_").filter(Boolean).sort((a, b) => /^\d/.test(a) - /^\d/.test(b)).join(" ") }));
};

export default function DeckLogHelper({ oshiCards, deckCards, energyCards, onClose }) {
  const sections = useMemo(() => [
    ["推しホロメン", "主推卡", group(oshiCards)], ["メインデッキ", "主卡組", group(deckCards)], ["エールデッキ", "能量卡", group(energyCards)],
  ].filter(([, , rows]) => rows.length), [oshiCards, deckCards, energyCards]);
  const rows = sections.flatMap(([, , r]) => r);

  const deck = rows.map(r => r.mark).sort().join();
  const [done, setDone] = useState(() => readDone(deck));
  const [last, setLast] = useState(null);
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify({ deck, done: [...done] })); } catch { /* 存不了就只在這次有效 */ } }, [deck, done]);
  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const mark = (m, on) => setDone(prev => { const s = new Set(prev); if (on) s.add(m); else s.delete(m); return s; });
  const copy = async (r) => {
    try { await navigator.clipboard.writeText(r.id); } catch { window.prompt("無法自動複製，請手動複製卡號", r.id); }
    setLast(r.mark);
    mark(r.mark, true);
  };
  const finished = rows.filter(r => done.has(r.mark)).length;

  return (
    <div className="dlh-back" onClick={onClose}>
      <div className="dlh" role="dialog" aria-label="Deck Log 對照清單" onClick={e => e.stopPropagation()}>
        <div className="dlh-head">
          <b>📋 Deck Log 對照</b>
          {rows.length > 0 && <span>{finished} / {rows.length} 種</span>}
          <button type="button" aria-label="關閉" onClick={onClose}>✕</button>
        </div>
        {rows.length === 0 ? <p className="dlh-tip">目前沒有牌組。先組好牌組或載入代碼，再回來這裡。</p> : (<>
          <div className="dlh-links">
            <span>開啟官方組牌頁</span>
            {SITES.map(([label, url]) => <a key={url} href={url} target="_blank" rel="noopener noreferrer" onClick={() => track("decklog_open")}>{label} ↗</a>)}
          </div>
          <details className="dlh-tip">
            <summary>怎麼用</summary>
            點「複製」後，到 Deck Log 的關鍵字欄位貼上、照張數加入，再回來複製下一張。複製過的會自動打勾，也可以自己取消。全部加完後在 Deck Log 儲存，就會拿到官方代碼。
          </details>
          <div className="dlh-list">
            {sections.map(([ja, zh, list]) => (
              <section key={ja}>
                <h3>{zh}<small>{ja}</small><span>{list.reduce((s, r) => s + r.n, 0)} 張</span></h3>
                {list.map(r => (
                  <div key={r.key} className="dlh-row" data-done={done.has(r.mark)} data-last={last === r.mark}>
                    <input type="checkbox" checked={done.has(r.mark)} onChange={e => mark(r.mark, e.target.checked)} aria-label={`${r.id} 已登錄`} />
                    <img src={webpUrlFromKey(r.key)} alt="" loading="lazy" />
                    <div className="dlh-info">
                      <div><b>{r.id}</b>{r.rarity && <i>{r.rarity}</i>}</div>
                      <div className="dlh-name">{r.name}</div>
                      {/^hBD/.test(r.id) && <div className="dlh-warn">生日卡，Deck Log 查不到</div>}
                    </div>
                    <span className="dlh-n">×{r.n}</span>
                    <button type="button" aria-label={`複製卡號 ${r.id}`} onClick={() => copy(r)}>{last === r.mark ? "已複製" : "複製"}</button>
                  </div>
                ))}
              </section>
            ))}
          </div>
          <div className="dlh-foot"><button type="button" disabled={!finished} onClick={() => { setDone(new Set()); setLast(null); }}>全部取消勾選</button></div>
        </>)}
      </div>
    </div>
  );
}
