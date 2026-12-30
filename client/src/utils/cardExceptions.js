// src/utils/cardExceptions.js
// 卡片列表的例外名單。key 的格式同 imageIndex：`{卡號}{版本}@{資料夾}`

// 不顯示在列表：實際上不存在的版本，或跟別的檔案重複的圖。
// 卡圖檔與 imageIndex 都要留著，舊牌組和舊分享代碼可能還在用這些 key。
export const HIDDEN_KEYS = new Set([
  "hPR-002_C@hPR",
  "hPR-002_U@hPR",
  "hBP01-070_P@hPR",
  "hBP05-061_RR@hBP05",
  "hBP05-061_SR@hBP05",
  "hBP05-061_UR@hBP05",
]);

// 列表會把「卡號＋版本」相同的卡合併成一張（同圖復刻）。
// 這幾張檔名跟別彈撞名，但卡圖不同，要各自顯示。
export const DISTINCT_KEYS = new Set([
  "hBP03-044_SR@2025Live_Set",
  "hBP03-055_SR@2025Live_Set",
  "hBP06-019_SR@hCO02",
  "hBP09-012_SR@hCO02",
  "hBP09-075_SR@hCO02",
  "hBP06-059_SR@hCO03",
  "hBP01-050_U_02@hBP01",
  "hBP01-081_RR_02@hBP01",
]);
