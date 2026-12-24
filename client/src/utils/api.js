// src/utils/api.js
// 單一後端入口：本地用 localhost，其餘用 Railway（deck-api-server）
const API_BASE =
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    ? "http://localhost:3001"
    : "https://deck-api-server-production.up.railway.app";

export { API_BASE };

export const BUSY_MESSAGE = "目前使用人數較多，請稍後再試";

/** 失敗的回應轉成 Error；429（同一 IP 太頻繁）與 503（伺服器滿載）標記 busy，讓畫面顯示 BUSY_MESSAGE */
export function httpFailure(name, res) {
  return Object.assign(new Error(`${name} failed: HTTP ${res.status}`), { busy: res.status === 429 || res.status === 503 });
}

/** 官方 Deck Log 匯入（5 碼或 6 碼） */
export async function importDecklog(code) {
  const url = `${API_BASE}/import-decklog/${String(code).toUpperCase()}`;
  const res = await fetch(url); // 不帶 credentials / mode，避免多餘預檢
  if (!res.ok) throw httpFailure("import-decklog", res);
  return res.json();
}

/** 本站分享代碼（6 碼）讀取 */
export async function loadDeck(code) {
  const url = `${API_BASE}/load/${String(code).toUpperCase()}`;
  const res = await fetch(url);
  if (!res.ok) throw httpFailure("load", res);
  return res.json();
}

/** 六碼：儲存（自動產碼），回 { code } */
export async function saveDeck(payload) {
  const res = await fetch(`${API_BASE}/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw httpFailure("save", res);
  return res.json(); // => { code: "ABC123" }
}
