import express from 'express';
import cors from 'cors';
import { existsSync, mkdirSync } from 'fs';
import { fetchDecklogData } from './decklog-scraper.cjs';
import path from 'path';
import { randomInt } from 'crypto';
import { isIP } from 'net';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { fileURLToPath } from 'url';
import pg from 'pg';

const { Pool } = pg;

const app = express();
app.disable('x-powered-by');
const PORT = process.env.PORT || 3001;

/* ===================== 1) 全域 CORS ===================== */
const ALLOW_ORIGINS = new Set([
  'https://tetsunekko.github.io',
  'http://localhost:5173',
]);

console.log('[DEBUG] DATABASE_URL set:', Boolean(process.env.DATABASE_URL));

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    return cb(null, ALLOW_ORIGINS.has(origin));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
}));
app.options('*', cors());

/* ===================== 1.5) 每 IP 頻率限制 =====================
   放在 CORS 之後，429 才會帶 CORS header，瀏覽器讀得到錯誤內容。
   Railway 邊緣代理會覆寫 X-Real-IP；X-Forwarded-For 一律不採用，也不要開 trust proxy。
   店家／電信業者會共用 IP，所以上限放寬，重運算另外靠第 5.5 節的全域並行上限保護。 */
const RATE_WINDOW = 10 * 60 * 1000;      // 10 分鐘，時間到全部歸零
const rateHits = new Map();              // "路由|IP" -> 次數
let rateReset = Date.now() + RATE_WINDOW;
setInterval(() => { rateHits.clear(); rateReset = Date.now() + RATE_WINDOW; }, RATE_WINDOW).unref();

let warnedNoIp = false;
function clientIp(req) {
  let ip = (req.get('x-real-ip') || '').trim();
  if (!isIP(ip)) {
    ip = (req.socket.remoteAddress || '').replace(/^::ffff:/i, '');
    // 沒有 X-Real-IP 又來自內網，看到的是代理而不是玩家；寧可不限，也不要把所有人當成同一個 IP
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|f[cd])/i.test(ip)) {
      if (!warnedNoIp) console.warn('[LIMIT] X-Real-IP missing, per-IP limit is OFF');
      warnedNoIp = true;
      return null;
    }
  }
  ip = ip.replace(/^::ffff:(?=\d+\.)/i, '');
  if (isIP(ip) !== 6) return ip;
  // IPv6 用戶通常分到整個 /64，以前 4 段為單位
  const [head, tail] = ip.toLowerCase().split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const full = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return full.slice(0, 4).map(x => parseInt(x, 16).toString(16)).join(':');
}

function rateLimit(name, max) {
  return (req, res, next) => {
    const ip = clientIp(req);
    if (!ip) return next();
    const key = `${name}|${ip}`;
    const n = (rateHits.get(key) || 0) + 1;
    rateHits.set(key, n);
    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - n));
    if (n <= max) return next();
    if (n === max + 1) console.warn(`[LIMIT] ${name} over ${max}`); // 不記 IP
    res.setHeader('Retry-After', Math.max(1, Math.ceil((rateReset - Date.now()) / 1000)));
    return res.status(429).json({ error: 'Too many requests, please try again later' });
  };
}

app.use('/save', rateLimit('save', 200));
app.use('/export-deck', rateLimit('export', 100));
app.use('/import-decklog', rateLimit('import', 60));
app.use('/og', rateLimit('og', 300));
app.use('/d', rateLimit('d', 600));
app.use('/load', rateLimit('load', 600));

/* ===================== 2) 基本中介層 ===================== */
app.use(express.json({ limit: '100kb' })); // 三區各 200 種卡約 30KB

app.use((req, res, next) => {
  console.log(`[REQ] ${req.method} ${req.url} Origin=${req.headers.origin || '-'}`);
  next();
});

/* ===================== 3) 路徑設定 ===================== */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 字體註冊（@napi-rs/canvas 使用 GlobalFonts，內建 Skia 不依賴系統字體）
const fontPath = path.join(__dirname, 'fonts', 'NotoSans.ttf');
console.log('[Font] registering:', fontPath, 'exists:', existsSync(fontPath));
try {
  // 失敗時不會拋錯，只回傳空值，一定要檢查，否則會默默改用系統替代字體
  if (!GlobalFonts.registerFromPath(fontPath, 'NotoSans')) throw new Error('not a valid font file');
  console.log('[Font] registered OK');
} catch (e) {
  console.warn('[Font] registerFont failed:', e.message);
}

// 卡圖 CDN（Cloudflare R2）
const CARDS_CDN = process.env.CARDS_CDN || 'https://pub-9e063c0641df4849b7460815c8ee4a6d.r2.dev/cards';
console.log('[Export] Using CARDS_CDN:', CARDS_CDN);
// R2 沒有的卡圖改讀主站的 webp（主站看得到的卡，這裡一定有）。
// 沿用原彈卡圖的復刻卡、後來補的平行版／PR 卡常常只有 webp 沒傳上 R2，匯出時會變成「?」
const SITE_WEBP = process.env.SITE_WEBP || 'https://tetsunekko.github.io/holotcgtw/webpcards';

// 一定要有逾時：下載卡住會讓產圖名額永遠不釋放
async function fetchImage(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return loadImage(Buffer.from(await r.arrayBuffer()));
}

async function loadCardImage(entry) {
  const file = `${entry.id}${entry.version}`;
  const sources = [`${CARDS_CDN}/${entry.folder}/${file}.png`];
  // 復刻卡（如 hSD21 收錄的 hSD20-008_C）用的是原彈卡圖，R2 只在卡號前綴資料夾有一份，不必重複上傳
  const origin = entry.id.split('-')[0];
  if (origin !== entry.folder) sources.push(`${CARDS_CDN}/${origin}/${file}.png`);
  sources.push(`${SITE_WEBP}/${entry.folder}/${file}.webp`);
  for (const url of sources) {
    try { return await fetchImage(url); } catch {}
  }
  return null;
}

/* ===================== 4) PostgreSQL 連線 ===================== */
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is required');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS deck_codes (
      code      VARCHAR(10) PRIMARY KEY,
      payload   JSONB       NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  console.log('[DB] Table ready');
}

/* ===================== 5) 工具函式 ===================== */
function genShareCode(len = 6) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[randomInt(alphabet.length)];
  return s;
}

function simplifyCards(cards = []) {
  const map = new Map();
  for (const c of cards) {
    if (!c?.key) continue;
    const add = Number.isFinite(c.count) ? Math.max(1, c.count | 0) : 1;
    if (!map.has(c.key)) map.set(c.key, { key: c.key, count: 0 });
    map.get(c.key).count += add;
  }
  return Array.from(map.values());
}

// 例：hBP04-009_P_02@hPR。key 會拼進圖片網址，三段都只能是英數與底線
const KEY_RE = /^(h[A-Za-z]{1,6}\d{0,3}-\d{3})(_[A-Za-z0-9_]{1,20})?@([A-Za-z0-9_]{1,24})$/;
function parseKey(key) {
  const m = typeof key === 'string' && key.match(KEY_RE);
  if (!m) return null;
  return { id: m[1], version: m[2] || '_C', folder: m[3] };
}

const httpError = (status, message) => Object.assign(new Error(message), { status });

// 只擋格式與誇張的數量；未完成或不合規的牌組照樣可以存
const MAX_KINDS = 200, MAX_COUNT = 999;
function readDeck(body) {
  const { oshi = [], deck = [], energy = [] } = body || {};
  for (const [name, cards] of Object.entries({ oshi, deck, energy })) {
    if (!Array.isArray(cards)) throw httpError(400, `${name} must be an array`);
    if (cards.length > MAX_KINDS) throw httpError(400, `${name} has too many cards`);
    let total = 0;
    for (const c of cards) {
      if (!parseKey(c?.key)) throw httpError(400, `Invalid card key in ${name}`);
      const n = c.count ?? 1;
      if (!Number.isInteger(n) || n < 1) throw httpError(400, `Invalid card count in ${name}`);
      total += n;
    }
    if (total > MAX_COUNT) throw httpError(400, `${name} has too many cards`);
  }
  return { oshi, deck, energy };
}

// 本站分享碼固定 6 碼。長度不同但仍是英數的回 404，前端靠這個 404 改當 Deck Log 代碼再查一次
const SHARE_CODE_RE = /^[A-Z0-9]{6}$/i;
function checkShareCode(code) {
  if (SHARE_CODE_RE.test(code)) return;
  throw /^[A-Z0-9]+$/i.test(code) ? httpError(404, 'Code not found') : httpError(400, 'Invalid code');
}

async function cleanExpiredCodes() {
  const result = await pool.query(
    `DELETE FROM deck_codes WHERE created_at < NOW() - INTERVAL '90 days'`
  );
  if (result.rowCount > 0) {
    console.log(`[DB] Cleaned ${result.rowCount} expired codes`);
  }
}

/* ===================== 5.5) 全域並行上限 =====================
   產圖與開瀏覽器很吃記憶體：同時最多 max 個，其餘排隊，排隊滿或等超過 20 秒就回 503。
   名額等 fn 真正結束才釋放，與回應是否已逾時無關。signal 只能取消還在排隊的，開始執行後就讓它做完。 */
function createGate(name, max, maxQueue, maxWait = 20000) {
  let active = 0;
  const queue = [];
  const busy = () => {
    console.warn(`[BUSY] ${name} active=${active} queue=${queue.length}`);
    return httpError(503, 'Server busy, please try again later');
  };
  return async (fn, signal) => {
    if (active < max) active++;
    else {
      if (queue.length >= maxQueue) throw busy();
      await new Promise((resolve, reject) => {
        const done = () => { clearTimeout(timer); signal.removeEventListener('abort', cancel); };
        const leave = (err) => { done(); queue.splice(queue.indexOf(enter), 1); reject(err); };
        const cancel = () => leave(clientGone());
        const enter = () => { done(); resolve(); };
        const timer = setTimeout(() => leave(busy()), maxWait);
        signal.addEventListener('abort', cancel);
        queue.push(enter);
      });
    }
    try {
      return await fn();
    } finally {
      const next = queue.shift();
      if (next) next(); // 名額直接交給下一個，active 不變
      else active--;
    }
  };
}
const renderGate = createGate('render', 2, 10);
const importGate = createGate('import', 2, 6);

const clientGone = () => httpError(499, 'Client closed request'); // 對方已斷線，不會真的送出

// 每個 IP 同時進行（含排隊）的工作數。產圖與匯入各算各的
const ipActive = new Map();              // "名稱|IP" -> 數量
function takeIpSlot(name, req, max) {
  const ip = clientIp(req);
  if (!ip) return () => {};
  const key = `${name}|${ip}`;
  const n = ipActive.get(key) || 0;
  if (n >= max) {
    console.warn(`[LIMIT] ${name} concurrent over ${max}`); // 不記 IP
    throw httpError(429, 'Too many concurrent requests, please try again later');
  }
  ipActive.set(key, n + 1);
  return () => {
    const left = ipActive.get(key) - 1;
    if (left) ipActive.set(key, left);
    else ipActive.delete(key);
  };
}

/* 產圖與匯入都從這裡進佇列。pending 內同一個 key 共用同一份工作，不重複做。
   排隊中斷線就離開；所有等待者都離開，工作才取消。已開始的工作讓它做完（結果會進快取），
   這段時間 IP 名額也不還，否則反覆「開始後斷線」就能繞過上限。 */
async function runJob(req, res, { name, gate, perIp, pending = new Map(), key = '', fn }) {
  if (res.destroyed) throw clientGone();
  const release = takeIpSlot(name, req, perIp);
  try {
    let job = pending.get(key);
    if (!job) {
      job = { waiters: 0, started: false, ctl: new AbortController() };
      pending.set(key, job);
      const drop = () => { if (pending.get(key) === job) pending.delete(key); };
      job.ctl.signal.addEventListener('abort', drop);
      job.promise = gate(() => { job.started = true; return fn(); }, job.ctl.signal).finally(drop);
    }
    job.waiters++;
    return await new Promise((resolve, reject) => {
      const onClose = () => {
        if (job.started) return;
        reject(clientGone());
        if (--job.waiters === 0) job.ctl.abort();
      };
      res.once('close', onClose);
      job.promise.then(resolve, reject).finally(() => res.off('close', onClose));
    });
  } finally {
    release();
  }
}

/* ===================== 6) 健康檢查 ===================== */
app.get('/', (req, res) => res.type('text').send('OK'));
app.get('/healthz', (req, res) => res.json({ ok: true, uptime: process.uptime() }));

/* ===================== 7) 六碼分享 ===================== */
app.post('/save', async (req, res, next) => {
  try {
    const { oshi, deck, energy } = readDeck(req.body);
    const payload = {
      oshi: simplifyCards(oshi),
      deck: simplifyCards(deck),
      energy: simplifyCards(energy),
    };

    let code = genShareCode(6);
    let guard = 0;
    while (guard++ < 50) {
      const { rows } = await pool.query('SELECT 1 FROM deck_codes WHERE code = $1', [code]);
      if (rows.length === 0) break;
      code = genShareCode(6);
    }

    await pool.query(
      'INSERT INTO deck_codes (code, payload) VALUES ($1, $2)',
      [code, JSON.stringify(payload)]
    );

    cleanExpiredCodes().catch(console.error);

    console.log('[SAVE] new share code:', code);
    res.json({ code });
  } catch (e) {
    if (e.status) return next(e);
    console.error('POST /save error:', e);
    res.status(500).json({ error: 'Save failed' });
  }
});

app.get('/load/:code', async (req, res, next) => {
  try {
    const { code } = req.params;
    checkShareCode(code);
    const { rows } = await pool.query(
      'SELECT payload, created_at FROM deck_codes WHERE code = $1',
      [code]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Code not found' });

    const age = Date.now() - new Date(rows[0].created_at).getTime();
    if (age > 90 * 24 * 60 * 60 * 1000) {
      return res.status(404).json({ error: 'Code expired' });
    }

    return res.json(rows[0].payload);
  } catch (e) {
    if (e.status) return next(e);
    console.error('GET /load/:code error:', e);
    res.status(500).json({ error: 'Load failed' });
  }
});

/* ===================== 8) 五碼 decklog 匯入 ===================== */
const importCache = new Map();           // code -> { data, ts }
const importPending = new Map();         // code -> 進行中的工作（見 runJob）
const IMPORT_TTL = 5 * 60 * 1000;
const IMPORT_MAX = 200;

app.get('/import-decklog/:code', async (req, res, next) => {
  try {
    const code = (req.params.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4,10}$/.test(code)) throw httpError(400, 'Invalid Deck Log code');
    console.log('[/import-decklog] hit:', code);

    if (req.query.dry === '1') {
      return res.json({ oshi: [], deck: [], energy: [], _dry: true, code });
    }

    const hit = importCache.get(code);
    if (hit && Date.now() - hit.ts < IMPORT_TTL) return res.json(hit.data);

    // 逾時只結束這次回應；背景抓取仍占著名額，做完會進快取，玩家重試就拿得到
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Decklog fetch timeout')), 45000);
    });
    const job = runJob(req, res, {
      name: 'import', gate: importGate, perIp: 2, pending: importPending, key: code,
      fn: async () => {
        const data = await fetchDecklogData(code);
        importCache.delete(code);
        if (importCache.size >= IMPORT_MAX) importCache.delete(importCache.keys().next().value);
        importCache.set(code, { data, ts: Date.now() });
        return data;
      },
    });
    const data = await Promise.race([job, timeoutPromise]).finally(() => clearTimeout(timer));

    console.log('[/import-decklog] ok', {
      oshi: data.oshi?.length || 0,
      deck: data.deck?.length || 0,
      energy: data.energy?.length || 0,
    });
    return res.json(data);
  } catch (err) {
    console.error('[/import-decklog] fail:', err?.message || err);
    return next(err);
  }
});

/* ===================== 9) 牌組圖輸出（使用 R2 CDN）===================== */
// 牌組圖渲染：POST /export-deck 與分享頁的 OG 預覽圖共用同一份邏輯
async function renderDeckImage({ oshi = [], deck = [], energy = [] }) {
  {
    // 主推卡只能1張才符合官方牌組規則，但匯出圖片是給玩家自由分享用，不在這裡擋，只擋誇張數量避免圖片爆炸
    const MAX_OSHI = 30, MAX_DECK = 50, MAX_ENERGY = 20;
    if (oshi.length > MAX_OSHI || deck.length > MAX_DECK || energy.length > MAX_ENERGY) {
      throw Object.assign(new Error('Card count exceeds limit'), { status: 400 });
    }

    const SCALE = 2; // 2x 解析度，避免模糊
    const canvasW = 1400 * SCALE;
    const cardW = 140 * SCALE, cardH = 196 * SCALE, gap = 12 * SCALE;
    const mainCols = 7;
    const mainRows = Math.ceil((deck.length || 0) / mainCols);
    const energyRows = Math.ceil((energy.length || 0) / 2);

    const oshiCount = oshi.length || 0;
    const oshiTop = 60 * SCALE;
    const oshiBottom = oshiTop + (oshiCount > 0 ? oshiCount * cardH + (oshiCount - 1) * gap : 0);
    const energyBaseY = oshiBottom + 80 * SCALE;

    const footerH = 48 * SCALE; // 底部網址列
    const canvasH = Math.max(
      energyBaseY + energyRows * (cardH * 0.75 + gap) + 100 * SCALE,
      200 * SCALE + mainRows * (cardH + gap)
    ) + footerH;

    const canvas = createCanvas(canvasW, canvasH);
    const ctx = canvas.getContext('2d');

    // 背景圖從 CDN 讀取
    try {
      const bgUrl = `${CARDS_CDN}/backgrounds/wood.jpg`;
      const bgImg = await fetchImage(bgUrl);
      ctx.drawImage(bgImg, 0, 0, canvasW, canvasH);
    } catch (e) {
      console.warn('⚠️ 背景載入失敗，改用灰色背景');
      ctx.fillStyle = '#f5f5f5';
      ctx.fillRect(0, 0, canvasW, canvasH);
    }

    ctx.font = `${20 * SCALE}px NotoSans`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    function drawCardImage(ctx, img, x, y, w, h, count) {
      ctx.save();
      if (img) {
        ctx.drawImage(img, x, y, w, h);
        if (count > 1) {
          const boxW = 38 * SCALE, boxH = 22 * SCALE;
          const boxX = x + w - boxW - 3 * SCALE, boxY = y + h - boxH - 3 * SCALE;
          ctx.fillStyle = 'rgba(0,0,0,0.82)';
          ctx.fillRect(boxX, boxY, boxW, boxH);
          ctx.font = `bold ${14 * SCALE}px NotoSans`;
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(`x${count}`, boxX + boxW / 2, boxY + boxH - 4 * SCALE);
        }
      } else {
        ctx.fillStyle = '#2a2240';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#c084fc';
        ctx.font = `bold ${18 * SCALE}px NotoSans`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', x + w / 2, y + h / 2);
      }
      ctx.restore();
    }

    function drawTitle(ctx, text, x, y) {
      ctx.save();
      ctx.font = `bold ${22 * SCALE}px NotoSans`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4 * SCALE;
      ctx.strokeStyle = 'white';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = 'black';
      ctx.fillText(text, x, y);
      ctx.restore();
    }

    // 所有圖片 URL 與位置先計算好，再並行載入
    const drawJobs = [];

    // OSHI（規則上只能1張，但這裡不擋，多張就往下疊）
    for (let i = 0; i < oshi.length; i++) {
      const entry = parseKey(oshi[i].key);
      if (!entry) continue;
      drawJobs.push({
        entry,
        x: 40 * SCALE, y: oshiTop + i * (cardH + gap), w: cardW, h: cardH, count: oshi[i].count || 1,
      });
    }

    // MAIN
    for (let i = 0; i < deck.length; i++) {
      const entry = parseKey(deck[i].key);
      if (!entry) continue;
      const col = i % mainCols, row = Math.floor(i / mainCols);
      drawJobs.push({
        entry,
        x: 300 * SCALE + col * (cardW + gap), y: 60 * SCALE + row * (cardH + gap),
        w: cardW, h: cardH, count: deck[i].count || 1,
      });
    }

    // ENERGY
    const smallW = 110 * SCALE, smallH = 155 * SCALE;
    for (let i = 0; i < energy.length; i++) {
      const entry = parseKey(energy[i].key);
      if (!entry) continue;
      const col = i % 2, row = Math.floor(i / 2);
      drawJobs.push({
        entry,
        x: 40 * SCALE + col * (smallW + gap), y: energyBaseY + 40 * SCALE + row * (smallH + gap),
        w: smallW, h: smallH, count: energy[i].count || 1,
      });
    }

    // 並行載入背景 + 所有卡片圖
    const bgUrl = `${CARDS_CDN}/backgrounds/wood.jpg`;
    const [bgResult, ...imgResults] = await Promise.all([
      fetchImage(bgUrl).catch(() => null),
      ...drawJobs.map(job => loadCardImage(job.entry)),
    ]);

    // 畫背景
    if (bgResult) {
      ctx.drawImage(bgResult, 0, 0, canvasW, canvasH);
    } else {
      ctx.fillStyle = '#f5f5f5';
      ctx.fillRect(0, 0, canvasW, canvasH);
    }

    // 畫標題
    drawTitle(ctx, `OSHI (${oshi.reduce((a, c) => a + (c.count || 1), 0)})`, 40 * SCALE, 20 * SCALE);
    drawTitle(ctx, `MAIN (${deck.reduce((a, c) => a + (c.count || 1), 0)})`, 300 * SCALE, 20 * SCALE);
    drawTitle(ctx, `ENERGY (${energy.reduce((a, c) => a + (c.count || 1), 0)})`, 40 * SCALE, energyBaseY);

    // 依序畫卡片（圖已載入好，純 canvas 操作）
    drawJobs.forEach((job, i) => {
      drawCardImage(ctx, imgResults[i], job.x, job.y, job.w, job.h, job.count);
    });

    // 底部網址列（NotoSans 沒有中文字，只能用英數）
    ctx.fillStyle = 'rgba(26,22,37,0.88)';
    ctx.fillRect(0, canvasH - footerH, canvasW, footerH);
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${20 * SCALE}px NotoSans`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText('HoloTCG Deck Builder', 40 * SCALE, canvasH - footerH / 2);
    ctx.fillStyle = '#c4b2ff';
    ctx.textAlign = 'right';
    ctx.fillText(SITE_URL.replace(/^https?:\/\/|\/$/g, ''), canvasW - 40 * SCALE, canvasH - footerH / 2);

    return await canvas.encode('png');
  }
}

app.post('/export-deck', async (req, res, next) => {
  try {
    const deck = readDeck(req.body);
    const buf = await runJob(req, res, {
      name: 'export', gate: renderGate, perIp: 2, fn: () => renderDeckImage(deck),
    });
    res.setHeader('Content-Type', 'image/png');
    return res.end(buf);
  } catch (err) {
    return next(err);
  }
});

/* ===================== 9.5) 分享頁：OG 預覽（Discord / Twitter / LINE）=====================
   GitHub Pages 是靜態站，沒辦法針對不同代碼吐不同的 og:image，
   所以分享連結指向這裡：本路由回一頁帶 OG meta 的 HTML，再把人導回網站。 */
const SITE_URL = process.env.SITE_URL || 'https://tetsunekko.github.io/holotcgtw/';
const ogCache = new Map();               // code -> { buf, ts }
const OG_TTL = 60 * 60 * 1000;           // 1 小時
const OG_MAX_BYTES = 100 * 1024 * 1024;  // 一張圖 4～12MB，用總大小算，不能用張數
let ogBytes = 0;
const ogPending = new Map();             // code -> 進行中的工作（見 runJob）

async function loadPayload(code) {
  const { rows } = await pool.query(
    'SELECT payload FROM deck_codes WHERE code = $1', [code]
  );
  return rows[0]?.payload || null;
}

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

app.get('/og/:code.png', async (req, res, next) => {
  try {
    const code = (req.params.code || '').trim().toUpperCase();
    checkShareCode(code);
    const hit = ogCache.get(code);
    if (hit && Date.now() - hit.ts < OG_TTL) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.end(hit.buf);
    }

    const payload = await loadPayload(code);
    if (!payload) return res.status(404).json({ error: 'Code not found' });

    // 請求多半來自 Discord／LINE 的爬蟲，許多玩家共用同一個 IP，所以放寬到 6；
    // 完全不限的話，單一 IP 就能占滿產圖佇列（2＋10）
    const buf = await runJob(req, res, {
      name: 'og', gate: renderGate, perIp: 6, pending: ogPending, key: code,
      fn: async () => {
        const buf = await renderDeckImage({
          oshi: payload.oshi || [], deck: payload.main || payload.deck || [], energy: payload.energy || [],
        });
        const drop = (k) => { ogBytes -= ogCache.get(k)?.buf.length || 0; ogCache.delete(k); };
        drop(code);
        ogCache.set(code, { buf, ts: Date.now() });
        ogBytes += buf.length;
        // 超過上限就丟掉最舊的（Map 是插入順序）
        while (ogBytes > OG_MAX_BYTES) drop(ogCache.keys().next().value);
        return buf;
      },
    });

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.end(buf);
  } catch (err) {
    return next(err);
  }
});

app.get('/d/:code', async (req, res, next) => {
  try {
    const code = (req.params.code || '').trim().toUpperCase();
    const payload = SHARE_CODE_RE.test(code) ? await loadPayload(code) : null;
    const target = `${SITE_URL}?code=${encodeURIComponent(code)}`;

    if (!payload) {
      return res.status(404).type('html').send(
        `<!doctype html><meta charset="utf-8"><title>找不到牌組</title>` +
        `<p>找不到代碼 ${esc(code)}，可能已過期（代碼保存 90 天）。</p>` +
        `<p><a href="${esc(SITE_URL)}">回到 HoloTCG Online</a></p>`
      );
    }

    const n = (a) => (a || []).reduce((s, c) => s + (c.count || 1), 0);
    const title = `HoloTCG 牌組 ${code}`;
    const desc = `主推 ${n(payload.oshi)} 張・主卡組 ${n(payload.main || payload.deck)} 張・能量 ${n(payload.energy)} 張`;
    // 沒開 trust proxy，req.protocol 在 Railway 上會是 http，改看代理帶的 header
    const proto = req.get('x-forwarded-proto') === 'https' ? 'https' : req.protocol;
    const img = `${proto}://${req.get('host')}/og/${encodeURIComponent(code)}.png`;

    res.type('html').send(`<!doctype html>
<html lang="zh-TW"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:url" content="${esc(target)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(img)}">
<meta http-equiv="refresh" content="0; url=${esc(target)}">
</head><body>
<p>正在開啟牌組 ${esc(code)}…　<a href="${esc(target)}">沒有自動跳轉請點這裡</a></p>
</body></html>`);
  } catch (err) {
    return next(err);
  }
});

/* ===================== 10) 全域錯誤處理 ===================== */
app.use((err, req, res, next) => {
  const status = err?.status;
  if ((status >= 400 && status < 500) || status === 503) {
    if (status === 503 || status === 429) res.setHeader('Retry-After', 10);
    return res.status(status).json({ error: err.message });
  }
  console.error('[ERR]', err?.stack || err?.message || err);
  res.status(500).json({ error: 'Server error' });
});

/* ===================== 11) 啟動 ===================== */
async function start() {
  await initDB();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Deck server running on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});