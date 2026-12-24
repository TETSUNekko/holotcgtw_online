import './index.css';
import App from './App.jsx';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// 部署新版後，舊分頁要載入的分頁程式（大賽、環境、Q&A）已不存在，會變成空白頁：重新整理一次換成新版。
// 一分鐘內只做一次，避免網路有問題時一直重整；sessionStorage 不能用時就不重整
window.addEventListener("vite:preloadError", () => {
  try {
    if (Date.now() - Number(sessionStorage.getItem("preload_reload_at")) < 60000) return;
    sessionStorage.setItem("preload_reload_at", String(Date.now()));
    location.reload();
  } catch { /* 維持原樣 */ }
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
// 卡圖快取（只快取 webpcards，不快取 app 本身）
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}
