// src/utils/proxyPdf.js
// 代牌列印用 PDF：A4 直式、每頁 3×3、卡片 63×88 mm、含裁切標示。
// 自己寫最基本的 PDF 結構，不另外裝套件；尺寸是絕對值，不受瀏覽器列印設定影響。

const PAGE = { w: 210, h: 297 };
const CARD = { w: 63, h: 88 };
export const COLS = 3, ROWS = 3, PER_PAGE = COLS * ROWS;
const X0 = (PAGE.w - CARD.w * COLS) / 2; // 10.5
const Y0 = (PAGE.h - CARD.h * ROWS) / 2; // 16.5
const MARK_GAP = 1.5, MARK_LEN = 5;      // 裁切標示離卡片的距離與長度

const pt = (mm) => +(mm * 72 / 25.4).toFixed(3);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const line = (x1, y1, x2, y2) => `${pt(x1)} ${pt(PAGE.h - y1)} m ${pt(x2)} ${pt(PAGE.h - y2)} l S`;
const text = (x, y, size, s) => `BT /F1 ${size} Tf ${pt(x)} ${pt(PAGE.h - y)} Td (${s.replace(/[\\()]/g, "\\$&")}) Tj ET`;

// 座標都用 mm、原點在左上；輸出時才轉成 PDF 的 pt、左下原點
function pageContent(slots, no, total) {
  const cols = Math.min(slots.length, COLS), rows = Math.ceil(slots.length / COLS);
  const right = X0 + cols * CARD.w, bottom = Y0 + rows * CARD.h;
  const out = slots.map((img, i) => {
    const x = X0 + (i % COLS) * CARD.w, y = Y0 + Math.floor(i / COLS) * CARD.h;
    return `q ${pt(CARD.w)} 0 0 ${pt(CARD.h)} ${pt(x)} ${pt(PAGE.h - y - CARD.h)} cm /I${img} Do Q`;
  });
  // 每張卡外框的淡灰細線：用剪刀剪時可以沿著剪
  out.push("0.7 G 0.2 w");
  slots.forEach((_, i) => {
    const x = X0 + (i % COLS) * CARD.w, y = Y0 + Math.floor(i / COLS) * CARD.h;
    out.push(`${pt(x)} ${pt(PAGE.h - y - CARD.h)} ${pt(CARD.w)} ${pt(CARD.h)} re S`);
  });
  // 四周的裁切標示：用尺和美工刀時對齊這些線
  out.push("0 G 0.5 w");
  range(cols + 1).forEach(c => {
    const x = X0 + c * CARD.w;
    out.push(line(x, Y0 - MARK_GAP - MARK_LEN, x, Y0 - MARK_GAP), line(x, bottom + MARK_GAP, x, bottom + MARK_GAP + MARK_LEN));
  });
  range(rows + 1).forEach(r => {
    const y = Y0 + r * CARD.h;
    out.push(line(X0 - MARK_GAP - MARK_LEN, y, X0 - MARK_GAP, y), line(right + MARK_GAP, y, right + MARK_GAP + MARK_LEN, y));
  });
  // 上緣 50 mm 比例尺：印完量一下就知道有沒有被縮放。內建字型沒有中文，只能放英數
  out.push(line(X0, 6, X0 + 50, 6), line(X0, 5, X0, 7), line(X0 + 50, 5, X0 + 50, 7), "0.35 g");
  out.push(text(X0 + 52, 7, 7, "50 mm  -  Print at 100% (Actual size)"));
  out.push(text(X0, 292, 7, "PROXY - for personal playtesting only. Not for sale, not tournament legal.  Cards (c) 2016 COVER Corp."));
  out.push(text(PAGE.w - X0 - 8, 292, 7, `${no} / ${total}`));
  return out.join("\n");
}

// images：[{ jpeg: Uint8Array, w, h }]；slots：每一格要放第幾張圖。同一張圖只存一份。
export function buildProxyPdf(images, slots) {
  const enc = new TextEncoder();
  const parts = [], offsets = [];
  let size = 0;
  const push = (d) => { const b = typeof d === "string" ? enc.encode(d) : d; parts.push(b); size += b.length; };
  const obj = (n, dict, stream) => {
    offsets[n] = size;
    push(`${n} 0 obj\n${dict}\n`);
    if (stream) { push("stream\n"); push(stream); push("\nendstream\n"); }
    push("endobj\n");
  };

  const pages = range(Math.ceil(slots.length / PER_PAGE)).map(i => slots.slice(i * PER_PAGE, (i + 1) * PER_PAGE));
  const imgObj = (i) => 4 + i, pageObj = (i) => 4 + images.length + i * 2;

  push("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>");
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageObj(i)} 0 R`).join(" ")}] >>`);
  obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  images.forEach((im, i) => obj(imgObj(i),
    `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>`, im.jpeg));
  pages.forEach((s, i) => {
    const used = [...new Set(s)].map(k => `/I${k} ${imgObj(k)} 0 R`).join(" ");
    obj(pageObj(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(PAGE.w)} ${pt(PAGE.h)}] /Contents ${pageObj(i) + 1} 0 R /Resources << /Font << /F1 3 0 R >> /XObject << ${used} >> >> >>`);
    const c = enc.encode(pageContent(s, i + 1, pages.length));
    obj(pageObj(i) + 1, `<< /Length ${c.length} >>`, c);
  });
  const xref = size;
  push(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  push(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

// 卡圖是 webp，PDF 不支援，先畫到畫布轉成 JPEG（透明圓角補白）
export async function loadAsJpeg(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const cv = document.createElement("canvas");
  cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const g = cv.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(img, 0, 0);
  const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.93));
  if (!blob) throw new Error("toBlob failed");
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height };
}
