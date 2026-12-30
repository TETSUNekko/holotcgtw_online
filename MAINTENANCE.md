# HoloTCG Online 維護備忘錄

## 📌 目前進度（2026-12-30 整理）

**2026-12-30 上線**
- 篩選改成複選、[Deck Log 對照模式](#deck-log-對照模式2026-12-30)。
- 卡片資料：隱藏 6 個不存在或重複的版本、顯示 8 張被合併的不同卡圖、修正 `hBP04-074_P_02`、補 `hBP01-070_P_03`、更新 hBP10-025／076 翻譯圖。
- 網域首頁改成立即轉址到 `/holotcgtw/`。

**2026-12-24 上線**（細節見後面各段）
- 搜尋與分享：規則 Q&A 靜態頁 488 頁、主推環境靜態頁 27 頁、首頁簡介與標題、分享預覽圖、匯出圖網址列。
- 牌組備份與還原（「我的牌組／備份」）。
- 畫面：說明文字收合（標題旁的「!」）、移除 S 卡左下角的 S 標記、匯出圖換字體。
- 資料：大賽與 Q&A 資料改由本站自己的 `data/` 提供；`自動部署網站` workflow 啟用。
- 後端：頻率與併發限制、輸入驗證、移除可覆寫牌組的 API。
- 版權聲明頁、總管與部門分工（[CLAUDE.md](CLAUDE.md)、`.claude/agents/`）。

**接下來**
- [x] 排程觸發的自動部署：12/25～12/30 每天都成功。
- [ ] R2 的 `cards/hPR/hBP04-074_P_02.png` 仍是舊的錯圖，要覆蓋（順便上傳 `hBP01-070_P_03.png`），否則匯出的牌組圖會用到錯圖。`fetch-r2-missing.cjs` 只找缺圖，找不出這種錯圖。
- [ ] 前置條件已達成，可依「改成私有 repo」段落執行。
- [ ] iPhone 實機測試備份檔的下載與還原（目前只用電腦版 Chrome 模擬手機測過）。
- [ ] puppeteer 24 → 26、Docker 基底映像固定版本（要在 Linux 容器驗證）。
- [ ] 手機版大賽頁的使用率數字右側被裁掉（390px 寬）。

## 🏆 大賽牌組（2026-12-14 新增）

工具列「🏆 大賽牌組」開啟，網址 `#tournament`、單一牌組 `#tournament/牌組代碼`（可分享）。
元件在 [client/src/components/Tournament/](client/src/components/Tournament/)，lazy load，不影響首頁載入。

**資料流程**
1. ブシナビ（官方大賽報名平台）內部 API `https://api-user.bushi-navi.com/api/user/...`
   - **必帶 header `X-Accept-Version: v1`**，否則一律 404。hOCG 的 `game_title_id=10`。
   - `/event/result/list?game_title_id[]=10&limit=100&offset=N` → 賽事列表（新→舊）
   - `/event/result/detail/{event_id}` → 名次。格式有兩種：`primary_result`（一般）與 `grouped_rankings`（分組賽，如 WGP），
     結構都是 `{組別: {team_id: {rank, team_name, team_member:[{player_name, deck_recipe_id, deck_param1(推し名)}]}}}`。
2. Deck Log `POST https://decklog.bushiroad.com/system/app/api/view/{代碼}` → `p_list`（推し）、`list`（主牌組）、`sub_list`（吶喊），
   每張含 `img`（例 `hBP08/hBP01-062_C_02.png`）可直接對到本站 imageIndex key（`COMMON/` → `energy`）。
3. [fetch-tournaments.cjs](fetch-tournaments.cjs) 串起來，輸出到 `tournament-data/`（main 分支 gitignore）：
   `index.json`（賽事＋名次＋推し卡號）、`decks-YYYY-MM.json`（該月牌組）、`cache-*.json`（續抓用快取）。
4. GitHub Actions [tournament-data.yml](.github/workflows/tournament-data.yml) 每天台灣 03:00 增量更新，
   force-push 到 **`tournament-data` 分支**（只留一個 commit，不會撐大 repo 歷史）。
5. 網站讀的是**自己網域的 `data/`**（2026-12-24 起，不再讀 raw.githubusercontent）：建置前 [fetch-data.mjs](client/scripts/fetch-data.mjs)
   把 `index.json`、`decks-*.json`、`qa.json` 放進 `client/public/data/`（gitignore），Vite 再複製到 `dist/data/`。`cache-*.json` 不會帶出去。
   - 來源：有設 `TOURNAMENT_DATA_DIR` 就讀該資料夾（自動部署用），否則用本機 git 從 `origin` 抓分支（repo 公開或私有都可以，私有時 git 要已登入）。拿不到就建置失敗。
   - `npm run dev` 也會先抓一次，失敗只警告、沿用上次的資料。
   - ⚠️ **資料要重新部署才會更新**。每天由「自動部署網站」處理；它停掉的話，網站的大賽資料也會停在最後一次部署。瀏覽器快取約 10 分鐘。

**⚠️ ブシナビ API 非公開，務必低頻率**：腳本單執行緒、每次請求間隔 ≥ 2 秒（程式內下限 1.5 秒），收到 403 會自動停止。
不要調低間隔或平行化。若哪天 API 改版／被擋，大賽頁會顯示「讀取失敗」，但組牌功能完全不受影響。

**賽事等級**（`tierOf()`，依系列名稱判斷）：S＝WGP 決勝、エクストリーマーカップ Final、Grand Stage；
A＝エリア予選、ぐるっとツアー、トリオチャレンジ、ブルームカップDX；B＝ブルームカップ、セレクションカップ；C＝エントリーカップ（及其他未列出的賽事）。
沒有任何賽事的等級，篩選按鈕會自動隱藏（`TournamentView.jsx` 的 `shownTiers`），抓到資料後會自動出現。
出現新的大型賽事名稱時，記得來這裡補規則。

**常用指令**
```bash
node fetch-tournaments.cjs                    # 增量（有資料時只回頭檢查近 30 天）
node fetch-tournaments.cjs --since=2026-06-14 # 指定起始日
# 本機預覽：用本機資料夾取代網站的 data/
npx http-server tournament-data -p 5180 --cors   # 另開一個終端機
cd client && VITE_TOURNAMENT_BASE=http://localhost:5180/ npx vite
```
- 主辦單位通常賽後幾天才公布名次：30 天內「沒有名次」的賽事每天會重抓。
- Deck Log 上未公開的牌組會記成 `null`，前端顯示「未公開」。
- 本站沒有卡圖的卡，牌組畫面會提示並在匯入時略過 → 補圖流程同新彈。
- 2026-12-15 首次回填完成：752 場、5836 副牌組、6596 次請求，約 4 小時。
  拿全部牌組用到的卡圖版本跟本站比對，補齊 19 個缺漏版本（webp＋JSON＋R2 都補了）：
  hEB01 特殊エール `hY01~06-001_S`（放 `energy/`）、`hEB01-001~003_OUR/_SEC`、PR 推し `hBP04-002_P` 等 7 張。
  比對方式：把 `decks-*.json` 每張卡的 `img` 拆成「卡號＋版本」，跟 `imageIndex.json` 的 key 比，之後偶爾重跑一次即可。
- ⚠️ `update-versions.cjs` 的 VERSION_ORDER 不認得 `_OSR/_OUR`，會把 `_SEC` 排第一（＝預設圖變了），
  hEB01 推し已手動改回 `["_OSR.png", "_OUR.png", "_SEC.png"]`。

**📖 規則 Q&A**（2026-12-15 新增，`#rules`、`#rules/搜尋字`）：[RulesView.jsx](client/src/components/Tournament/RulesView.jsx)，
資料由 [fetch-qa.cjs](fetch-qa.cjs) 抓官方網站，輸出 `tournament-data/qa.json`（跟大賽資料同一個分支）。
- 來源：規則類 `/rules/question/faq/`（一頁，依 `<h3>` 分 4 類）＋卡片類 `/cardlist/?id=N&faq`
  （從 `/rules/question/card?ex=彈數` 取得「有 Q&A 的卡」清單，同卡號不同版本只抓一頁；同一條 Q&A 依編號去重）。
- **不要碰 `/rules/question/search/`**：那是有 reCAPTCHA 的搜尋表單，空搜尋也拿不到結果。
- 全部抓一次約 530 次請求、20 分鐘（間隔 2 秒，403／429 自動停止）。workflow 每週（UTC 週日）跑一次，
  手動執行 workflow 時勾「qa」可強制更新；Q&A 抓失敗不影響大賽資料推送（`continue-on-error`）。
- **中日切換**：右上「中文／日本語」（存 localStorage `rulesLang`，預設中文）；每條另有「看日文原文／看中文翻譯」單條切換。
  頁面標語寫明「中文為本站翻譯，以官方日文原文為準」。相關卡顯示本站中文卡名＋卡圖，
  **點卡片開放大圖**（共用組牌頁的 ZoomModal：卡圖＋翻譯圖，←→／方向鍵切換同一條的其他相關卡，Esc 關閉），
  搜尋框右側 ✕ 一鍵清除；上方「官方規則文件」連結名稱跟著語言切換（中文／日文擇一顯示）；搜尋可用中文或日文內容、
  中文卡名（`nameIndex` 比對 searchKeywords）、卡號、Q 編號、中文術語（`GLOSSARY` 對應日文）。
- **中文翻譯**存在 repo 根目錄 [qa-zh.json](qa-zh.json)（`{Q編號: {h, q, a}}`，2026-12-15 由 Claude 全部 816 條翻完）。
  `h` 是翻譯當時官方原文的 hash（忽略空白）。fetch-qa 抓完會用它合併：hash 相同 → 附上 `zh`；
  **官方改了原文** → 標 `zhStale`，頁面顯示「官方原文已更新，譯文待更新」並仍可看日文；沒翻過的新 Q&A 顯示「尚未翻譯」＋日文。
- **補翻新 Q&A 的流程**（每週有新 Q&A 時）：
  1. 先讓 workflow 抓好最新 `qa.json`（或本機 `node fetch-qa.cjs`），放在 `tournament-data/qa.json`
  2. `node qa-translate-prep.cjs <暫存資料夾>` → 只挑「未翻／原文已變」的，每 40 條切一個 `in-NN.txt`（卡名已替換成本站中文名）
  3. 翻譯成 `out-<起始Q編號>.jsonl`，一行一條 `{"no":N,"q":"…","a":"…"}`
  4. `node qa-translate-merge.cjs <暫存資料夾>` → 寫回 `qa-zh.json` 並更新本機 `qa.json`，最後 commit `qa-zh.json`
- **翻譯用語**（跟本站卡片翻譯一致）：ホロメン→成員、推しホロメン→主推成員、推しスキル→主推技能、推しステージスキル→主推舞台技能、
  アーツ→藝能、エール→聲援、アーカイブ→存檔區／放進存檔區、**ホロパワー→holo之力**、コラボ→聯動、ブルーム／Bloom→開花、
  ギフト→贈禮、センター／コラボ／バック→中心／聯動／後備、ダウン→擊倒、ライフ→生命、お休み→休息、バトンタッチ→交棒、
  特殊ダメージ→特殊傷害、マスコット→吉祥物、ツール→道具、ファン→粉絲、エクストラ→Extra、チェックタイミング→檢查時機。
  技能／藝能名「」內保留官方日文；沒有本站中文名的支援卡（例〈凸待ち〉〈ホロキャップ〉）保留日文。
  ⚠️ 部分卡的 searchKeywords 中文欄放的是效果文字（hBP01-030/031、hBP01-113/116/117/120/121/126、hBP02-080/085/097），
  prep 與 `cardLabel` 都用 `okName` 擋掉，改用日文名。
- 解析靠官方 HTML class：`qa-List_Item`、`qa-List_Ttl`（Q編號＋日期）、`qa-List_Txt-Q/-A`、`relation`（関連カード）。
  官方改版導致抓到 0 條時先檢查這幾個 class。`node -e "require('./fetch-qa.cjs').parseQA(html)"` 可離線測試。
- 官方規則文件（規則書、構築規則、勘誤、違規處理、玩家指南）只放連結到官方頁面，不轉載 PDF。

**📊 環境分析**（2026-12-15 新增，`#meta`、`#meta/推し卡號`）：[MetaView.jsx](client/src/components/Tournament/MetaView.jsx)，
統計邏輯在 [metaStats.js](client/src/components/Tournament/metaStats.js)（純函式，可以直接用 node import 驗算）。
共用樣式／卡圖縮圖抽到 `tourUi.jsx`，大賽頁和環境分析頁都從那裡 import。
- 雜訊過濾：只算 16 人以上賽事（可切 32）；卡片統計以 Deck Log 代碼去重（同副牌連打多場只算一次）；
  獨立牌組 < 10 副的推し不做卡片統計；卡片依卡號合併不分版本。
- 分級門檻：核心 ≥ 80%、常用 ≥ 40%、彈性＝其餘全部列出（`TIER_CORE`／`TIER_COMMON`，頁面說明文字會自動帶入）。
- 卡片下方已有平均張數，所以不顯示 ×N；代表牌組功能使用者覺得不需要，已移除。
- 每週使用率走勢圖使用者覺得不需要，已移除。
- **環境切換**（2026-12-22）：「一般環境」和每一屆「卡墊賽」（セレクションカップ，只能用指定商品的卡）分開統計。
  用官方 `series` 判斷（`isLimited`），不看店家自訂標題；先行／振替場次併入同一屆（`limitedCups`，間隔 > 40 天算下一屆），新的一屆會自動出現。
- **奪冠率**（2026-12-22）：進前 8 後拿冠軍的比例，平均 12.5%。只算個人、不分組、剛好一個冠軍的賽事（`titleEligible`），
  進前 8 少於 30 次不顯示；「高於／低於平均」用 95% Wilson 區間判斷。
  ブシナビ只公布前 8 名的名次，**沒有每輪對戰紀錄**，所以算不出牌組互相對戰的勝率，不要用名次先後冒充。
- 頁首有「資料僅供參考」聲明（日本環境、不代表最強構築）。
- 2026-12-15 驗算：近 30 天 Moona 145 副，核心卡 hBP09-059 採用率頁面與 node 獨立計算都是 100%；吶喊平均 20.00 張。
- 卡名用 `cardLabel()`：成員＝中文名＋階級；支援卡的 searchKeywords 是 [英文類別, 日文類別, 日文名, 中文名]，
  不能用 `zhName()`（會拿到「イベント」），沒有中文名時退回日文名。
- 從環境分析點「看牌組」會跳到 `#tournament/代碼`，關閉後透過 `deckReturnHash` 回到原本的分析頁。

**左側選單**（2026-12-15 新增）：[SideNav.jsx](client/src/components/SideNav.jsx)，桌機版固定在最左邊（寬 76px，`SIDENAV_WIDTH`），
切換「組牌／大賽牌組／環境分析／規則 Q&A」，新頁面加在 `ITEMS`。手機版改用工具列按鈕（`onTournament`／`onMeta`／`onRules`）。大賽頁的 fixed 外框用 `left` 讓出選單寬度。
手機版（寬 < 620）不顯示選單，改用工具列的「🏆 大賽牌組」按鈕（桌機版這顆按鈕隱藏）。
選單底部：💬 意見回饋、🎨 翻譯圖（鳳凰貓）、ℹ️ 關於（彈出面板：最後更新日＝`changelog` 最後一筆的日期、免責聲明、版權、資料來源連結 `SOURCES`），最下面小字 © 2016 COVER Corp.。
桌機版工具列原本的「意見回饋／翻譯圖／© 2016」已隱藏（`SearchBar` 的 `showMeta`）。

**手機版整理**（2026-12-16）：
- 工具列：`SearchBar` 收到 `mobile` 就改成獨立的手機版面，共三列。
  1. 搜尋框＋「篩選」開關（有篩選時顯示數量）＋ ☰ 選單。
  2. 牌組工具：可左右滑動，「清空牌組」放在最後，避免誤按。
  3. 代碼輸入＋讀取。
- 「篩選」打開全螢幕面板（基本／彈數／標籤三個分頁），見「篩選條件 ↔ 網址參數」。
- ☰ 選單（`PortalDropdown` 的 `alignEnd`，右緣對齊）放大賽牌組／環境分析／規則 Q&A／意見回饋／翻譯圖／©。
- 桌機版跟手機版共用 `toolButtons`／`codeInput` 這幾段 JSX，改按鈕時兩邊會一起變。
- 下拉選單限制在螢幕寬度內，太長的選項（彈數名稱）會用 … 截斷。
- 返回：手機版沒有左側選單，所以環境分析（總覽頁）和規則 Q&A 的標題列有「← 回到組牌」（`onHome`，只在手機版傳入）。瀏覽器上一頁本來就可以用。
- 卡片詳細資訊（[ZoomModal.jsx](client/src/components/DeckBuilder/ZoomModal.jsx)）顯示卡號、版本和收錄彈數。
  - 彈數是用卡圖所在資料夾（`parseKey(key).folder`）去查 [seriesList.js](client/src/components/seriesList.js) 的 `seriesLabel`。
  - `SERIES_LIST` 已從 SearchBar 搬到這個檔案，**新彈要加在 seriesList.js**。
- ZoomModal 手機版排版：
  - 上方：卡號／彈數。
  - 中間（2026-12-30 改版，[MobileCardStage.jsx](client/src/components/DeckBuilder/MobileCardStage.jsx)）：卡圖依螢幕放到最大，翻譯圖疊在右下，左側長條拖曳或點一下可收放。
    卡圖大小只看螢幕，跟有沒有翻譯圖無關；收放狀態在翻卡時保留，重新點開卡片時恢復打開。手機橫放時改成並排，沒有長條。
    **翻譯圖是譯者的設計，要完整照原樣顯示**：不裁切、不改色、不遮住來源標示。要美化就做在外框（`index.css` 的 `.trans-panel`：細框、亮邊、陰影）。
  - 下方：← 下載／露天／蝦皮 →。左右箭頭不再壓在卡圖上。桌機版維持兩側箭頭。
- 順便修掉 ZoomModal 在 early return 之後才呼叫 `useState` 的 hook 順序問題。

**點卡片看詳細、「＋／－」加減卡**（2026-12-17，取代左上角放大鏡）：
- 卡片列表（[CardArea.jsx](client/src/components/DeckBuilder/CardArea.jsx)）：
  - 點卡片＝開詳細資訊。
  - 右下角紫色「＋」（`.card-add-btn`）＝加一張。
  - 左上角「×N」＝牌組裡這個版本的張數（`deckCounts`，以 key 計）。
- 牌組區（[DeckArea.jsx](client/src/components/DeckBuilder/DeckArea.jsx)）：
  - 點卡片＝開詳細資訊。
  - 右下角紅色「－」（`.card-remove-btn`）＝移除一張。
  - 這個「－」不放右上角，因為右上角有限制卡的「!」。
- 詳細資訊（ZoomModal）收到 `deckCount／onAdd／onRemove` 才顯示「－ 牌組中 N 張 ＋」，所以規則 Q&A 頁不會出現。
- 鍵盤操作統一由 ZoomModal 處理：Esc、←→、+／-。RulesView 原本自己的方向鍵處理已移除，不然會一次跳兩張。
- DeckBuilder 的 zoom 狀態是 `{ source, card }`：
  - `source` 為 `"cards"` 時，←→ 依篩選結果翻。
  - `source` 為 `"deck"` 時，←→ 在牌組不重複的卡（`deckUnique`）裡翻。
  - 位置用 key 去找，把卡減到 0 張時視窗仍顯示原本那張，箭頭則停用。
- `handleRemoveOne` 移除同 key 的最後一張。
- CardImage 的放大鏡改成有傳 `onZoom` 才顯示，目前只剩起手測試視窗在用。
- ＋／－ 一律用 lucide 的 `Plus`／`Minus` SVG，不用文字「+」：文字會被字型基線帶歪，在圓形按鈕裡看起來不置中。

**手機「我的牌組」浮動按鈕可拖曳**（2026-12-18）：
- 元件是 [FloatingDeckButton.jsx](client/src/components/DeckBuilder/FloatingDeckButton.jsx)，像 iPhone 輔助觸控。
- 拖曳超過 6px 才算拖，否則當作點擊開關牌組。
- 放開後貼齊左／右邊，位置存在 localStorage 的 `fabPos`（`{side, y}`）。
- 按鈕右上角顯示牌組總張數。
- 用 pointer events 加 `touch-action: none`，拖曳時不會捲動頁面。
選單頂端頭像直接用 `public/favicon.png`（紅蘿蔔），hover 晃動的動畫在 `index.css` 的 `.sidenav-logo`。
點頭像會回到首頁（組牌頁）。「組牌」的圖示是 `public/nav-builder.webp`：從白エール卡（`webpcards/energy/hY01-001_C.webp`）中間的 hololive 標誌裁成 96px 圓形（ImageMagick：`-crop 150x150+114+118 -resize 96x96` 再套圓形遮罩）。`ITEMS` 有 `img` 就顯示圖片，沒有就用 `icon` emoji。

**顏色篩選色點**（2026-12-15）：`SearchBar.jsx` 的 `ColorDot`（`COLOR_HEX` 定義色碼），全部顏色＝彩虹、無色＝灰色虛線圈；
hover 放大發光，已選顏色呼吸閃爍（`index.css` 的 `.color-dot-pulse`，系統開啟「減少動態效果」時自動關閉）。

**推し使用率圖**（2026-12-15 改版）：列出全部推し，放在固定高度 520px 的捲動區（約 7 列），
卡圖 48px 寬；不再用「顯示全部／收合」，避免展開後頁面變很長。頁面最大寬度 1280px。

**搜尋框**（2026-12-15 修）：比對選手名、ブシナビ推し名、賽事名、店家，以及推し卡的 `searchKeywords`
（只取 30 字以內的，排除效果文字）。原本只比日文／中文名，打 moona、kaela 會查不到。
注意 searchKeywords 的英文名不一定在第 3 個（例如 Koyori 有兩個中文譯名），所以不能用固定位置取。

**讀取代碼支援 6 碼 Deck Log（2026-12-15）**
Deck Log 代碼有 5 碼也有 6 碼，本站分享代碼也是 6 碼，沒辦法靠長度分辨。
`handleImportCode`：5 碼或 Deck Log 網址 → 直接走 Deck Log；6 碼 → 先查本站 `/load/`，404 再改查 Deck Log。
另外 `attachCardData` 找不到指定版本時，最後會退回同卡號任一版本，不會整張被略過（以前缺圖的卡會直接消失）。

## ✨ S 閃卡特效（2026-12-22）

S 稀有度是閃卡，但官方卡圖看不出來，所以用 [FoilOverlay.jsx](client/src/components/FoilOverlay.jsx) 在圖上疊 CSS 光澤，不改圖檔。
- 依版本名稱判斷（`_S`、`_S_02`、`_02_S`；不含 `_SR`／`_SY`／`_SEC`），新增的 S 卡會自動套用。
- 樣式在 `index.css` 的 `.foil*`。上方屬性圖示與 HP 用 mask 避開，調濃時要確認屬性顏色沒有被染色。
- 套用位置：CardImage（列表、牌組、起手測試）、ZoomModal（持續掃光）、大賽牌組內容。匯出圖片沒有特效。

## 🏠 網域首頁（Google 搜尋頭像）

Google 搜尋的頭像與網站名稱只看網域首頁，不支援子目錄。所以另外建了 `TETSUNekko.github.io` repo，
換頭像時，兩邊的 `favicon.png` 都要換。

**2026-12-30 起首頁改成立即轉址**（0 秒 meta refresh＋canonical 指向 `/holotcgtw/`），避免 Google 同時列出兩個結果。
- Google 把 0 秒 meta refresh 視為永久轉址。**不要改成 noindex，也不要刪掉該頁或 repo**，網站名稱與頭像要從網域首頁讀起，Search Console 驗證檔也在裡面。
- WebSite 結構化資料移到主網站的 `client/index.html`。
- Google 不正式支援子目錄的網站名稱。如果搜尋結果的名稱或頭像跑掉，還原該 repo 的 `index.html` 即可。

## 🔍 搜尋與分享曝光（2026-12-24）

- **規則 Q&A 靜態頁**：`npm run build` 最後會跑 `client/scripts/build-qa-pages.mjs`，產生 `dist/qa/`（目錄、一般規則、每張有 Q&A 的卡各一頁），並把網址加進 `dist/sitemap.xml`。
  內容來自 `dist/data/qa.json`（見「大賽牌組」的資料流程），**部署時才會更新**；Q&A 每週自動更新後，要重新部署靜態頁才會跟上。讀不到 `qa.json` 時 build 會失敗，`deploy.sh` 也會停止，這是刻意的（避免整批頁面消失）。
- **分享預覽圖**：`client/public/og-image.png`，原稿是 `client/scripts/og-image.html`（檔案開頭有截圖指令）。
- **匯出牌組圖的網址列**：在 `server.js` 的 `renderDeckImage`，網址取自 `SITE_URL`。字體沒有中文字，只能放英數。

**主推環境靜態頁**（2026-12-24）：`client/scripts/build-oshi-pages.mjs` 產生 `dist/oshi/`（目錄＋每位主推一頁），接在 Q&A 頁之後執行。
- 兩支腳本共用 `scripts/static-pages.mjs`（模板、讀資料、sitemap），改它會同時影響 Q&A 頁。
- 數字直接呼叫 `metaStats.js`，條件用 `META_DEFAULTS`（最近 30 天、16 人以上、一般環境），跟環境分析的預設畫面共用，改一處兩邊都會變。
  靜態頁的數字停在**部署當下**，網站上的是即時計算，部署久了會有差距。
- 名次用全部主推的排名（同環境分析的單一主推頁）。環境分析總覽的編號會跳過樣本不足的主推，所以後段名次可能差幾名。
- 門檻：30 天內入賞 10 次以上（`PAGE_MIN`）。**曾經達標的主推會一直保留頁面**，避免被收錄的網址變 404：
  每次建置都回頭檢查歷史賽事，任何一段 30 天達標過就產頁，不需另存名單。前提是 `index.json` 保留全部歷史賽事，**不要刪舊資料，也不要調高門檻**。
- 頁面刻意不顯示玩家姓名。牌組資料對不上時 build 會失敗，要檢查 `tournament-data` 分支的檔案。

**首頁簡介**（2026-12-24）：[index.html](client/index.html) 的 `#root` 裡放了真正的簡介與連結，當作載入中畫面，React 啟動後會取代它；沒有 JS 或程式沒載到時會留在畫面上。
- 樣式寫在 `index.html` 裡，寬度、配色與置中方式比照 `WelcomeModal`，改其中一個時另一個也要看，否則切換時會跳動。
- Google 執行 JS 後看不到這段，所以 `WelcomeModal`（每次進站都會顯示）也有一句說明，以及到 `/qa/`、`/oshi/` 的真連結，不要拿掉。
- canonical 固定指向首頁，`?q=`、`?code=` 等網址不會被當成重複頁面。標題與描述改了要同步改 `og:title`、`og:description`。
- 會變動的數字（卡片數、頁數）不要寫進簡介。功能有增減時，簡介與結構化資料（`WebApplication`）要一起更新，不要放評分。

**自動部署**（2026-12-24 啟用）：[deploy-site.yml](.github/workflows/deploy-site.yml) 在「大賽資料更新」成功後建置，強制推送到 `holotcgtw` 的 `gh-pages`，也可以手動執行。
- 金鑰：`holotcgtw` 設定可寫入的 Deploy key（公鑰），本 repo 設定 Actions secret `PAGES_DEPLOY_KEY`（私鑰）。沒有 secret 時會略過，不算失敗。要停用就刪掉 secret 或停用 workflow。
- ⚠️ 啟用後會部署 main 的最新內容，**推上 main 的前端修改最晚隔天就會上線**，還沒要上線的東西不要推 main。
- 推送前跑 `client/scripts/check-dist.mjs`，跟線上比較：卡圖少於 99%，Q&A 頁、主推頁、`data/` 的賽事／牌組／Q&A 筆數少於 95%，或 `data/` 混入其他檔案（例如 `cache-*.json`）就中止。真的要減少時用 `deploy.sh` 手動部署。
- 大賽資料直接讀分支內容（`TOURNAMENT_DATA_DIR`）。
- `build-image-index.cjs` 固定用不分大小寫的排序。Linux 原本的順序不同，會讓卡片的預設圖換成別的版本。

**版權聲明頁**（2026-12-24）：`/holotcgtw/copyright/`，由 `client/scripts/build-copyright-page.mjs` 從 [COPYRIGHT.md](COPYRIGHT.md) 產生，**要改內容只改 COPYRIGHT.md**。
轉換器只支援標題（一、二級）、段落、單層清單、粗體、連結，中英文之間要保留 `---`。dev 模式沒有這一頁。

## 💾 牌組備份檔（2026-12-24）

「我的牌組」的下載備份／還原備份，格式與規則都在 [deckStorage.js](client/src/utils/deckStorage.js)，檔案只在使用者的瀏覽器裡處理，不經過後端。
- 格式：`{ app: "holotcgtw", type: "deck-backup", version: 1, exportedAt, decks: [{ name, updated, oshi, deck, energy }] }`。
  要加新資料（例如收藏）就在最外層加欄位；舊版讀了會出錯的改法才把 `version` 加 1，並保留讀舊版的能力。
- 只含已存檔的牌組，不含編輯中的牌組（畫面上有說明）。
- 還原只新增，不覆蓋：同名且內容相同就略過，同名但內容不同就命名為「名稱（備份）」。整份清單一次寫入，空間不足時維持原樣。
- 檔案內容不可信：只取需要的欄位重組，卡片 key 用 `KEY_RE` 檢查（**跟 `server.js` 的 `KEY_RE` 相同，改一邊要改兩邊**），一副最多 1,000 張、最多 5,000 副、10MB。
  格式正確但本站沒有卡圖的卡會保留，畫面顯示「缺圖」。
- GA 事件：`deck_backup`、`deck_restore`（還原成功才送），不帶任何牌組內容。

## 🔒 改成私有 repo（2026-12-24 準備好，尚未執行）

網站、建置和部署都已不依賴本 repo 公開，公開或私有都能運作。`holotcgtw` 是 GitHub Pages 的來源，**必須維持公開**（免費方案的私有 repo 不能用 Pages）。

**改之前**
1. 含 `data/` 的新版已經上線：`https://tetsunekko.github.io/holotcgtw/data/index.json` 打得開。
2. 「自動部署網站」至少成功跑過一次每日排程。之後大賽資料只靠它更新，所以 `PAGES_DEPLOY_KEY` 必須有效。
3. 新版上線後等一天再改：還開著舊分頁的人讀的是 raw.githubusercontent，改私有後要重新整理才看得到大賽資料。

**操作**：GitHub → `holotcgtw_online` → Settings → General → 最下面 Danger Zone → Change repository visibility → Private。

**改之後檢查**
1. 手動執行 Actions「大賽資料更新」，確認它和接著的「自動部署網站」都成功（尤其「取出大賽資料」和「安全檢查」兩步）。
2. 無痕視窗開大賽牌組、環境分析、規則 Q&A、版權聲明，都正常。
3. Railway：後台 → deck-api-server → Settings → Source 沒有錯誤，並執行 `railway redeploy --from-source -y`，成功且 `/healthz` 的 `uptime` 歸零才算通過。
   讀不到 repo 時，到 GitHub → Settings → Applications → Railway → Configure 授權這個 repo。**這步沒確認的話，之後 push 後端可能默默不部署。**
4. 本機先執行 `git config --global --add safe.directory E:/holotcgtw_online`（隨身碟上的專案，不加會被 git 拒絕），再執行 `git fetch origin tournament-data`，會要求登入就登入一次（`deploy.sh` 需要）。
5. 更新 `CLAUDE.md`「repo 是公開的」那一條。密鑰仍然不能進 git。

**回復**：同一個位置改回 Public 即可，程式不用改。星號與 watch 會消失，不會復原。

**注意**
- 改私有**不會收回已經公開的內容**：現有的公開 fork（`mk7gwc/deck-api-server`）會繼續公開，別人下載過的也收不回。曾經進過 git 歷史的密碼一律視為已外洩，要更換而不是靠私有隱藏。
- Actions 額度：私有 repo 免費 2,000 分鐘／月（以分鐘無條件進位計）。2026-12 實際：每日資料 1～6 分、週日含 Q&A 約 29 分、部署約 2 分，**估計每月 250～300 分鐘**。
  重新回填全部資料一次約 4 小時（要分多次，單次上限 120 分鐘），不要連續跑。額度用完 workflow 會停到下個月，網站照常但資料不更新。
- 還會用到 GitHub 的地方：`check-dist.mjs` 讀公開的 `holotcgtw` 檔案清單（token 被拒會改用匿名讀取）；`deploy.sh` 推到 `holotcgtw`，用本機 git 憑證。

## 🛡️ 後端防護（2026-12-24）

- **每 IP 限制**（`server.js` 1.5 節，每 10 分鐘）：save 200、export 100、import 60、og 300、d／load 各 600，超過回 429。
  IP 只取 `X-Real-IP`，**不要改用 `X-Forwarded-For`，也不要開 `trust proxy`**。log 出現 `[LIMIT] X-Real-IP missing` 代表限制沒有作用。
- **並行上限**（5.5 節）：產圖 2＋排隊 10、匯入 2＋排隊 6，滿了回 503（log `[BUSY]`）。
- **每 IP 同時進行數**（`runJob`）：匯出圖 2、匯入 2，含排隊，超過回 429；讀快取不算。`/og` 放寬到 6，因為請求多來自 Discord／LINE 爬蟲，很多人共用 IP，但完全不限會讓單一 IP 占滿產圖佇列。
  - 排隊中斷線就離開佇列；同代碼共用的工作，要所有等待者都離開才取消。
  - 已經開始的工作會做完，斷線的人在做完前仍占自己的 IP 名額，避免用「開始後斷線」繞過上限。
- 前端遇到 429／503 顯示「目前使用人數較多，請稍後再試」（`api.js` 的 `BUSY_MESSAGE`、`httpFailure`）。新增 API 呼叫時失敗要丟 `httpFailure`。
- 強制關閉瀏覽器時，Linux 用 `process.kill(-pid)` 清掉整個程序群組（puppeteer 在非 Windows 預設 `detached`；升級 puppeteer 時要確認仍是如此）。
- 匯出圖字體用 `fonts/NotoSans.ttf`（可變字體）和 `fonts/NotoSans-Bold.ttf`（從前者用 fontTools 取出的 700 粗體）。正式站的 `@napi-rs/canvas` 0.1.97 不會從可變字體取粗體，**兩個檔都要註冊**；本機用較新版測會看不出問題。`registerFromPath` 失敗只回傳空值不會拋錯，所以程式有檢查。
- **頁面說明文字**一律收合：標題旁用 `tourUi.jsx` 的 `InfoTip`（「!」），其他地方用 `<details>`，不要再加常駐的說明框。會影響操作的提醒（缺圖、牌組檢查）才直接顯示。
- **部署後舊分頁變空白**：舊分頁延遲載入的程式檔已被新版取代。`main.jsx` 監聽 `vite:preloadError`，自動重新整理一次（2026-12-24 之前開著的舊分頁沒有這段，要手動重新整理）。
  名額等工作真正結束才釋放，所以裡面的每一步都要有逾時（卡圖用 `fetchImage`，不要直接 `loadImage(網址)`）。
- **卡片 key 格式**：`KEY_RE` 只接受 `h` 開頭卡號＋`_版本`＋`@資料夾`（英數與底線，資料夾最長 24 字）。
  新資料夾名稱若有連字號、空白或中文，存代碼和匯出圖會回 400，要同步改 `KEY_RE`。
- `/load` 對「英數但不是 6 碼」要回 **404**，前端靠它改查 Deck Log，不能改成 400。
- `POST /save/:code`（可覆寫別人的牌組）與 `/debug/*` 已移除，不要加回來。
- puppeteer 停在 24：升 26 才能清掉剩下的 npm audit 項目，但要先在 Docker 裡驗證瀏覽器安裝與 Deck Log 匯入。

## 🚂 Railway 後端部署（2026-11-18 事故紀錄）

**事故**：Railway 試用期約 9/20 到期，之後 push **不會**觸發部署也不會報錯，正式站默默停在 9/20 版，
10/30～11/2 的後端修正（匯出圖缺圖 fallback）因此沒上線。維護者處理好方案後已於 2026-11-18 部署 `5f566efd`。
處理好之後 push 已恢復自動部署（11/18 push `917e54e0` 後自動部署成功）。

**檢查後端跑的是不是最新版**（改了 `server.js` 後務必確認）：
- `curl https://deck-api-server-production.up.railway.app/healthz` → `uptime`（秒）應該是 push 之後才開始算
- `cd deck-api-server && railway deployment list` 看最新一筆的時間；`--json` 可看 `commitHash`

**手動部署最新 commit**：`cd deck-api-server && railway redeploy --from-source -y`
⚠️ 不加 `--from-source` 的 `railway redeploy`（或後台的 Redeploy 按鈕）只會**重跑上一次部署的舊 commit**，
11/11 那次就是這樣，部署成功但跑的還是 9/20 的程式。

本機 Railway CLI 已 `railway link` 到 Deck API Server / production / deck-api-server。

## ⚠️ 待辦：Repo 整併收尾（2026-09-14 建立）

本專案原本的 GitHub repo `deck-api-server` 已改名為 **`holotcgtw_online`**
（https://github.com/TETSUNekko/holotcgtw_online）。本機這份資料夾的 `origin` 已同步改指向新網址，
本機資料夾也已改名為 `holotcgtw_online`（2026-09-15 確認）。

背景：盤點發現 GitHub 上有 4 個 holotcg 相關 repo，其中 3 個是廢棄舊版：

| Repo | 狀態 |
|---|---|
| `holotcgtw` | main 分支停在 2025-06-03（缺一堆新彈資料），但 `gh-pages` 分支目前仍是 `tetsunekko.github.io/holotcgtw` 實際服務來源 |
| `HoloTCG_UI` | Unity 專案，2 個 commit，只有 4 張卡圖當範例素材，完全被目前的 web 版取代 |
| `deckcode-server` | 陽春原型後端（純 JSON 檔存讀），功能已完全被本專案的 `deck-api-server/server.js` 取代 |

> ⛔ **2026-12-24 更新：不要刪除 `holotcgtw` repo**，它的 `gh-pages` 就是正式網站，刪了網站會下線。下面第 1、2 點只適用 `HoloTCG_UI` 和 `deckcode-server`；`holotcgtw` 只能清理舊的 `main`／`dev-backup` 分支。

**執行時機**：等新網站（`holotcgtw_online` 這個 repo）部署好、確認程式碼跑起來都正常之後，再做以下清理，**不要現在做**：

1. GitHub 上刪除 3 個舊 repo：`holotcgtw`、`HoloTCG_UI`、`deckcode-server`
2. 本機同步刪掉對應的 3 個資料夾：`d:/GitHub/holotcgtw`、`d:/GitHub/HoloTCG_UI`、`d:/GitHub/deckcode-server`
3. **網址銜接**：目前網站掛在 `tetsunekko.github.io/holotcgtw/`（來自舊 `holotcgtw` repo 的 Pages）。`holotcgtw_online` 這個名字是暫時的（改名當下 `holotcgtw` 這個名字還被舊 repo 占用，不能重複）。等舊 `holotcgtw` repo 真的刪掉之後，可以考慮把 `holotcgtw_online` 再改名回 `holotcgtw`，把原本的網址拿回來；如果決定不搶回原網址，就需要在新 repo 設定 GitHub Pages 部署（目前 Pages 是用 `gh-pages` 分支跑的，`deploy.sh` 是現有的部署腳本，需要改成部署進自己的 repo 而不是推去外部的 `holotcgtw`）
4. 確認上述都完成後，才把這整段待辦刪掉

## 🖥️ 本機開發環境筆記（2026-09-14，系統碟重灌後補記）

系統碟重灌後，本機是空的，以下是重新跑起來時踩過的坑：

- **Node.js 完全沒裝**，要先裝（這台機器用 `winget install -e --id OpenJS.NodeJS.LTS`）。裝完新開的終端機才會吃到 PATH。
- 前端啟動：`cd client && npm install && npm run dev`，跑在 `http://localhost:5173/holotcgtw/`。
  `predev`/`prebuild` 會自動跑 `build:index` 重建 `imageIndex.json`——這個檔案內容通常不會真的變，只是換行符號（LF/CRLF）會被標記成有改動，**不用真的 commit 這個 diff**，`git restore` 掉即可。
- **前端預設打正式站 API**：`client/.env` 的 `VITE_API_BASE` 指向 Railway 正式站，本機開發模式下存牌組代碼、匯入 decklog 動到的都是**真實正式站資料庫**，不是本機隔離環境。要跑完全本機後端才需要另外準備一組 `DATABASE_URL`（見下方）。
- 後端（`deck-api-server/deck-api-server`）沒有 `DATABASE_URL` 環境變數就會直接噴錯拒絕啟動（2026-09-03 移除了寫死密碼的 fallback，見上方 commit ac191145），要在本機跑後端得自己設一組。
- 沒有安裝 `chromium-cli`，要用瀏覽器驗證畫面時改用 Playwright，寫一支簡單腳本 `page.goto()` + `screenshot()` 就夠。
- **已安裝工具（2026-09-15）**：Node.js v22（`H:\code\Node.js`）、Git、ImageMagick 7.1.1（`D:\OPNW-Tool\ImageMagick-7.1.1-Q16`，已在 PATH）、GitHub CLI `gh`（首次使用要 `gh auth login`）、Railway CLI（`npm i -g @railway/cli`，首次使用要 `railway login` + 在 `deck-api-server` 底下 `railway link`）、Playwright（全域安裝，Chromium 已下載，不寫進專案 package.json）。
- **後端 `npm install` 會卡在 `canvas` 編譯失敗**：舊的 `canvas` 套件 2026-04 已被 `@napi-rs/canvas` 取代（commit 87331e99），但當時沒從 package.json 移掉，Node 22 在 Windows 沒有預編譯檔。移除前暫時用 `npm install --ignore-scripts` 繞過。注意 **puppeteer 不能移**，`decklog-scraper.cjs`（匯入 decklog）要用。

## ☁️ Railway 正式站排錯（2026-09-15 事故紀錄）

**症狀**：網站輸入/輸出代碼、匯出圖片全部跳「無法讀取該代碼：Failed to fetch」，但 Railway 面板顯示 `production · 1/1 service online`。

**根因**：commit ac191145 移除了 `server.js` 寫死的資料庫網址 fallback，而 Railway 上**從來沒設過 `DATABASE_URL`**（以前一直靠寫死的那組在跑）。部署到新版後程式一啟動就拋錯結束。

**教訓與檢查方式**：
- **面板顯示 online 不代表程式活著**。程式死掉後請求只會到 Railway 閘道，回 502「Application failed to respond」，不帶 CORS header，所以瀏覽器只顯示 `Failed to fetch`；而且**不會留下任何請求 log**。
- 快速確認：`curl https://deck-api-server-production.up.railway.app/healthz`，正常要回 `{"ok":true,...}`，回 502 就是後端沒在跑。
- 看原因：Deck API Server → 服務 → Deployments → 最新一筆 **View logs** → **Deploy Logs**（不是 Build Logs）。正常啟動要看到：
  ```
  [DEBUG] DATABASE_URL set: true
  [DB] Table ready
  Deck server running on http://0.0.0.0:...
  ```
- `start()` 會**先等資料庫連上才 listen**，而 `pg` 預設沒有連線逾時。若 log 停在 `[DB] Table ready` 之前沒有報錯，就是卡在資料庫連線。

**`DATABASE_URL` 的設定位置**：
- 設在 **Deck API Server** 專案的服務 → **Variables**
- 值要用 **Deck Codes Database** 專案 Postgres 的 **`DATABASE_PUBLIC_URL`**——資料庫和 API 在**不同 Railway 專案**，內部網址連不到
- 換資料庫密碼後要記得同步更新這個變數
- ⚠️ 舊的資料庫密碼仍留在 git 歷史（ac191145 之前的 `server.js`），建議在 Postgres 重設密碼

**不要再把資料庫網址寫死回程式碼**。

## 官方卡圖自動同步工具（2026-07-03 新增，2026-08-18 補 fetch-set.cjs）

專案根目錄有數支配套腳本，取代過去手動從官網一張張下載比對的流程。
**新彈上線用 `fetch-set.cjs`，日常補漏用 `sync-cards.cjs`。**

### fetch-set.cjs — 新彈完整卡表（主力工具）
```bash
node fetch-set.cjs hEB01           # 預覽解析結果，不寫檔
node fetch-set.cjs hEB01 --write   # 產生 client/src/cardList_hEB01.json
```
從**官方卡表網站**爬整個商品的收錄清單，自動填卡名／顏色／HP／Bloom 等級／標籤／效果類型。

⚠️ **最重要的一個坑：必須用 `expansion_name` 不能用 `keyword`**
```
?expansion_name=hEB01     ← 正確：整個商品的收錄清單（含復刻卡）
?keyword=hEB01            ← 錯誤：只抓得到卡號開頭是 hEB01 的卡
```
新彈通常收錄大量**復刻卡**，它們的卡號是原本的（例如 `hBP01-021`），只是在新彈出了新圖
（`hEB01/hBP01-021_C_02.png`）。用 keyword 搜會整批漏掉。
2026-08-18 hEB01 第一次爬就踩到：只抓到 34 張自身卡，實際整彈 93 張。

腳本的其他行為：
- **復刻卡用「卡號」對既有資料**，不是比對卡名。因為官方與本站的漢字字形可能不同
  （官方 `兎田ぺこら` U+514E／本站 `兔田ぺこら` U+5154），比對名字會失敗。
  對到既有 entry 就沿用本站的 `name` 和 `searchKeywords`，字形與譯名自動保持一致。
- **沿用原彈卡圖的收錄卡，要把圖複製進本彈資料夾**。有些復刻卡官方沒出新圖，
  卡圖路徑仍指向原彈（例如 hEB01 收錄的 `hBP01-104` 圖是 `hBP01/hBP01-104_C.png`）。
  這種卡**還是要建 entry**，而且必須把 webp 複製一份到本彈資料夾，否則彈數篩選會漏掉它們
  —— 因為篩選是看「卡圖在哪個資料夾」(`card.folder === filterSeries`)，不是看 JSON。
  這也是本站既有慣例：`hBP01-104_C.webp` 同一個檔名複製在 10 個資料夾裡。
  腳本會列出要複製哪些檔案並附上一鍵複製指令。
  hEB01 有 9 張是這種（`hBP01-104/107/118`、`hBP02-079/095`、`hBP03-088`、
  `hBP04-105`、`hSD01-018`、`hSD06-011`），漏掉的話整彈會從 102 張變成 93 張。
- 標籤對應表 `TAG` 用的是**官方日文標籤原文**，容易猜錯，跑預覽會列出未對應的。
  已知易錯：`#トリ`→鳥、`#お酒`→酒、`#ベイビー`→嬰兒、`#シューター`→射手、`#こよラボ`→小夜璃實驗室
- 支援卡沒有前例可對時要手動補 `NAME_ZH` 表。**中文譯名直接讀 `webpcards/<彈>-trans/` 的翻譯圖**
  （鳳凰貓做的圖上就印著卡片中文名），不要自己猜。
- `hp` 會填官方實際數值（UI 沒用到，純 metadata，但有總比空白好）

### sync-cards.cjs — 比對並下載缺圖
```bash
node sync-cards.cjs             # dry-run：列出官方有、本地缺的卡圖
node sync-cards.cjs --download  # 下載 PNG 到 new_cards/（已 gitignore）並自動轉 webp 放進 webpcards/
```
- 資料來源：官方 decklog API `POST https://decklog.bushiroad.com/system/app/api/search/9`（免登入，需帶 Referer header），每頁 30 張分頁抓完
- 圖片 CDN：`https://hololive-official-cardgame.com/wp-content/images/cardlist/{資料夾}/{檔名}.png`
- 比對方式：**只比對檔名**（官方與本地資料夾名不一致，同卡可能在多個資料夾）
- 資料夾對應：官方 `hWF01`＝本地 `Twin_Wafer`、官方 `hCO01`＝本地 `2025Live_Set`（寫在腳本的 `FOLDER_ALIAS`）；
  `hCO02`／`hCO03` 本地沿用官方同名資料夾，不需 alias
- ⚠️ **只比對檔名也有盲點**：收藏系商品（hCO02/03）裡的 `hBP06-019_SR.png` 跟原彈同檔名，會被當成「已有」而跳過，
  所以新商品資料夾要自己對照 `fetch-set.cjs` 的清單補圖（從官方 `{新資料夾}/{檔名}.png` 直接下載）
- 轉檔依賴 ImageMagick（路徑寫在腳本開頭的 `MAGICK`）
- `sele` 開頭的教學卡會自動跳過

⚠️ **decklog API 的兩個盲點**（所以新彈不能只靠 sync-cards.cjs）：
1. **完全不收主推卡**。拿任何主推卡卡號去查都是 0 筆（`hSD01-001` 也一樣）。
   試過 `card_kind`／`deck_type` 等參數都被忽略，也找不到另外的端點。
2. **沒有顏色／標籤欄位**，只有不透明的 `p_param`／`g_param`。

官方卡表網站兩者都有，所以 `fetch-set.cjs` 走網站爬蟲而非 API。

### audit-cards.cjs — 拿官方卡表對帳全站資料（2026-08-18 新增）
```bash
node audit-cards.cjs               # 只回報差異
node audit-cards.cjs --fix-tags    # 補「官方有、我們沒有」的 tags
node audit-cards.cjs --fix-hp      # 補 hp 空白（不覆蓋已有數值）
node audit-cards.cjs --refetch     # 忽略快取重抓官方（約 171 頁、2 分鐘）
```
- 官方資料快取在 `.official-cards.json`（已 gitignore），改 `TAG` 對照表**不必重抓**
  （標籤是從快取的 `rawTags` 重算的）
- 報告分五段：① 缺漏 tags ② 多出來的 tags ③ type/grade/hp/color 不符
  ④ 官方查無此卡號 ⑤ 未對應的官方標籤
- **同一張卡「同時有缺又有多」會標 ⚠️ 且不自動補**——那通常是抄錯（例如期別寫錯），
  自動補只會變成兩個都在
- **第 ⑤ 段是零才代表第 ① 段可信**：對不到的官方標籤會被當成「官方沒有這個 tag」

⚠️ `TAG` 對照表在 `fetch-set.cjs` 和 `audit-cards.cjs` **各有一份，要同步改**。
2026-08-18 對帳抓出 4 個原本錯的對應：

| 原本以為 | 官方實際 | 本站標籤 |
|---|---|---|
| `#言語学` | `#語学` | 語言學 |
| `#白上の者` | `#白上'sキャラクター` | 白上的角色 |
| （無） | `#FLOW GLOW` | FLOW GLOW |
| （無） | `#カエラ'sアームズ` | 卡埃拉的武器 |

`#FLOW GLOW` 是個坑：**官方標籤含空白**，而解析用的 `#[^\s#]+` 遇到空白就斷，
只會切出 `FLOW`。所以對照表裡是 `'FLOW': 'FLOW GLOW'`。

### update-versions.cjs — 補 JSON 資料
```bash
node update-versions.cjs
```
- 掃描 webpcards 全部圖檔，把 JSON `versions` 缺少的版本自動併入（依 VERSION_ORDER 排序）
- 圖片所在資料夾若沒有對應 entry，**自動從其他彈數複製最豐富的一筆**（name/tags/effectType 都會帶過來）當 reprint entry
- 找不到任何基礎資料的卡會列出來，需手動建立
- 資料夾 → JSON 檔的對應寫在腳本的 `FOLDER_JSON`，**新增彈數時記得補這張表**

### process-images.ps1 — 翻譯圖裁切
翻譯圖是 1920x1080，取右半 1120x1080 輸出 webp。
```powershell
.\process-images.ps1 -InputFolder "C:\...\hEB01" -AutoRoute -DryRun   # 先看分流對不對
.\process-images.ps1 -InputFolder "C:\...\hEB01" -AutoRoute           # 實際輸出
```
`-AutoRoute` 依檔名自動分流到對應的 `<彈數>-trans` 資料夾：
```
hEB01-hBP01-021.jpg → hEB01-trans\hBP01-021.webp   （復刻卡：前綴=所在彈數，其餘=卡號）
hEB01-001.jpg       → hEB01-trans\hEB01-001.webp   （自身卡）
hBP04-001.jpg       → hBP04-trans\hBP04-001.webp   （散裝檔案依卡號歸位）
```
復刻卡要用**原始卡號**當檔名，是為了配合 `ZoomModal.jsx` 的查找順序：
```js
primary  = `webpcards/${entry.folder}-trans/${entry.id}.webp`   // 卡圖所在彈數
fallback = `webpcards/${id前綴}-trans/${entry.id}.webp`          // 卡片原始彈數
```
這樣復刻卡會優先吃到新彈版本的翻譯，沒有才 fallback 回原彈的舊翻譯。

**翻譯圖來源資料夾**（鳳凰貓提供）目前放在 `D:\Download\HOLO-TCG翻譯`，**每彈一個子資料夾**。
`process-images.ps1` **不會遞迴**，要逐一對每個子資料夾跑：

```powershell
$root = "C:\Users\Johna\Desktop\holotcgtw_online\client\public\webpcards"
foreach ($d in Get-ChildItem "D:\Download\HOLO-TCG翻譯" -Directory) {
  .\process-images.ps1 -InputFolder $d.FullName -WebpRoot $root -AutoRoute
}
```

- ⚠️ **一定要傳 `-WebpRoot`**：腳本的預設值還指向舊資料夾名稱 `holotcg-online`，不傳會寫到不存在的路徑。
- **復刻卡的翻譯圖要保留**（`hBP06-hBP01-048.jpg` 這種命名）。實測復刻卡的翻譯圖與原彈版本
  差異約 100 萬像素＝根本是不同張圖（新彈重繪的卡面），而 [ZoomModal.jsx](client/src/components/DeckBuilder/ZoomModal.jsx)
  是**先找 `<卡圖所在彈>-trans/`、找不到才 fallback 回原彈**，留著才會顯示到正確的那張。
- `hPR-002.jpg` 在 `PR` 和 `hSD05` 兩個來源資料夾各有一份，都輸出到 `hPR-trans/hPR-002.webp`，
  後跑的會覆蓋前者（資料夾按名稱排序，`PR` 在最後）。所以來源 1526 張 → 輸出 1525 張是正常的。

**翻譯圖的輸出規格：高 900px、webp 品質 80**（2026-09-20 優化，已寫進腳本預設值）。
原本沒指定尺寸與品質，直接輸出 1120x1080 原尺寸＋沿用來源 JPG 的高品質，單張平均 320 KB、
全站 1612 張共 504 MB，放大檢視要等 1.2 秒。改成 900px/80 後平均 106 KB、全站 166 MB（-67%）。

- **為什麼是 900px**：畫面最多只顯示 620px 高（見下方 IMG_H），900px 是留給高 DPI 螢幕與
  系統縮放 125～150% 的餘裕。實測把 900/80 與原檔都縮到顯示尺寸再放大 200% 比對，文字沒有差別。
- 壓縮比較（單張）：原檔 276 KB／1080px 品質80 = 141 KB／**900px 品質80 = 123 KB**／760px 品質80 = 105 KB
- 改動在 `process-images.ps1` 的 `-OutHeight`（預設 900）與 `-Quality`（預設 80）參數，
  以後跑批次不必再指定。要重壓既有檔案：
  ```bash
  magick in.webp -resize x900 -quality 80 out.webp
  ```
- [DeckBuilder.jsx](client/src/components/DeckBuilder/DeckBuilder.jsx) 另外會**預載上一張／下一張**的
  卡圖與翻譯圖，用左右箭頭翻卡不必重新等下載。

**卡圖與翻譯圖的尺寸差很多**：卡圖 400x559（直式），翻譯圖裁切後是 1120x1080（接近正方形）。
[ZoomModal.jsx](client/src/components/DeckBuilder/ZoomModal.jsx) 桌面版原本只給 `maxHeight`，
卡圖因此永遠停在原始的 559px 不會放大，翻譯圖卻被 `72vh` 放大到比卡圖還高，看起來一大一小。
2026-09-20 改成兩張圖共用 `IMG_H = "min(74vh, 620px)"` + `width: auto`——
用 `height` 才會等高，620px 的上限是避免 559px 的卡圖被放大到糊掉。

⚠️ **這支檔案必須存成 UTF-8 with BOM**。PowerShell 5.1 讀 .ps1 預設當 ANSI(cp950)，
沒 BOM 的話裡面的中文會亂碼，導致字串沒收尾、整個檔案語法錯誤。
用別的編輯器改完記得確認編碼。

### ⚠️ 新彈實戰補充（2026-09-20 hBP09 經驗）

`sync-cards.cjs --download` 跑完**不代表卡圖齊全**，以下兩類它一定抓不到，收工前務必跑健康檢查：

1. **主推卡（Oshi）完全抓不到**——decklog API 不收主推卡（本文件上方已記載）。
   hBP09 這次 7 張主推卡的 18 個版本（`_OSR`/`_OUR`/`_SEC`）全數缺漏，健康檢查的「版本錯誤」會抓出來。
   補法：直接打官方 CDN
   ```bash
   CDN=https://hololive-official-cardgame.com/wp-content/images/cardlist
   curl -H 'Referer: https://hololive-official-cardgame.com/' -o hBP09-001_OSR.png "$CDN/hBP09/hBP09-001_OSR.png"
   magick hBP09-001_OSR.png client/public/webpcards/hBP09/hBP09-001_OSR.webp
   ```
2. **新彈附的新エール卡** decklog 也沒有。hBP09 收錄了 `hY01-015`／`hY02-013`／`hY03-017`／
   `hY04-014`／`hY05-012`／`hY06-012`，官方圖放在 **hBP09 資料夾**（`hBP09/hY01-015_SY.png`），
   但**本站慣例是放 `energy/` 並寫進 `cardList_hY.json`**（最小欄位：id／type: Energy／color／
   imageFolder: energy/／versions），不要留在 `cardList_hBP09.json` 裡——`fetch-set.cjs` 會把它們
   一起產出來，要手動搬走。

✅ **既有缺漏的 8 張エール卡已補齊（2026-09-20）**：對帳發現官方 1388 個卡號、本站只有 1379 個。
差的 8 張是 `hY01-014`／`hY02-012`／`hY03-016`／`hY04-013`／`hY05-011`／`hY06-011`（官方圖在
**hEB01** 資料夾，`_SY` 版）和 `hY03-018`／`hY04-015`（在 **hPR**，`_P` 版），都已下載進 `energy/`
並補進 `cardList_hY.json`。現在本站 1387 個卡號＝官方全部（官方那 1388 個裡有 1 筆是
「デッキ構築ルール」說明頁，不是卡）。

**查某張卡屬於哪個商品資料夾**（快取 `.official-cards.json` 不存圖片路徑）：
```bash
ID=hY01-014
BASE=https://hololive-official-cardgame.com
Q="attribute%5B0%5D=all&expansion_name=&card_kind%5B0%5D=all&rare%5B0%5D=all&bloom_level%5B0%5D=all&parallel%5B0%5D=all&view=text&page=1"
curl -s -H "Referer: $BASE/" "$BASE/cardlist/cardsearch/?keyword=$ID&$Q" |
  grep -oE "images/cardlist/[A-Za-z0-9_]+/$ID[A-Za-z0-9_]*\.png" | sort -u
```

**エクストラ卡清單**：`node audit-cards.cjs --refetch` 會自動更新，hBP09 上線後 154 → 160 張，
hSD20/21 上線後 → 163 張。

### ⚠️ 起始牌組實戰補充（2026-10-30 hSD20／hSD21 經驗）

- **基本エール（`hY0x-001`）要從 JSON 刪掉**：`fetch-set.cjs` 會把牌組附的赤／青／紫エール一起產出，
  但本站只放在 `energy/`＋`cardList_hY.json`，hSD01～hSD19 都沒有這種 entry。
- **主推卡 `life` 會是空白**，要照翻譯圖（初始生命）手動填。
- **全新角色沒有前例**，`searchKeywords` 只會有日文名，要手補成 `[日文, 中文, 英文]`；
  中文讀翻譯圖、英文用官方羅馬拼音（百灯キョーコ＝Hyakuto Kyoko、宙科そぴあ＝Sorashina Sopia、熱千めら＝Achichi Mela）。
- **已修：沿用原彈卡圖的 entry 以前 `imageFolder` 指向原彈**（例如 `hBP01/`），`update-versions.cjs`
  看到本彈資料夾裡的複製圖又會再建一筆，變成重複。`fetch-set.cjs` 已改成直接指向本彈。
  hEB01 當時留下 9 筆指向原彈的舊 entry（與正確的那 9 筆並存），已於 2026-10-30 刪除（111 → 102 筆）。

### ⚠️ 新彈實戰補充（2026-12-14 hBP10「グローリー・エコー」經驗）

- **官方卡名字形與本站不同 → 新卡會被誤報「缺譯名」**：官方 `兎田ぺこら`／`音乃瀬奏`，本站 `兔田ぺこら`／`音乃瀨奏`。
  復刻卡靠卡號對得到，但**全新卡號**只能用卡名對既有譯名，字形不同就對不到，卡名也會跟既有卡不一致。
  已在 `fetch-set.cjs` 加 `NAME_ALIAS` 在解析時統一換成本站寫法，之後遇到新的字形差異往這張表加。
- **全新角色**改填 `fetch-set.cjs` 的 `NEW_CHAR` 表（`[日文, 中文, 英文]`），不必產出後再手改 JSON。
  hBP10 的 `鈴鳴つづり`＝鈴鳴綴（讀翻譯圖）＝Suzunari Tsuzuri（羅馬拼音，**非官方英文名，待確認**）。
- 新標籤 `#文化`→文化、`#恐竜`→恐龍（`fetch-set.cjs` 與 `audit-cards.cjs` 的 `TAG` 都已加，`allTags` 也已加）。
- 主推卡 `life` 與 hBP09 一樣留空（補充包慣例）。
- **新卡檢查要跑兩支**：`sync-cards.cjs`（decklog，抓不到主推與エール）＋ 下面這段「官方有、本站沒有的卡號」。
  hBP10 這次 sync-cards 抓到 22 張新 PR 卡；另外用卡號比對才發現 **12 張 PR エール**
  （`hY01-018～021`、`hY03-021/022`、`hY04-018～020`、`hY05-015`、`hY06-015/016`，官方圖在 `hPR/`、`_P` 版），
  照慣例放 `energy/` 並寫進 `cardList_hY.json`。
  ```bash
  node audit-cards.cjs --refetch   # 先更新官方快取（順便更新エクストラ清單）
  node -e 'const fs=require("fs");const off=JSON.parse(fs.readFileSync(".official-cards.json"));const s=new Set();
  for(const f of fs.readdirSync("client/src").filter(f=>/^cardList_.*\.json$/.test(f)))for(const c of JSON.parse(fs.readFileSync("client/src/"+f)))s.add(c.id);
  Object.values(off).filter(c=>!s.has(c.num)).forEach(c=>console.log(c.num,c.name,c.type))'
  ```
- 上線後 R2 補圖：`node fetch-r2-missing.cjs` → 上傳（見下方 R2 段落），這次 145 張。
- **沿用舊彈卡圖的卡（例：hBP10 資料夾裡的 `hBP04-091_U`）也要在 R2 的新彈資料夾放一份**：
  `fetch-r2-missing.cjs` 會把「卡號前綴資料夾有圖」的卡當成不缺而略過，所以這張要手動補，
  直接從 `cards/hBP04/` 下載後 put 到 `cards/hBP10/`。少了它匯出也會退回抓 hBP04 的圖，補上只是讓它直接用自己資料夾的圖。
  驗證方式：把該次 commit 新增的 webp 檔名逐一 curl `R2/cards/{folder}/{檔名}.png`，全部 200 才算補齊（這次 146 張全過）。
- 2026-12-14 已部署 GitHub Pages，公告新增「12/14 更新內容 : hBP10「グローリー・エコー」卡表上線；部分PR卡補齊」，
  並把 5/22、6/18、6/19 三則舊公告註解掉。

- **2026-12-22 補齊 hBP10 高版本 124 張**（SEC 4、OUR 6、UR 12、SR 37、HR 6、S 53、SY エール 6），
  並新增 `hSS01`「クリスマススペシャルセット2026」3 張。12/14 上線時只有普通版，
  新彈上線後要再對一次官網 `cardlist/cardsearch_ex?expansion=<彈數>&view=image`（含主推與エール，比 sync-cards 完整）。

### 新彈 / 新卡圖標準流程
```bash
# 1. 卡表資料（新彈用這支，含主推卡與復刻卡）
node fetch-set.cjs <彈數>            # 先預覽，確認沒有「未對應標籤」「缺譯名」警告
node fetch-set.cjs <彈數> --write

# 2. 卡圖：官方 PNG → webp（Q=92 是 ImageMagick 預設值，與既有圖一致）
#    直接 magick in.png out.webp 即可，不用加參數

# 3. 翻譯圖
.\process-images.ps1 -InputFolder "<翻譯圖資料夾>" -AutoRoute

# 4. 補其他資料夾的版本（例如 hPR 的促銷版）
node update-versions.cjs

# 5. 索引 + 打包
cd client && npm run build:index
npm run build
# 然後 deploy（cd client/dist → git add/commit/push origin gh-pages）
```
全新資料夾（如 hEB01、hCS01）另需三處掛載：
1. `update-versions.cjs` 的 `FOLDER_JSON` 加對應
2. `cardsConfig.jsx` import 新 JSON 並加進 `cardSets`（放前面＝卡片列表排前面）
3. `client/src/components/seriesList.js` 的 `SERIES_LIST` 加一筆（2026-12-16 起從 SearchBar 搬出來）

新標籤還要加進 `cardsConfig.jsx` 的 `allTags`，否則標籤篩選選單看不到。

### cardList JSON 的排列順序（2026-08-18 補記）

**JSON 陣列的順序 = 卡片列表的顯示順序。** `DeckBuilder.jsx` 用 `cardSets.flat()` 的 index
建 `folderOrderMap`，排序時直接吃這個順序，所以 JSON 怎麼排，畫面就怎麼出。

正確排列規則：

1. **先依卡片類型**：主推卡（Oshi）→ 角色卡（Member）→ 支援卡（Support）
2. **主推卡與角色卡再依顏色**：白 → 綠 → 紅 → 藍 → 紫 → 黃
   （`white → green → red → blue → purple → yellow`）
3. 支援卡不分顏色，依既有慣例照卡號排

顏色順序已從 hBP01~hBP08 全部 8 彈的實際資料驗證，8 彈完全一致，
並經確認無誤：**紫在黃前面**。

多色卡（例如 `["red","blue"]`）依既有資料是插在第一個顏色的區塊內。

**起始牌組（hSD）例外（2026-11-01 統一）**：不依顏色，改成每類內「本彈卡號在前、復刻卡在後」，各自照卡號：
主推 → 本彈成員 → 復刻成員 → 本彈支援 → 復刻支援。
原因：依顏色排時，hSD21 的藍色復刻卡 `hSD20-008`～`011` 會插在紫色主推 `hSD21-001` 和本彈成員中間。
官網的商品列表順序也不規則（例如 hSD20 把 `hSD20-014` 和復刻支援卡排在 `hSD20-008` 前面），所以不照官網。
hSD01～hSD21 已全部重排（其中 hSD02／07／08／13 原本就符合）。

`fetch-set.cjs` 產出時已直接照這個規則排序（步驟 5），新彈不需要再手動排。
`cardList_hEB01.json` 已於 2026-08-18 補排完成。

### ⚠️ 匯出圖片用的 R2 卡圖要另外上傳（2026-11-01 發現）

後端匯出牌組圖（`/export-deck`、分享頁 OG 圖）**不讀網站的 webp**，而是讀 Cloudflare R2：
`{CARDS_CDN}/{本站資料夾}/{卡號}{版本}.png`（[server.js](deck-api-server/server.js) 的 `CARDS_CDN`）。
R2 上缺圖時，匯出的牌組圖該格原本會變成「?」。

**2026-11-01 起後端會自動退回讀主站的 webp**（`loadCardImage()`，網址可用環境變數 `SITE_WEBP` 覆蓋），
主站看得到的卡一定匯出得出來，R2 缺圖不再出現「?」。R2 仍是首選來源（PNG 原圖畫質較好），
所以下面的上傳流程照做會更好，但漏傳不會壞。

**沿用原彈卡圖的復刻卡不用重複上傳**（2026-11-02 起）：讀取順序是
① R2 `{本站資料夾}/{檔名}.png` → ② R2 `{卡號前綴資料夾}/{檔名}.png` → ③ 主站 webp。
例如 hSD21 收錄的 `hSD20-008_C`，會直接用 R2 上 `hSD20/hSD20-008_C.png` 那張，
不必再傳一份到 `hSD21/`。

**2026-11-18 已補齊**：原本缺的 351 張中，12 張復刻卡由 ② 自動對到原彈 PNG（不上傳）；
其餘 339 張（hPR 195、hEB01 93、hBD24 27、energy 14、hCS01 5、hBP05 3、hBP07 1、hSD21 1）
都是獨立卡圖（PR 版、`_SR_02` 異圖等），從官方 CDN 下載原圖並逐張比對過本站 webp 後上傳。
現在全站 3149 張在 R2 上都有 PNG（不含 12 張靠 ② 的復刻卡）。

**新增卡圖後補 R2**（一鍵找缺圖＋下載）：
```bash
node fetch-r2-missing.cjs
```
- 比對全站 webp 與 R2，扣掉 ② 能對到的復刻卡，從官方依「同資料夾 → 卡號前綴資料夾 → 官方搜尋同檔名」找原圖
- 下載到 `r2upload/{本站資料夾}/{檔名}.png`（已在 .gitignore），官方找不到的列在 `r2upload/notfound.txt`

**上傳**（bucket `holotcg-cards`，路徑前綴 `cards/`；首次使用先 `npx wrangler login`，用 a29861171 的 Cloudflare 帳號）：
```bash
cd r2upload
find . -name "*.png" | sed 's#^\./##' | xargs -P 8 -I{} sh -c \
  'npx -y wrangler r2 object put "holotcg-cards/cards/{}" --file "{}" --content-type image/png --remote >/dev/null 2>&1 && echo "OK {}" || echo "FAIL {}"'
```
上傳完再跑一次 `node fetch-r2-missing.cjs`，應顯示「R2 實際缺 0 張」，之後可刪掉 `r2upload/`。

### 收工前跑一次健康檢查
用本文件最後的健檢腳本，兩個數字都要是 0：
- 孤兒圖片（有圖無索引）→ 忘了跑 `build:index`
- 版本錯誤（JSON versions 找不到對應圖）→ JSON 寫了不存在的版本，或圖還沒轉 webp

### 官方資料庫已知錯誤（sync-cards.cjs 內建黑名單）
- `hBP05/hBP02-085_HR.png`（2026-07-03 發現）：官方 decklog 的重複記錄，卡號掛 hBP02-085（HOLOLIVE FANTASY），
  圖片實際是 **hBP02-065 ネリッサ・レイヴンクロフト 的 HR 卡**（卡面右下角編號可證）。
  官方 API 中 hBP02-085 只有 U/S/P 版本，沒有 HR。
  誤下載會讓 ネリッサ 的圖繼承 HOLOLIVE FANTASY 的 LIMITED tag，出現在錯誤的篩選結果。
  已加入 sync-cards.cjs 的 `BLACKLIST`，若官方之後修正可移除。

### 生日卡（hBD）注意事項
生日卡**不在 decklog API 裡**（非構築合法卡），sync-cards.cjs 抓不到。
要用 `fetch-hbd24.cjs`：從官方卡表網站搜尋頁爬取
（`hololive-official-cardgame.com/cardlist/cardsearch/?keyword=hBD24&...&view=text`，有分頁），
自動下載圖檔＋建 JSON entry（color/譯名從同名主推卡複製）。
hBD25 出了之後把腳本裡的系列代號改掉重跑即可。
生日卡是全年陸續發售的，建議每隔幾個月跑一次確認有沒有新卡。

### API 額外用途
搜尋參數支援效果文字比對（`keyword_type: ["text"]`），可用來稽核資料缺漏，
例如搜「LIMITED」可以拿到官方完整限制卡清單，跟我們 JSON 的 tags 比對。
（2026-07-02 就是靠這個發現 6 張卡全部檔案都缺 LIMITED tag）

### 譯名變更的處理方式（2026-08-18 博衣こより 案例）
中文譯名改版時（`可佑理` → `小夜璃`），要動的地方有三處：
1. **tag**：`cardsConfig.jsx` 的 `allTags` + 各 cardList JSON 的 `tags`
2. **searchKeywords**：跨檔案散落各處，用腳本掃比較保險
3. **翻譯圖**：譯者重出的圖蓋掉舊檔（`process-images.ps1 -AutoRoute` 會自動歸位）

`searchKeywords` 的做法是**新譯名排前面、舊譯名保留在後**：
```json
["博衣こより", "博衣小夜璃", "博衣可佑理", "Hakui Koyori"]
```
直接取代會讓習慣舊稱呼的玩家搜不到，兩個都留沒有副作用。

同一角色的關聯字也要一起改：`AI可佑理`→`AI小夜璃`、`可佑理的助手君`→`小夜璃的助手君`。

---

## 2025-05-22 修復紀錄

### 修改內容

| 檔案 | 修改 |
|---|---|
| `client/src/cardList_hBP06.json` | hBP06-059 的 `versions` `_S.png` → `_SR.png`（版本名稱錯誤，實際圖檔為 `_SR`） |
| `client/src/cardList_hSD11.json` | hSD11-003 的 `versions` `_C.png` → `_C_re.png`（圖檔命名更新為 re 版） |
| `client/src/cardList_hSD11.json` | hSD11-004 的 `versions` `_U.png` → `_U_re.png`（同上） |
| `client/src/cardList_hSD14.json` | hSD14-010 的 `imageFolder` `hSD01/` → `hSD14/`（指向錯誤資料夾） |
| `client/src/cardList_PR.json` | hPR-002 的 `versions` 移除空的 `".png"` 條目 |
| `client/src/assets/imageIndex.json` | 執行 `npm run build:index` 重建，納入 2025Live_Set 的 8 張牌 |

### 2025Live_Set 問題原因
圖檔已放進 `client/public/webpcards/2025Live_Set/`，但 `imageIndex.json` 是自動產生的，需要手動執行 `npm run build:index` 才會更新。新增圖檔後記得重建。

---

## 系統架構說明

### imageIndex.json 的產生方式
- **腳本**：`client/scripts/build-image-index.cjs`
- **觸發時機**：`npm run dev` 和 `npm run build` 執行前會自動跑（`predev`/`prebuild`）
- **手動執行**：`cd client && npm run build:index`
- **掃描對象**：`client/public/webpcards/` 下所有非 `-trans` 資料夾的 `.webp`/`.png` 檔案
- **輸出**：`client/src/assets/imageIndex.json`（`byKey` + `versionsById`）

### 圖片命名規則
```
{卡片ID}{版本尾碼}.webp
例：hBP01-001_C.webp、hSD11-003_C_re.webp、hPR-002_P.webp
```

**已知版本尾碼**（在 `build-image-index.cjs` 的 `VERSION_ORDER` 定義排序）：
`_C`, `_C_2`, `_C_02`, `_U`, `_U_2`, `_U_02`, `_S`, `_S_02`, `_P`, `_P_1`, `_P_2`, `_P_3`, `_P_02`, `_R`, `_R_02`, `_RR`, `_RR_02`, `_SR`, `_UR`, `_HR`, `_SEC`

沒有尾碼的檔案（如 `hPR-002.webp`）會被視為 `_C` 版本。

### cardList JSON 的 `versions` 欄位
- 每個字串對應一個版本尾碼，格式為 `_XX.png`（帶副檔名）
- **不影響 UI 顯示**：實際顯示的版本由 `imageIndex.json` 的 `byKey` 決定，JSON 的 `versions` 僅作為 metadata 參考
- 因此 `versions` 填錯不會讓牌消失，但會造成 metadata 不一致

### 跨 Set 的復刻牌
卡片 ID 和 `imageFolder` 不同是**正常設計**，代表這張牌以不同圖在另一個 set 出現。例如：
- `hBP01-104` 在 `hSD11.json` 中 `imageFolder: hSD11/` → 使用 hSD11 資料夾內的圖

### 同卡號的 tags 只有一份（2026-08-18 釐清）
**同一個卡號的 tags 是固定的，不會因為收錄在哪一彈而不同。** 同角色但 tags 不同
（例如有沒有 `#夏季`）的是**不同卡號的不同卡**，不要混為一談。

目前 36 個 cardList JSON 共 1816 筆 entry、1262 個唯一卡號（**與官方卡表的卡號數完全相同**），
其中 554 筆是復刻重複。

### 2026-08-18 全站對帳結果（`audit-cards.cjs`）
**全部修完，四個項目現在都是 0。** 修正內容：

| 類型 | 筆數 | 內容 |
|---|---|---|
| tags 缺漏 | 22 | 最大宗是 hBP03 的 8 張支援卡 + hPR-002 漏 `#LIMITED`；hPR-001 さくらみこ 整組 tags 是空的 |
| hp 空白 | 683 | 幾乎都是 PR / TwinWafer 的復刻 entry |
| 期別抄錯 | 6 | hSD19-005~009 大空スバル 寫成 3期生/4期生 → **2期生**；hBP05-072 角巻わため 寫成 Gamers → **4期生** |
| grade 抄錯 | 5 | hBP02-025 大神ミオ（hBP02 + TwinWafer）、hBP03-032 赤井はあと、hBP06-079 大空スバル、hBP08-016 ときのそら 寫 debut → **1st** |
| hp 抄錯 | 3 | hBP01-023 ときのそら 110→**210**、hSD14-008 白上フブキ 160→**140**、hSD17-009 星街すいせい 180→**170** |
| color 抄錯 | 1 | hBD24-055 AZKi purple → **green**（手動改，見下方說明） |
| 自己加的 tags | 38 | 支援卡上加的主題標籤（`#歌`、`#Promise`、`#秘密結社holoX`、`#FLOW GLOW` 等），官方沒有 → **依指示全部刪除，先讓資料與官方一致**。之後若要重做「支援卡主題搜尋」，要另外設計一套自訂標籤機制，不要混進 `tags` 欄 |

**grade 那 4 張的根因查過了：沒有系統性原因，是各自獨立的抄寫錯誤。**
驗證方式：全站「官方 1st、且前一號是同角色 debut 卡」的組合共 127 張，只有這 4 張寫錯；
「有 `_S` 版本的角色卡」共 224 張也沒有相關性。1262 張裡錯 4 張 ≈ 0.3%。

⚠️ **color 不做自動修正**：官方頁面的色彩欄位只抓得到第一個 `<img alt>`，多色卡會漏掉其他顏色，
自動覆蓋等於把多色卡改成單色。所以 `audit-cards.cjs` 只回報 color 差異，要改請手動。

**新標籤上線時記得同步 `cardsConfig.jsx` 的 `allTags`**，否則篩選下拉選不到
（這次的 `卡埃拉的武器` 就是這種情況）。檢查指令：
```bash
node -e "const fs=require('fs'),p='client/src';const used=new Set();for(const f of fs.readdirSync(p).filter(x=>/^cardList_/.test(x)))for(const c of JSON.parse(fs.readFileSync(p+'/'+f,'utf8')))(Array.isArray(c.tags)?c.tags:[]).forEach(t=>used.add(t));const cfg=fs.readFileSync('client/src/components/cardsConfig.jsx','utf8');const listed=new Set(cfg.match(/export const allTags = \[([\s\S]*?)\];/)[1].match(/\"[^\"]+\"/g).map(x=>x.slice(1,-1)));console.log('資料有、選單沒有:',[...used].filter(t=>!listed.has(t)))"
```

**tags 來源**：官方卡表網站的 `view=text` 頁面有「タグ」欄（`fetch-set.cjs` 已在抓）；
**decklog API 沒有 tags 也沒有顏色**。

✅ 全站對帳已於 2026-08-18 執行完畢，見下方 `audit-cards.cjs`。

⚠️ **DeckBuilder 目前無法區分同卡號在不同彈的 tags**：[DeckBuilder.jsx](client/src/components/DeckBuilder/DeckBuilder.jsx)
的 `baseCardMap` 是用 **id 全域查「tags 最多的那一筆」**，不分 folder。所以只要任一彈
的 entry tags 較齊全，全部彈的同卡號都會吃到那一份。這也代表**復刻 entry 的
name / tags / hp / searchKeywords 實際上不會被顯示**——它們只提供 `imageFolder` 的排序位置。

---

## 卡片列表記憶體問題（2026-11-01 修正）

使用者回報單一分頁吃到 2 GB 以上。用 headless Chrome 實測（整個列表 3010 張捲到底）找到兩個原因：

1. **service worker 每張圖都跑一次 `trim()`**：`trim()` 要 `cache.keys()` 列出整個快取（約 600 筆），
   捲一次列表會連發 3000 次；而且每張圖都 `await cache.put()` 寫完才交給頁面。
   結果是請求塞車（快速捲動停下後，畫面上的圖 20 秒都載不完）、分頁記憶體多出約 1 GB。
   修法：`cache.put` 改用 `e.waitUntil` 背景寫入，`trim` 改成最多每 5 秒一次（[sw.js](client/public/sw.js)）。
2. **3000 張卡全部掛在 DOM 上**：改成虛擬捲動，只渲染畫面附近幾排（[CardArea.jsx](client/src/components/DeckBuilder/CardArea.jsx)）。
   另外卡片要在畫面上停留 150ms 才開始下載（`CardImage` 的 `deferLoad`）——
   **Chrome 不會取消已移出 DOM 的圖片下載**，快速捲過的卡若立刻發請求會排在佇列前面。

實測結果（分頁 renderer 行程記憶體／停下後畫面內圖片全部顯示的時間）：

| 情境 | 修正前 | 修正後 |
|---|---|---|
| 中速捲到底 | 約 1,400–1,600 MB | 約 410 MB／1 ms |
| 快速捲到底（10,000 px/s） | 1,339 MB／20 秒仍未載完 | 457 MB／0.3 秒 |

已知代價：從底部直接跳回頂端時，前 30 張圖約 0.8–0.9 秒才重新顯示（要再經 service worker 讀快取）；
一般往回捲幾排因為有上下緩衝列，不受影響。
若之後還想再降：列表改用約 220px 寬的縮圖，每張解碼後的記憶體約為原圖的 1/4。

---

## 組牌輔助功能（2026-08-18 新增）

### 篩選條件 ↔ 網址參數
2026-12-30 起全部可複選：同一組內是「或」，不同組之間是「且」。標籤可切換成「同時符合」（`tagall=1`）。
- 邏輯在 [cardFilter.js](client/src/utils/cardFilter.js)（讀寫網址、比對），畫面在 [FilterPanel.jsx](client/src/components/FilterPanel.jsx)，狀態是 `DeckBuilder` 的單一 `filters`。
- 網址：`?q=&type=&color=&grade=&series=&sub=&ver=&effect=&tag=`，多個值用逗號分隔，例 `?color=red,blue&ver=SR,UR`。舊的單一值網址仍可用。
- 沒選的條件**不寫進網址**；用 `replaceState`，所以上一頁不會回到前一個查詢。
- 新增篩選條件：加進 `FILTER_KEYS`、`cardMatcher` 和 `FilterPanel` 的選項。
- 選項順序寫在 `FilterPanel.jsx`：稀有度 `VERSIONS`、所屬 `GROUP_TAGS`、特徵 `TRAIT_TAGS`。`allTags` 有、但沒排進順序的標籤會補在特徵最後。字數長的標籤一列放兩個（`WIDE_TAGS`）。
- 版面原則：桌機和手機各分頁都不用捲動就看得到全部選項，按鈕等寬對齊。加選項後要看 360px 寬的手機。

### 卡片列表的例外名單 [cardExceptions.js](client/src/utils/cardExceptions.js)
列表由卡圖檔產生，「卡號＋版本」相同的只顯示一張（同圖復刻）。
- `HIDDEN_KEYS`：不存在的版本或重複的圖，不顯示。**卡圖檔不能刪**，舊牌組和分享代碼還會用到。
- `DISTINCT_KEYS`：檔名跟別彈撞名但卡圖不同，要各自顯示。新套組收錄同卡號、同稀有度但不同圖的卡時，加在這裡。

### 換掉同檔名的卡圖或翻譯圖
瀏覽器會永久快取卡圖。檔名不變只換內容時，把路徑加進 [sw.js](client/public/sw.js) 的 `REPLACED`，否則看過的人一直看到舊圖。卡圖還要一併更新 R2。

### 列印代牌（2026-12-30）
[ProxyPrintModal.jsx](client/src/components/DeckBuilder/ProxyPrintModal.jsx) 選張數，[proxyPdf.js](client/src/utils/proxyPdf.js) 在瀏覽器裡產生 PDF，不經過後端，也沒有另外裝套件。
- 版面：A4 直式 3×3，卡片 63×88 mm 緊貼排列，左右邊界 10.5 mm、上下 16.5 mm。四周黑線是裁切標示，卡片外框另有淡灰細線。
- 頁首有 50 mm 比例尺，用來檢查列印有沒有被縮放。PDF 內建字型只能放英數，要放中文得嵌入字型。
- 頁尾的 PROXY／非賣品聲明不要拿掉。官方對直接使用卡圖沒有明文許可，這個功能**不可以收費或跟贊助綁在一起**。
- 改版面後要用 PDF 工具量圖片尺寸，不能只看畫面。

### Deck Log 對照模式（2026-12-30）
[DeckLogHelper.jsx](client/src/components/DeckBuilder/DeckLogHelper.jsx)：把牌組列成清單，讓使用者在官方 Deck Log 逐張輸入並打勾。進度存在 `localStorage` 的 `holotcg.decklogDone`，換牌組就重新開始。
**不要做自動建立代碼**：Deck Log 使用規範（2026-11-24 修訂）禁止用工具、機器人自動操作。

### 起手機率 [OddsModal.jsx](client/src/components/DeckBuilder/OddsModal.jsx) + [odds.js](client/src/utils/odds.js)
超幾何分布，純前端。**不要求牌組滿 50 張**（跟「起手測試」不同，那個要求剛好 50），
未滿時以目前張數計算並在介面標註。

- `odds.js` 用**對數階乘**算組合數，直接算 C(50,7) 這種會爆 double
- 自我檢查：`node client/src/utils/odds.test.mjs`，改動 odds.js 後跑一次
- 目標可選 Bloom 階級 / 顏色 / 標籤 / 指定卡片，下拉**只列牌組裡真的有的**，
  避免選到永遠 0% 的選項

**多條件（最多 3 個）**用 `atLeastJoint()`，多變量超幾何分布。
關鍵是**同一張卡可能同時符合多個條件**（例如某張 debut 卡也帶 `#歌`），
所以先依「符合哪幾個條件」的 bitmask 把牌組切成**互斥的格子**再算，
不能把各條件的機率相乘，那會把重疊的卡重複計算。

演算法用 DP，並把「已滿足的張數」壓到需求上限（超過就不必再分辨）——
直接列舉每格抽幾張是 O(∏(count+1))，50 張牌會爆。
實測最壞情況（50 張抽 25、三條件、8 個格子）約 4ms。

`odds.test.mjs` 裡有容斥原理的手算對照，改動演算法後務必跑過。

### 正規牌組檢查 [deckCheck.js](client/src/utils/deckCheck.js)
**只提示、永不阻擋**——因為很多使用者是拿來查卡而不是組正規牌組。
底部「檢查」標籤點開才顯示清單，旁邊的「關閉檢查」可整組關掉（存 localStorage `deckCheck`）。

檢查的規則（只放官方明文的**構築**規則，不自己發明）：
- 主推卡 1 張、主卡組 50 張、能量卡 20 張
- 同一卡號最多 4 張（不同版本卡圖算同一張）；**能量卡不受此限**
- **エクストラ卡也不受 4 張上限**（卡面關鍵字「このホロメンはデッキに何枚でも入れられる」）

#### エクストラ卡清單 `client/src/unlimitedCards.json`
由 `audit-cards.cjs` 從官方卡表產生，2026-08-19 首次產出 **154 張**。

判斷依據是官方 HTML 的 **`<div class="extra">`** 區塊，**不能比對效果文字裡的「何枚でも」**——
有些卡只是在自己的效果文裡「提到」エクストラ卡，例如 hBP08-062 鷹嶺ルイ、
hBP08-091 クリエイターパソコン、hBP05-074 フレンドリーパソコン 都會誤判。
用官方的關鍵字搜尋 `keyword=エクストラ` 也不行，會連「エクストラブースター」這種收錄商品名一起撈到。

新彈上線後跑 `node audit-cards.cjs --refetch` 就會自動更新這份清單（有變動才寫檔）。
若某次抓到 0 張，腳本會保留舊檔不覆蓋——那通常代表官方頁面改版，要先確認 selector。

不檢查的：
- **LIMITED**——那是「1 回合只能用 1 張」的**使用**限制，不是構築限制
- 卡片顏色與主推的關係——不是構築規則

### 統計列
[DeckArea.jsx](client/src/components/DeckBuilder/DeckArea.jsx) 主卡組那一列已有 Bloom 階級
與支援卡分類，2026-08-18 補上**顏色配比**（多色卡每個顏色各算一次，所以總和會大於卡片數）。

---

## 新增卡片 SOP（手動流程，一般情況請優先用上方的自動同步工具）

### 1. 新增卡組
1. 在 `client/public/webpcards/{setName}/` 放入 `.webp` 圖檔
2. 在 `client/src/` 新增 `cardList_{setName}.json`，格式參考既有檔案
3. 在 `client/src/components/cardsConfig.jsx` import 新的 JSON，並加進 `cardSets` 陣列
4. **在 `client/src/components/seriesList.js` 的 `SERIES_LIST` 加一筆**（否則彈數篩選器選不到這個新套組）
5. 執行 `cd client && npm run build:index` 重建索引

### 2. 新增已有卡組的新圖（復刻/新版本）
1. 把圖檔放進對應資料夾，命名格式：`{ID}_{版本}.webp`
2. 在對應 `cardList_*.json` 的 `versions` 陣列加入新版本
3. 執行 `npm run build:index`

---

## 定期健康檢查腳本

在專案根目錄執行以下指令可快速驗證系統狀態：

```bash
node -e "
const fs = require('fs');
const path = require('path');
const idx = JSON.parse(fs.readFileSync('client/src/assets/imageIndex.json', 'utf8'));
const byKey = idx.byKey || {};
const srcDir = 'client/src';
const webpDir = 'client/public/webpcards';

// 1. 找孤兒圖片（在磁碟上但不在 imageIndex）
const folders = fs.readdirSync(webpDir).filter(f =>
  fs.statSync(path.join(webpDir, f)).isDirectory() && !f.endsWith('-trans')
);
let orphans = [];
for (const folder of folders) {
  for (const file of fs.readdirSync(path.join(webpDir, folder)).filter(f => f.endsWith('.webp'))) {
    const rel = folder + '/' + file;
    if (!Object.values(byKey).includes(rel)) orphans.push(rel);
  }
}
console.log('孤兒圖片（有圖無索引）:', orphans.length);
orphans.forEach(f => console.log(' ', f));

// 2. 找索引中版本錯誤的卡（JSON versions 指向不存在的 key）
const jsonFiles = fs.readdirSync(srcDir).filter(f => f.startsWith('cardList_') && f.endsWith('.json'));
let broken = [];
for (const jf of jsonFiles) {
  for (const card of JSON.parse(fs.readFileSync(path.join(srcDir, jf), 'utf8'))) {
    const folder = (card.imageFolder || '').replace(/\/\$/, '');
    for (const v of (card.versions || [])) {
      const s = v.replace(/\.(png|webp)\$/, '');
      if (!s) continue;
      const key = card.id + s + '@' + folder;
      if (!byKey[key]) broken.push(card.id + ' ' + v + ' (' + jf + ')');
    }
  }
}
console.log('版本錯誤（JSON versions 找不到對應圖）:', broken.length);
broken.forEach(b => console.log(' ', b));
"
```

正常狀態：兩個數字都應為 **0**。
