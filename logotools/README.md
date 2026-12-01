# LogoTools · Logo 自動裁切・套用工具組

> 從「商城活動日曆編輯器」（根目錄 `index.html`）抽出的獨立模組。
> 不依賴框架、不需要建置工具，用 `<script>` 引入就能放進新專案或既有的舊專案。

匯入 Logo 圖片後自動完成四件事：

1. **判斷背景色並保存**：統計圖片四邊的主色；透明底或四邊顏色不一致時記為白色（可自訂）。
2. **抓實際範圍並裁切**：從四邊 flood-fill 掉背景，只留下 Logo 本體，四邊 0% 留白。
3. **放入範圍・預設內縮 80%**：先貼齊高度，太寬的 Logo 自動改貼齊寬度，再縮到 80%。
4. **背景色回填**：容器底色改成原圖背景色，內縮後的留白和 Logo 底色看起來是連在一起的。

另外內建：

- **Logo 編輯工具**：右鍵選單（更換圖片／重設縮放／切換寬高貼齊／刪除回到待補／移除欄位／復原欄位）、把圖檔直接拖到格子裡換圖。
- **縮放**：滑鼠滾輪縮放、左鍵按住左右拖曳縮放、雙擊切換貼齊方式、鍵盤 `+` `−` `0`。
- **畫布旁的動態提醒 ICON**：自動貼在畫布右側，輪播操作動畫；游標移到 Logo 上會即時顯示縮放 %，換圖成功會閃「已自動裁切並套用」。
- **工單匯入**：Excel（.xlsx / .xls）或 CSV，依「Logo圖檔路徑／品牌名稱」自動對應上傳的圖檔。
- **格式**：PNG / JPG / WebP / GIF / BMP / **PSD**（8-bit 合併影像）。看檔頭判斷格式，所以 `logo.png_`、沒有副檔名的檔案也讀得到。

---

## 目錄

- [快速開始：看 Demo](#快速開始看-demo)
- [資料夾結構](#資料夾結構)
- [處理流程詳解](#處理流程詳解)
- [放進你的專案](#放進你的專案)
  - [新專案：最小範例](#新專案最小範例)
  - [舊專案：接到現有的 .logo-box](#舊專案接到現有的-logo-box)
  - [只用影像處理核心（沒有 UI）](#只用影像處理核心沒有-ui)
- [API 參考](#api-參考)
  - [LogoTools.core](#logotoolscore)
  - [LogoTools.matcher](#logotoolsmatcher)
  - [LogoTools.ticket](#logotoolsticket)
  - [LogoTools.slot](#logotoolsslot)
  - [LogoTools.editor](#logotoolseditor)
  - [LogoTools.hint](#logotoolshint)
  - [事件 lt:change](#事件-ltchange)
  - [CSS 變數與 class](#css-變數與-class)
- [工單格式](#工單格式)
- [暫存與還原](#暫存與還原)
- [匯出圖片（html2canvas）](#匯出圖片html2canvas)
- [與原日曆專案的對照表](#與原日曆專案的對照表)
- [瀏覽器支援與限制](#瀏覽器支援與限制)
- [常見問題](#常見問題)
- [版本紀錄](#版本紀錄)

---

## 快速開始：看 Demo

直接用 Chrome / Edge 打開 `logotools/index.html`（雙擊即可，不需要伺服器）。

| 按鈕 | 作用 |
| --- | --- |
| **一鍵 Demo** | 即時產生 9 張虛構品牌 Logo（實色底 JPG、透明 PNG、白底大留白、PSD、`.png_`、直式、超寬、漸層底）＋一份 10 列的工單，走跟手動上傳完全相同的流程。其中一列故意沒有圖檔，示範「待補」。 |
| 匯入工單 | 選 `.xlsx` / `.xls` / `.csv`。多個頁簽時會出現下拉選單（最新的排最前面）。 |
| 匯入 Logo 圖片 | 多選圖片（含 PSD），同檔名會覆蓋，其餘追加。 |
| 匯入 Logo 資料夾 | 選整個資料夾，取代目前所有圖片。 |
| 清除全部 | 重新開始。 |
| 下載範例工單 CSV／示範素材包 ZIP | 拿去測「手動匯入」流程：解壓後先匯入 `工單範例.csv`，再匯入 `logos` 資料夾。 |

側邊「參數」可以即時調整內縮比例、背景容許差（會重新裁切）、滾輪縮放是否要按住 Alt / Ctrl。

畫面下方「處理流程明細」會逐張列出四個步驟的結果：偵測到的背景色、綠框標示的實際範圍、內縮放入（未回填）、背景回填後的樣子，並可「在畫布中定位」或「下載裁切 PNG」。

> 用「匯入工單」讀 Excel 時需要連網（自動從 CDN 載入 SheetJS）；CSV 和其他功能完全離線可用。

---

## 資料夾結構

```
logotools/
├─ index.html                 Demo 頁
├─ README.md                  本文件
├─ css/
│  └─ logotools.css           ★ 樣式（slot、右鍵選單、動態提醒），全部 lt- 前綴
├─ js/
│  ├─ logotools.core.js       ★ 必要：格式辨識、PSD 解碼、背景色判斷、範圍裁切
│  ├─ logotools.slot.js       ★ 必要：放圖、貼齊、內縮、背景回填、待補、縮放、狀態存取
│  ├─ logotools.editor.js     選用：右鍵選單、滾輪／拖曳／鍵盤縮放、拖放換圖
│  ├─ logotools.hint.js       選用：畫布旁動態提醒 ICON
│  ├─ logotools.matcher.js    選用：檔名正規化、圖片池、工單 ↔ 圖檔對應
│  └─ logotools.ticket.js     選用：Excel / CSV 工單解析
└─ demo/                      只給 Demo 頁用，正式專案不用複製
   ├─ demo.css
   ├─ demo.js                 頁面串接（可當整合範例參考）
   ├─ demo-assets.js          用 Canvas 產生示範 Logo、PSD、ZIP
   └─ sample-ticket.csv       範例工單（對應示範 Logo 的檔名）
```

**載入順序**：`core` → `matcher` → `ticket` → `slot` → `editor` → `hint`。
每支檔案都掛在同一個全域物件 `window.LogoTools` 底下，彼此只在執行時互相呼叫；`editor` 需要 `core` + `slot`，`hint` 需要 `slot`。

刻意不用 ES module：原專案是直接雙擊 HTML 開啟（`file://`），`<script type="module">` 在 `file://` 會被 CORS 擋掉。若你的專案有打包工具，直接把這幾支檔案當成 side-effect import 即可（`import './logotools.core.js'`），之後從 `window.LogoTools` 取用。

---

## 處理流程詳解

`LogoTools.core.process(file)` 內部做的事：

```
檔案 ──► sniffFormat（看檔頭）──► PSD? decodePsd : createImageBitmap
     ──► 縮成最長邊 900px 的分析圖
     ──► analyze()
          ├─ 取四邊像素，RGB 各量化成 16 階，統計主色與佔比 edgeRatio
          ├─ 四邊透明像素 > 6%       → mode = transparent：依 alpha 找範圍
          ├─ 主色佔比 ≥ 18%          → mode = solid：從四邊 flood-fill「與主色距離 ≤ tolerance」的像素，
          │                                         沒被填到的可見像素就是 Logo
          └─ 都不是                  → mode = uncertain：不猜、不裁切
     ──► 換算回原圖座標，裁切（裁完仍 ≥ 98.5% 原尺寸就視為不需裁切）
     ──► 回傳 PreparedLogo（dataURL、canvas、範圍、背景色…）
```

接著 `LogoTools.slot.setImage(slot, prepared)`：

```
清空 slot ──► 插入 <img class="lt-img">
         ──► slot 背景色 = prepared.backgroundColor（inline !important）
         ──► 圖片載入後 fit('auto')：
               等比例貼高後的寬度 > 可用寬度 ? 貼寬（lt-fit-width）: 貼高（lt-fit-height）
         ──► CSS：transform: scale(--lt-inset-scale) scale(--lt-user-scale)
               = 內縮 80% × 使用者縮放（預設 1）
```

### 背景色規則

| 情況 | mode | `backgroundColor`（回填用） | `detectedBackground` | `backgroundSource` |
| --- | --- | --- | --- | --- |
| 四邊有一致實色 | `solid` | 偵測到的顏色 | 同左 | `edge` |
| 透明底 | `transparent` | `fallbackBackground`（預設白） | `null` | `transparent` |
| 四邊顏色太雜（漸層、照片） | `uncertain` | `fallbackBackground` | `null` | `fallback` |

設計原則：**只改裁切矩形，不去背、不改色、不改透明度；判斷不出來就保留原圖。**

### 參數怎麼調

| 參數 | 預設 | 什麼時候調 |
| --- | --- | --- |
| `tolerance` | 48 | JPEG 背景有雜訊、裁不乾淨 → 調高；裁切吃到 Logo 邊緣（Logo 顏色接近底色）→ 調低 |
| `minEdgeRatio` | 0.18 | 背景其實是實色卻被判成 uncertain → 調低 |
| `paddingRatio` | 0 | 想保留一點外框留白，例如 `0.05` = 長邊的 5% |
| `analysisMaxSize` | 900 | 超細線條 Logo 被裁掉 → 調高（會變慢） |
| `fallbackBackground` | `rgb(255, 255, 255)` | 透明 Logo 想放在別的底色上 |
| 內縮 `--lt-inset-scale` | 0.8 | `LogoTools.slot.setInset(0.9)` 或 CSS 直接覆寫 |

---

## 放進你的專案

### 新專案：最小範例

```html
<link rel="stylesheet" href="logotools/css/logotools.css">

<div id="board">
  <div class="lt-slot lt-slot--pill" id="slotA"></div>
</div>
<input type="file" id="pick" accept="image/*,.psd,.png_">

<script src="logotools/js/logotools.core.js"></script>
<script src="logotools/js/logotools.slot.js"></script>
<script src="logotools/js/logotools.editor.js"></script>
<script src="logotools/js/logotools.hint.js"></script>
<script>
  const slot = document.getElementById('slotA');
  LogoTools.slot.setPending(slot);                       // 先顯示「待補」

  LogoTools.editor.attach({ root: document.getElementById('board') }); // 右鍵 / 滾輪 / 拖曳
  LogoTools.hint.attach(document.getElementById('board'));            // 畫布旁提醒

  document.getElementById('pick').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const prepared = await LogoTools.core.process(file);  // ① 背景色 ② 裁切
    LogoTools.slot.setImage(slot, prepared);              // ③ 內縮放入 ④ 背景回填
  });
</script>
```

`.lt-slot--pill` 是原日曆的膠囊尺寸（125×49、padding 4px、全圓角）。要別的尺寸就不要加這個 class，自己給 `.lt-slot` 寬高即可。

### 搭配工單：一次對應整批圖片

```js
// 1. 解析工單
const ticket = await LogoTools.ticket.parseFile(ticketFile);   // { rows:[{day,type,name,logo}], ... }

// 2. 批次處理圖片並建立圖片池
const pool = LogoTools.matcher.createPool();
const res = await LogoTools.core.processFiles(imageFiles, {
  onProgress: (done, total, file) => status.textContent = `裁切中 ${done}/${total}：${file.name}`
});
res.items.forEach(({ file, result }) => pool.add(file.name, result));

// 3. 每一列找圖，放進對應的 slot
ticket.rows.forEach(row => {
  const slot = findSlotFor(row);                         // 你的版面邏輯
  const hit = pool.matchAny([row.logo, row.name]);       // 先比 Logo圖檔路徑，再比品牌名稱
  if (hit) LogoTools.slot.setImage(slot, hit.value);
  else LogoTools.slot.setPending(slot);                  // 找不到 → 待補
});
```

完整串接（進度條、重新處理、手動更換紀錄）可以看 `demo/demo.js`。

### 舊專案：接到現有的 .logo-box

以根目錄的日曆編輯器為例，既有結構是 `.bar > .logo-box > img`。

**1. 引入檔案**（放在原本 `<script>` 之前或之後都可以）

```html
<link rel="stylesheet" href="logotools/css/logotools.css">
<script src="logotools/js/logotools.core.js"></script>
<script src="logotools/js/logotools.matcher.js"></script>
<script src="logotools/js/logotools.slot.js"></script>
<script src="logotools/js/logotools.editor.js"></script>
<script src="logotools/js/logotools.hint.js"></script>
```

**2. 把既有容器掛成 slot**

```js
document.querySelectorAll('.logo-box').forEach(el => LogoTools.slot.mount(el));
```

`mount()` 只會加上 `lt-slot` class 與 `tabindex`，不改動既有內容。動態新增的 `.logo-box`（例如工單重新產生日曆後）記得再呼叫一次。

**3. 啟用編輯器與提醒**

```js
LogoTools.editor.attach({
  root: document.getElementById('canvas'),
  slotSelector: '.lt-slot',
  removable: true,
  removeTarget: slot => slot.closest('.bar') || slot,     // 「移除」隱藏整條 bar，保留佔位
  onReplace: () => window.__calendarScheduleSave && window.__calendarScheduleSave(50)
});
LogoTools.hint.attach(document.getElementById('canvas'));
```

**4. 換掉原本的放圖呼叫**

```js
// 原本
const prepared = await window.__prepareLogoFile(file);
setBoxToImage(box, prepared.url, file.name, prepared.backgroundColor);
// 改成
const prepared = await LogoTools.core.process(file);
LogoTools.slot.setImage(box, prepared);
```

**5. 移除會重複作用的舊腳本**（否則同一張圖會被兩套邏輯同時縮放）

| 原 `index.html` 裡的腳本區塊 | 判斷方式 | 由誰取代 |
| --- | --- | --- |
| 拖曳縮放（`isScalableLogoImg` / `onDown` / `onMove`） | 搜尋 `isScalableLogoImg` | `editor`（`drag: true`） |
| 右鍵選單（`logo-context-menu`、`#replaceLogoInput`） | 搜尋 `logo-context-menu` | `editor`（`contextMenu: true`） |
| 雙擊切換（`fit-by-width` 的 dblclick） | 搜尋 `applyDefaultFit` | `slot.fit()` + `editor`（`dblclickToggleFit`） |
| 邊緣取色（`sampleEdgeBackground`） | 搜尋 `applyLogoBoxBgFromImg` | `slot.setImage()` 內建 |
| 側邊 `.drag-hint` 卡片 | 搜尋 `drag-hint` | `hint.attach()` |

不想一次換完也可以：**只用 `core` 取代 `__prepareLogoFile`**，其他舊腳本保留，結果完全相同（演算法與參數是直接搬過來的）。

**6. CSS 注意**

- 原專案有 `.logo-box{background:#fff !important}`，`slot.setBackground()` 用 inline `!important` 寫入，所以會蓋過去，不用改。
- 原本的內縮變數是 `--logo-inset-scale`，LogoTools 用 `--lt-inset-scale`。兩套並存時想共用滑桿：
  ```css
  :root { --lt-inset-scale: var(--logo-inset-scale, 0.8); }
  ```
- `.lt-slot > .lt-img` 的權重高於原本的 `.logo-box img`，`transform` 以 LogoTools 為準。

### 只用影像處理核心（沒有 UI）

```js
const p = await LogoTools.core.process(file, { tolerance: 40 });
p.url;              // 裁切後 PNG dataURL
p.backgroundColor;  // 'rgb(22, 119, 255)'
p.crop;             // { x, y, w, h }（原圖座標）
p.canvas;           // 裁切後 canvas，可直接 drawImage 到你自己的畫布
```

只需要 `logotools.core.js` 一支檔案。

---

## API 參考

### LogoTools.core

| 方法 | 說明 |
| --- | --- |
| `process(input, options?) → Promise<PreparedLogo>` | 主流程。`input` 可以是 `File` / `Blob` / `ArrayBuffer` / `Uint8Array` / 圖片 URL（含 dataURL）/ `HTMLImageElement` / `HTMLCanvasElement` / `ImageBitmap` |
| `processFiles(files, options?) → Promise<{items, loaded, cropped, failed, errors}>` | 逐張處理並讓出主執行緒；`options.onProgress(done, total, file, result, error)`。`items = [{file, result}]`、`errors = [{file, error}]` |
| `analyze(imageData, w, h, options?)` | 純計算：回傳 `{x, y, w, h, cropped, mode, backgroundColor, edgeRatio}` |
| `toCanvas(input, options?) → Promise<{canvas, format, name}>` | 各種輸入轉 canvas |
| `decodePsd(bytes) → Promise<HTMLCanvasElement>` | 讀 PSD 合併影像 |
| `sniffFormat(bytes)` | `'png' \| 'jpg' \| 'gif' \| 'bmp' \| 'webp' \| 'psd' \| ''` |
| `sampleEdgeColor(imgOrCanvas, {fallback})` | 舊圖補救用：渲染後的邊緣主色（忽略接近白色） |
| `parseColor(str)` / `toHex(str)` / `readableText(str)` | 顏色小工具 |
| `DEFAULTS` | 預設參數物件，可直接修改成全域預設 |

**options（`process` / `processFiles`）**

| 參數 | 預設 | 說明 |
| --- | --- | --- |
| `tolerance` | `48` | 與背景色的 RGB 距離容許差 |
| `minEdgeRatio` | `0.18` | 四邊主色最低佔比 |
| `transparentEdgeRatio` | `0.06` | 四邊透明比例超過即視為透明底 |
| `alphaThreshold` | `12` | alpha 大於此值才算可見 |
| `analysisMaxSize` | `900` | 分析圖最長邊 |
| `paddingRatio` | `0` | 裁切外擴留白（長邊比例） |
| `keepThreshold` | `0.985` | 裁切後仍 ≥ 此比例就不裁 |
| `fallbackBackground` | `'rgb(255, 255, 255)'` | 透明／不明確時的回填色 |
| `outputType` / `outputQuality` | `'image/png'` / `0.95` | 裁切結果格式 |
| `keepSource` | `false` | 結果附帶原圖 `source` canvas（做預覽用，用完請 `delete`） |
| `maxPixels` | `14000000` | PSD 像素上限 |

**PreparedLogo**

```ts
{
  name: string;              // 原始檔名
  format: string;            // 實際格式
  url: string;               // 裁切後 dataURL
  canvas: HTMLCanvasElement; // 裁切後 canvas
  width: number; height: number;          // 裁切後尺寸（同 cropWidth / cropHeight）
  originalWidth: number; originalHeight: number;
  crop: { x: number; y: number; w: number; h: number };
  cropped: boolean;
  mode: 'solid' | 'transparent' | 'uncertain' | 'empty';
  edgeRatio: number;         // 四邊主色佔比
  backgroundColor: string;   // 回填色（已套用 fallback）
  detectedBackground: string | null;
  backgroundSource: 'edge' | 'transparent' | 'fallback';
  source?: HTMLCanvasElement; // keepSource 時
}
```

### LogoTools.matcher

```js
const pool = LogoTools.matcher.createPool({ overwrite: false, folderKeys: false });
pool.add('NOVA SPORTS.png', value, { path: file.webkitRelativePath });
pool.match('11月/BOD/nova sports.png'); // → { value, key, how: 'exact' | 'ext' | 'fuzzy', query } | null
pool.find(query);                        // → value | null
pool.matchAny([row.logo, row.name]);     // 依序嘗試
pool.remove(value); pool.clear(); pool.size;
pool.toJSON(); pool.load(json);
```

比對順序（與原專案相同）：

1. 候選字串：原字串、路徑最後一段、去副檔名。全部經過 `normalize()`（去空白、去全/半形括號、轉小寫）。
2. `exact`：完全相同。
3. `ext`：補上 `.png` / `.jpg` / `.jpeg` / `.webp` 後相同。
4. `fuzzy`：長度 ≥ 4 且不是通用字（logo、img、圖檔…）時，互相包含就算對到。例如工單寫 `BLUE WAVE (官方).png` 也能對到 `BLUE WAVE.png`。

同一個 key 先放先贏（`overwrite: true` 改為後放覆蓋）。`folderKeys: true` 會把上層資料夾名稱也加入索引（原專案只拿來除錯，預設關閉以免誤配）。

其他：`normalize(s)`、`stripExt(name)`（支援 `.png_`）、`baseName(path)`、`isGenericToken(s)`、`HOW_LABEL`。

### LogoTools.ticket

| 方法 | 說明 |
| --- | --- |
| `parseFile(file, {sheet?, columns?, xlsxUrl?}) → Promise<Ticket>` | `.xlsx/.xls/.xlsm` 用 SheetJS；其他當 CSV/TSV（UTF-8，失敗自動改 Big5） |
| `parseCSVText(text, options?)` | 直接解析 CSV 字串 |
| `rowsFromMatrix(matrix, options?)` | 從 2D 陣列找表頭、抽資料列 |
| `parseCSV(text, delimiter?)` | RFC4180 CSV → 2D 陣列 |
| `dayFromValue(v)` | `12`、`'12日'`、`'2026/12/12'`、`'12/12'`、Date、Excel 序號 → `12` |
| `toCSV(rows, headers?)` | rows → 含 BOM 的 CSV 字串 |
| `ensureXLSX(url?)` | 沒有 `window.XLSX` 時從 CDN 載入 SheetJS 0.18.5 |
| `COLUMN_ALIASES` | 欄位別名表，可直接修改 |

```ts
Ticket = {
  fileName: string;
  sheet: string;          // 實際使用的頁簽（CSV 為 'CSV'）
  sheetNames: string[];   // 全部頁簽（新 → 舊）
  candidates: string[];   // 有找到表頭的頁簽
  headerRow: number;      // 表頭在第幾列（0 起算）
  columns: { logo?, name?, day?, type? };   // 欄位索引
  headers: string[];
  rows: Array<{ index, sourceRow, day: number|null, type, name, logo, raw: Record<string,string> }>;
}
```

### LogoTools.slot

| 方法 | 說明 |
| --- | --- |
| `mount(el, {inset?})` | 把既有元素變成 slot（加 `lt-slot`、`tabindex`，並追蹤尺寸變化自動重新貼齊） |
| `create({tag, className, key, inset, pending, pendingText})` | 建立新 slot（預設為待補狀態） |
| `setImage(slot, preparedOrUrl, {backgroundColor, alt, scale, fit, silent})` | 放圖。傳 `PreparedLogo` 會自動帶入 url / 背景色 / 檔名；只傳 URL 且沒給背景色時會用邊緣取色補救 |
| `setPending(slot, text?, {editable, silent})` | 回到「待補」（預設可直接打字） |
| `clear(slot)` | 完全清空 |
| `fit(slot, 'auto' \| 'width' \| 'height')` / `toggleFit(slot)` | 貼齊方式；手動切換後不再自動判斷 |
| `setInset(scale, target?)` / `getInset(target?)` | 內縮比例（0.3 ~ 1），`target` 預設 `:root` |
| `setScale(slot, v, {silent, source})` / `zoomBy(slot, factor)` / `getScale(slot)` | 使用者縮放（0.4 ~ 2.2，可改 `defaults.minScale/maxScale`） |
| `setBackground(slot, color)` | 回填背景色（空字串 = 清除） |
| `setRemoved(slot, bool, target?)` / `isRemoved(slot, target?)` | 移除／復原欄位（保留佔位） |
| `setBusy(slot, bool)` | 顯示處理中 |
| `getState(slot)` / `setState(slot, state)` | 存取可 JSON 化的狀態 |
| `hasImage(slot)` / `imgOf(slot)` / `isSlot(el)` / `closestSlot(el)` | 查詢 |
| `defaults` | `{ pendingText:'待補', editablePending:true, minScale:0.4, maxScale:2.2, inset:0.8, sampleWhenNoColor:true, ... }` |

### LogoTools.editor

```js
const editor = LogoTools.editor.attach({
  root: document,              // 監聽範圍（建議傳畫布元素）
  slotSelector: '.lt-slot',
  ignoreSelector: '[data-lt-static]', // 純展示用的 slot 加這個屬性就不會被編輯
  wheel: true,
  wheelModifier: null,         // null | 'alt' | 'ctrl' | 'shift'
  wheelSensitivity: 0.0012,
  drag: true,
  dragPixelsPerUnit: 120,      // 拖 120px = 縮放 ±1.0
  dblclickToggleFit: true,
  contextMenu: true,
  keyboard: true,
  removable: false,
  removeTarget: slot => slot,
  accept: 'image/*,.psd,.png_',
  processOptions: {},          // 傳給 core.process（例如 { tolerance: 40 }）
  labels: {},                  // 覆寫選單文字（見 LogoTools.editor.LABELS）
  onReplace(slot, prepared, file) {},
  onError(err, slot) {}
});

editor.openMenu(slot, x, y); editor.openMenuAtSlot(slot); editor.closeMenu();
editor.pickFile(slot);                 // 開檔案視窗換圖
await editor.replaceWith(slot, file);  // 程式換圖（一樣走裁切流程）
editor.set('wheelModifier', 'alt');    // 執行中改設定
editor.detach();
```

| 操作 | 行為 |
| --- | --- |
| 右鍵 Logo | 更換圖片… / 重設縮放（顯示目前 %）/ 改為寬度（高度）貼齊 / 刪除圖片（回到待補）/ 移除欄位 |
| 右鍵「待補」 | 更換圖片… / 移除欄位 |
| 右鍵已移除的欄位 | 復原欄位（滑過已移除的位置會出現虛線框） |
| 滾輪 | 游標在 Logo 上縮放（觸控板捏合也可以） |
| 左鍵按住左右拖曳 | 縮放（觸控同樣可用） |
| 雙擊 | 切換寬／高貼齊 |
| 把圖檔拖到格子 | 直接換圖 |
| 鍵盤（slot 取得焦點時） | `Enter` / `Menu` / `Shift+F10` 開選單、`+` `−` 縮放、`0` 重設、`F` 切換貼齊；選單內 `↑` `↓` `Esc` |

### LogoTools.hint

```js
const hint = LogoTools.hint.attach(canvasEl, {
  placement: 'auto',   // auto：右側放得下就放右側，否則縮成圓鈕停在畫布右上角 | right | left | inside
  offset: 14,
  interval: 3600,      // 輪播間隔 ms
  wheelModifierLabel: '',   // 'Alt' → 文案改成「按住 Alt + 滾輪」
  tips: LogoTools.hint.TIPS, // [{ id:'wheel'|'drag'|'menu', title, text }]
  storageKey: 'lt-hint-collapsed', // 使用者收合狀態存在 localStorage
  zIndex: 9000
});
hint.notify('已套用 12 個 Logo', '2 格待補');  // 閃一下完成提示
hint.show('drag'); hint.update(); hint.collapse(); hint.expand(); hint.destroy();
```

- 使用 `position: fixed` 跟著畫布捲動，停留在視窗內；畫布捲出畫面時自動隱藏。
- 本身不在畫布 DOM 內，並帶 `data-html2canvas-ignore`，不會被截圖輸出。
- `placement: 'auto'` 不會自動放左側（畫布左邊通常是側邊欄）；確定左側有空位再指定 `'left'`。
- 想在畫布右側固定留空間給它：替畫布外層加 `margin-right: 256px`（demo 在寬度 ≥ 1180px 時這樣做）。
- 支援 `prefers-reduced-motion`：會停掉所有動畫。

### 事件 lt:change

所有 slot 變更都會在 slot 上觸發會冒泡的 `CustomEvent('lt:change')`，適合拿來做自動暫存：

```js
canvas.addEventListener('lt:change', (e) => {
  const { type, slot } = e.detail;
  // type: 'image' | 'load' | 'pending' | 'scale' | 'fit' | 'remove' | 'restore' | 'clear'
  // scale 事件另有 e.detail.scale 與 e.detail.source（wheel | drag | key | menu | api）
  scheduleSave();
});
```

批次放圖時用 `setImage(slot, p, { silent: true })` 可以不觸發事件，最後再自己存一次。

### CSS 變數與 class

| 變數 | 預設 | 用途 |
| --- | --- | --- |
| `--lt-inset-scale` | `0.8` | 內縮比例 |
| `--lt-slot-bg` | `#fff` | slot 預設底色 |
| `--lt-accent` | `#ee4d2d` | 處理中、拖放外框 |
| `--lt-focus` | `#2f80ed` | 鍵盤焦點外框 |
| `--lt-pending-color` / `--lt-pending-size` | `#111` / `16px` | 待補文字 |
| `--lt-menu-bg` / `--lt-menu-text` / `--lt-menu-hover` / `--lt-menu-danger` | | 右鍵選單 |
| `--lt-hint-bg` / `--lt-hint-text` / `--lt-hint-muted` / `--lt-hint-line` / `--lt-hint-accent` | 深色卡片 | 動態提醒 |

| class | 意義 |
| --- | --- |
| `.lt-slot` / `.lt-slot--pill` | slot / 原專案膠囊尺寸 |
| `.lt-img.lt-fit-height` / `.lt-fit-width` | 貼高 / 貼寬 |
| `.lt-is-pending` / `.lt-is-busy` / `.lt-is-dropping` / `.lt-is-dragging` / `.lt-is-removed` | 狀態 |
| `.lt-menu` / `.lt-hint` | 右鍵選單 / 動態提醒 |
| `[data-lt-static]` | 純展示 slot（不可編輯、提醒不反應） |

slot 上的 data 屬性：`data-lt-scale`、`data-lt-bg`、`data-lt-fit`、`data-lt-name`、`data-lt-key`。

---

## 工單格式

只要表格中某一列含有下列任一欄位名稱，那一列就會被當成表頭（先比對完全相同，再比對包含）：

| 欄位 | 可接受的欄位名稱 |
| --- | --- |
| Logo 檔名 | `Logo圖檔路徑`、`Logo圖檔`、`Logo檔名`、`Logo檔案`、`圖檔路徑`、`圖檔名稱`、`圖檔`、`檔名`、`Logo`、`file`、`filename`、`image` |
| 品牌名稱 | `品牌名稱`、`品牌`、`店家名稱`、`賣場名稱`、`活動名稱`、`名稱`、`brand`、`name` |
| 日期 | `活動日`、`活動日期`、`日期`、`日`、`day`、`date` |
| 類型 | `活動類型`、`類型`、`版位`、`type`、`category` |

- 至少要有「Logo 檔名」，或「品牌名稱 + 日期／類型」。
- 表頭之前的標題列、空白列會略過；表頭之後**第一個整列空白**就停止（工單下方常接著別的表）。
- Excel 多頁簽：由最後一個頁簽往前找第一個有表頭的（新工單通常加在最右邊），也可用 `{ sheet: '12月' }` 指定。
- 自訂欄位名稱：`parseFile(file, { columns: { logo: ['素材檔名'], name: ['廠商'] } })`（會排在預設別名前面）。

範例（`demo/sample-ticket.csv`）：

```csv
活動日,活動類型,品牌名稱,Logo圖檔路徑
1,超級品牌日,晨光咖啡,11月/BOD/晨光咖啡.jpg
4,今日旗艦店,BLUE WAVE,BLUE WAVE (官方).png
10,今日旗艦店,鮮果園,鮮果園.png
```

原日曆工單「商城活動日曆」頁簽裡的 `活動類型 / 活動日 / Logo圖檔路徑` 表格可以直接讀。

---

## 暫存與還原

```js
// 存
const snapshot = [...document.querySelectorAll('.lt-slot')].map(s => ({
  key: s.dataset.ltKey,
  state: LogoTools.slot.getState(s)   // { src, name, backgroundColor, scale, fit, pending, pendingText }
}));
localStorage.setItem('logos', JSON.stringify(snapshot));  // 圖多的話建議改存 IndexedDB

// 還原
JSON.parse(localStorage.getItem('logos') || '[]').forEach(({ key, state }) => {
  const s = document.querySelector(`.lt-slot[data-lt-key="${CSS.escape(key)}"]`);
  if (s) LogoTools.slot.setState(s, state, { silent: true });
});
```

`src` 是 dataURL（裁切後 PNG），可直接 JSON 化；移除狀態（`lt-is-removed`）掛在 `removeTarget` 上，需要的話自行另存。

---

## 匯出圖片（html2canvas）

- 內縮與縮放都是 CSS `transform: scale()`，html2canvas 1.4 以上會照實際渲染結果輸出。
- `.lt-menu`、`.lt-hint` 都帶 `data-html2canvas-ignore`，也不在畫布 DOM 內，不會被輸出。
- slot 背景色是 inline style，輸出時會保留。
- 若你的匯出流程會自己重算 `<img>` 尺寸（例如原專案的 `inlineImagesForExport`），請讀 `getComputedStyle(img).transform` 取得最終縮放倍率，而不是 `img.dataset.scale`（LogoTools 的縮放值存在 `slot.dataset.ltScale`）。
- 匯出前可設 `window.__EXPORTING = true` 之類的旗標並 `editor.closeMenu()`，避免選單殘留。

---

## 與原日曆專案的對照表

| 原 `index.html` | LogoTools |
| --- | --- |
| `window.__prepareLogoFile(file)` | `LogoTools.core.process(file)` |
| `visibleBounds(imageData, w, h)` | `LogoTools.core.analyze(imageData, w, h)` |
| `decodePsdComposite(bytes)` | `LogoTools.core.decodePsd(bytes)` |
| `sniffImageFormat(bytes)` | `LogoTools.core.sniffFormat(bytes)` |
| `setBoxToImage(box, url, alt, bg)` | `LogoTools.slot.setImage(box, prepared)` |
| `setBoxToPending(box)` | `LogoTools.slot.setPending(box)` |
| `window.__applyCalendarLogoFit(img)` | `LogoTools.slot.fit(slot)` |
| `sampleEdgeBackground(img)` | `LogoTools.core.sampleEdgeColor(img)` |
| `window.__applyLogoBoxBgFromImg(img, color)` | `LogoTools.slot.setBackground(slot, color)` |
| `img.dataset.scale` + `--user-scale` | `slot.dataset.ltScale` + `--lt-user-scale` |
| `--logo-inset-scale` | `--lt-inset-scale` |
| `.fit-by-height` / `.fit-by-width` | `.lt-fit-height` / `.lt-fit-width` |
| `.logo-context-menu` + `#replaceLogoInput` | `LogoTools.editor`（選單與檔案選擇器自動建立） |
| `.drag-hint` 側邊卡片 | `LogoTools.hint.attach(canvas)` |
| `normName()` | `LogoTools.matcher.normalize()` |
| `putLogoIntoPool()` / `pickLogoUrlByLogo圖檔路徑()` | `pool.add()` / `pool.find()` |
| `extractLogo圖檔路徑LogoPlan(ws)` | `LogoTools.ticket.rowsFromMatrix(matrix)` |

演算法、門檻值（容許差 48、主色 18%、透明 6%、縮放 0.4~2.2、拖曳 120px）與原專案一致；新增的是滾輪縮放、鍵盤操作、拖放換圖、復原欄位、批次進度回報與 Excel / CSV 通用解析。

---

## 瀏覽器支援與限制

- 已在 Chrome（Chromium）實測；Firefox、Safari 16+ 使用的都是標準 API，理論上可用但尚未實測。需要 Canvas、`createImageBitmap`（沒有會自動退回 `<img>`）、`ResizeObserver`、`color-mix()`（只影響提醒卡片的光暈，舊瀏覽器會略過）。
- **PSD**：只讀「合併影像」（有圖層的 PSD 若存檔時沒勾「最大相容性」，合併影像可能是空白）；支援 8-bit 的 RGB / 灰階 / CMYK / 索引色，Raw / RLE / ZIP 壓縮。16/32-bit、PSB、Lab、多色版模式請先另存 PNG。ZIP 壓縮需要 `DecompressionStream`（Chrome 80+ / Safari 16.4+）。
- **跨網域圖片**：用 URL 載入外站圖片時，對方伺服器必須允許 CORS，否則 canvas 會被汙染，無法分析也無法匯出。
- **file:// 開啟**：本身沒問題；但 `core.process('相對路徑.png')` 這種用 `fetch` 讀本機檔的寫法在 `file://` 會被擋，請改用 `<input type=file>` 拿到的 File。
- **Excel**：需要 SheetJS。沒預先載入時會從 `cdn.jsdelivr.net` 抓；內網環境可自行放一份並傳 `xlsxUrl`，或在頁面先 `<script src="xlsx.full.min.js">`。
- 處理在主執行緒進行（分析圖固定縮到最長邊 900px）；Demo 的 9 張圖（最大 2000×1000）全部處理約 1 秒。大量圖片請用 `processFiles`（每張之間會讓出主執行緒、不會因分頁切到背景而停住）。

---

## 常見問題

**Q：Logo 邊緣被裁掉一點？**
Logo 顏色太接近背景色，flood-fill 吃進去了。把 `tolerance` 調低（例如 30），或給一點 `paddingRatio`。

**Q：JPEG 白底沒有裁乾淨，四周還有一圈？**
JPEG 壓縮雜訊超過容許差，把 `tolerance` 調高（例如 64）。

**Q：漸層底 / 照片底的 Logo 沒有被裁切？**
這是刻意的：四邊顏色不一致時（`mode: 'uncertain'`）不猜，避免把 Logo 切壞。需要的話請先手動去背。

**Q：深色 Logo 在透明 PNG 裡，回填成白色不好看？**
傳 `fallbackBackground`：`core.process(file, { fallbackBackground: '#111' })`，或放圖時指定 `slot.setImage(slot, p, { backgroundColor: '#111' })`。

**Q：滾輪縮放會搶走頁面捲動？**
只有游標在「有圖片的 slot」上才會攔截。還是覺得干擾就設 `wheelModifier: 'alt'`，提醒文案用 `hint.set('wheelModifierLabel', 'Alt')` 同步。

**Q：工單對到錯的圖？**
通常是模糊比對（`how: 'fuzzy'`）造成。檢查 `pool.match(query).how`；要嚴格比對就傳 `pool.match(query, { fuzzy: false })`。

**Q：同一頁有多個畫布？**
每個畫布各自 `editor.attach({ root })`、`hint.attach(canvas)`；`slot` 是全域工具，不需要重複初始化。

---

## 版本紀錄

### v1.0.0（2026-12-01）

- 從商城活動日曆編輯器抽出為獨立模組：core / matcher / ticket / slot / editor / hint。
- 新增：滑鼠滾輪縮放、鍵盤操作、拖放換圖、復原欄位、畫布旁動態提醒（輪播、即時縮放 %、完成提示、自動收合）。
- 新增：通用 Excel / CSV 工單解析（欄位別名、自動找表頭、多頁簽、Big5 CSV）。
- 新增：Demo 頁（一鍵 Demo、處理流程明細、示範素材包下載）。
