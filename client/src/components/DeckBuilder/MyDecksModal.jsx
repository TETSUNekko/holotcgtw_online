// src/components/DeckBuilder/MyDecksModal.jsx —— 本機多牌組存檔
import React, { useRef, useState } from "react";
import { listDecks, saveDeck, removeDeck, renameDeck, makeBackup, readBackup, planRestore, restoreDecks } from "../../utils/deckStorage";
import { byKey } from "../../utils/imageIndex";
import { track } from "../../utils/track";

const fmt = (ts) => {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

function MyDecksModal({ current, onLoad, onClose }) {
  const [decks, setDecks] = useState(listDecks);
  const [name, setName] = useState("");
  const fileRef = useRef(null);
  const refresh = () => setDecks(listDecks());

  const total = current.oshi.length + current.deck.length + current.energy.length;

  const doSave = () => {
    const n = name.trim();
    if (!n) return;
    if (decks.some(d => d.name === n) && !window.confirm(`已經有「${n}」了，要覆寫嗎？`)) return;
    if (!saveDeck(n, current)) { alert("❌ 儲存失敗，瀏覽器可能不允許本機儲存（無痕模式？）"); return; }
    setName("");
    refresh();
  };

  const doBackup = () => {
    const url = URL.createObjectURL(new Blob([makeBackup()], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `holotcgtw-牌組備份-${fmt(Date.now()).slice(0, 10).replaceAll("/", "-")}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // iOS Safari 會先跳出確認視窗，太早釋放會下載失敗
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    track("deck_backup");
  };

  const doRestore = async (e) => {
    const file = e.target.files[0];
    e.target.value = ""; // 清掉才能再選同一個檔案
    if (!file) return;
    try {
      const { decks: incoming, bad, exportedAt } = await readBackup(file);
      const { added, renamed } = planRestore(incoming);
      const skipped = incoming.length - added.length;
      const unknown = added.flatMap(d => [...d.oshi, ...d.deck, ...d.energy]).filter(k => !byKey[k]).length;
      const notes = [
        renamed && `・其中 ${renamed} 副跟現有牌組同名但內容不同，名稱會加上「（備份）」`,
        skipped && `・略過 ${skipped} 副：已經有同名且內容相同的牌組`,
        bad && `・略過 ${bad} 副：內容不正確`,
        unknown && `・有 ${unknown} 張卡本站目前沒有卡圖，會保留並顯示「缺圖」`,
      ].filter(Boolean).map(s => `\n${s}`).join("");
      if (!added.length) { alert(`沒有需要新增的牌組。${notes}`); return; }
      const when = exportedAt ? `（${fmt(exportedAt)} 備份）` : "";
      if (!window.confirm(`會新增 ${added.length} 副牌組${when}，現有的牌組不會改變。${notes}\n\n要還原嗎？`)) return;
      const done = restoreDecks(incoming);
      if (!done) { alert("❌ 瀏覽器的儲存空間不足，沒有還原任何牌組；現有的牌組沒有改變。請刪除一些牌組後再試。"); return; }
      refresh();
      track("deck_restore");
      alert(`✅ 已新增 ${done.added.length} 副牌組`);
    } catch (err) {
      alert(`❌ ${err.message}。現有的牌組沒有改變。`);
    }
  };

  const btn = {
    fontSize: "11px", padding: "4px 10px", borderRadius: "12px",
    border: "1px solid #3d3155", background: "#2a2240",
    color: "#c9b8e0", cursor: "pointer", fontFamily: "inherit",
  };

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.75)",
      display: "flex", alignItems: "center", justifyContent: "center", padding: "12px",
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: "#1e1830", border: "1px solid #3d3155", borderRadius: "16px",
        padding: "20px", width: "100%", maxWidth: "460px",
        maxHeight: "85vh", display: "flex", flexDirection: "column",
        boxShadow: "0 24px 64px rgba(0,0,0,0.6)",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
          <span style={{ fontSize: "15px", color: "#c084fc", fontWeight: 600 }}>📁 我的牌組</span>
          <button onClick={onClose} style={{
            background: "none", border: "none", color: "#4a3f5c",
            fontSize: "18px", cursor: "pointer", padding: "0 4px",
          }}>✕</button>
        </div>

        {/* 存檔 */}
        <div style={{ display: "flex", gap: "6px", marginBottom: "6px" }}>
          <input
            value={name} onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === "Enter" && doSave()}
            placeholder={`幫目前這副命名（${total} 張）`}
            style={{
              flex: 1, fontSize: "13px", padding: "7px 12px", borderRadius: "8px",
              border: "1px solid #3d3155", background: "#2a2240",
              color: "#c9b8e0", outline: "none", fontFamily: "inherit",
            }}
          />
          <button onClick={doSave} disabled={!name.trim()} style={{
            ...btn, padding: "7px 14px", fontSize: "13px",
            borderColor: "#6b3fa0", color: "#c084fc", background: "#2d1e40",
            opacity: name.trim() ? 1 : 0.4, cursor: name.trim() ? "pointer" : "not-allowed",
          }}>存檔</button>
        </div>
        <details style={{ fontSize: "11px", color: "#8b7aa0", marginBottom: "8px", lineHeight: 1.6 }}>
          <summary style={{ cursor: "pointer" }}>牌組只存在這個瀏覽器，記得備份</summary>
          清除瀏覽資料後牌組就會不見。要長期保存或換裝置，請下載備份檔，再到新裝置還原（分享代碼只保留 90 天）。<br />
          備份只包含下面已存檔的牌組，編輯中的牌組請先存檔。
        </details>
        <div style={{ display: "flex", gap: "6px", marginBottom: "12px" }}>
          <button onClick={doBackup} disabled={!decks.length} style={{
            ...btn, flex: 1, padding: "9px 10px", fontSize: "13px", borderColor: "#6b3fa0", color: "#c084fc", background: "#2d1e40",
            opacity: decks.length ? 1 : 0.4, cursor: decks.length ? "pointer" : "not-allowed",
          }}>⬇️ 下載備份</button>
          <button onClick={() => fileRef.current.click()} style={{ ...btn, flex: 1, padding: "9px 10px", fontSize: "13px", borderColor: "#6b3fa0", color: "#c084fc", background: "#2d1e40" }}>⬆️ 還原備份</button>
          <input ref={fileRef} type="file" accept=".json,application/json" onChange={doRestore} style={{ display: "none" }} />
        </div>

        {/* 清單 */}
        <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
          {decks.length === 0 ? (
            <p style={{ fontSize: "12px", color: "#3d3155" }}>還沒有存檔的牌組。</p>
          ) : decks.map(d => (
            <div key={d.id} style={{
              padding: "9px 10px", marginBottom: "6px", borderRadius: "10px",
              background: "#231d33", border: "1px solid #2d2440",
              display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap",
            }}>
              <div style={{ flex: 1, minWidth: "130px" }}>
                <div style={{ fontSize: "13px", color: "#c9b8e0", overflowWrap: "anywhere" }}>{d.name}</div>
                <div style={{ fontSize: "10px", color: "#4a3f5c" }}>
                  主推 {d.oshi.length}／主卡 {d.deck.length}／能量 {d.energy.length} · {fmt(d.updated)}
                </div>
              </div>
              <button style={{ ...btn, borderColor: "#2d6e50", color: "#5dbf94", background: "#1a3028" }}
                onClick={() => { onLoad(d); onClose(); }}>載入</button>
              <button style={btn} onClick={() => {
                const n = window.prompt("新名稱", d.name);
                if (n && n.trim()) { renameDeck(d.id, n.trim()); refresh(); }
              }}>改名</button>
              <button style={{ ...btn, color: "#f87171", borderColor: "#5a2a2a" }}
                onClick={() => { if (window.confirm(`刪除「${d.name}」？`)) { removeDeck(d.id); refresh(); } }}>刪除</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default MyDecksModal;
