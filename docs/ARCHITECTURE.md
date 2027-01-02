# 整體結構與維護地圖

本專案使用原生 HTML／CSS／JavaScript，沒有打包器、伺服器端資料庫或前端框架。Node 工具負責把固定來源與教材原稿轉成瀏覽器可載入的資料；訪客只需靜態網站。

## 目錄

```text
japanword/
├─ README.md                    啟動方式與閱讀入口
├─ AGENTS.md                    Codex 與 AI 接手入口
├─ package.json                 啟動、建置、音訊與測試命令
├─ index.html / 404.html         GitHub Pages 根目錄相容入口
├─ .agents/skills/               隨專案版本管理的 AI skill
├─ public/                      網站發布根目錄
│  ├─ *.html                    入口、詞性頁、文法、收藏與會話頁
│  ├─ assets/js/                互動行為：learning、shared-shell、quiz、legacy-navigation
│  ├─ assets/css/               共用樣式、卡片、固定分頁與手機排版
│  ├─ assets/data/              生成的詞彙、例句、文法及音檔映射 JS
│  │  └─ legacy/                N3／N4／N5 動詞測驗 CSV
│  ├─ assets/icons/             favicon.ico、favicon.png
│  └─ audio/                   可發布音檔：words、examples、aizuchi
├─ data/
│  ├─ vocabulary/sources/      固定 CSV、JMdict 證據、中文釋義、修正及核對紀錄
│  ├─ vocabulary/guides/       N5～N1 名詞解釋、其他詞性的用法解說與追加案例
│  ├─ vocabulary/examples/     原創日中例句、Tatoeba 選集、動詞情境及例句清單
│  ├─ listening/               聽力選句、詞彙分級證據與 5,000 題建置紀錄
│  ├─ grammar/                 各級文法原稿與保留的舊題庫
│  └─ speech/                  發音計畫、生成紀錄、署名、音訊與聲調說明
├─ scripts/
│  ├─ serve.cjs                僅發布 public/ 的本機伺服器
│  ├─ run-tests.cjs            明確執行資料或瀏覽器測試
│  ├─ lib/paths.cjs            目錄常數、資料邏輯名稱解析
│  ├─ build/                   詞表、例句、文法、CSV、HTML、來源頁建置
│  ├─ audio/                   VOICEVOX 計畫、合成、編碼、相づち音調工具
│  ├─ data/                    來源下載及離線語料候選整理
│  ├─ review/                  N1 獨立詞形分析工具；報告寫入 artifacts/
│  └─ legacy/                  歷史整理工具；不是日常建置入口
├─ tests/                      資料與 Playwright 回歸測試
├─ docs/                       結構、路徑搬移對照與歷史紀錄
└─ artifacts/                  本機測試截圖；Git 忽略
```

`docs/file-migration.json` 記錄這次根目錄檔案及資料夾的搬移對照。`docs/HISTORY.md` 保留整理前的開發紀錄，裡面的命令與路徑不代表目前配置。

## 一次請求如何變成畫面

HTML 先載入 `public/assets/data/`，再載入 `public/assets/js/learning.js`。它依 `body[data-page]` 渲染首頁、詞彙、收藏、會話與文法；`data-level`、`data-category` 指定級別與詞性。最後由 `shared-shell.js` 加上學習選單與捲動控制。

詞彙由 `window.JP_VOCABULARY` 保存；例句是 `JP_VOCABULARY_EXAMPLES`；文法與用法單元分別是 `JP_GRAMMAR`、`JP_GRAMMAR_GUIDE`。音檔 URL 由 `JP_WORD_AUDIO`、`JP_EXAMPLE_AUDIO`、`JP_GRAMMAR_AUDIO`、`JP_GRAMMAR_ANSWER_AUDIO` 指向 `public/audio/` 中的檔案。URL 仍寫成 `audio/...`，因為瀏覽器的根目錄是 `public/`。

瀏覽器收藏、答案及未完成練習保存在 localStorage `jp-learning-v1`。N3／N4／N5 舊動詞測驗由 `quiz.js` 讀取 `assets/data/legacy/`；不要把它與新版詞彙測驗的資料格式混用。

收藏頁提供離線 MessagePack 備份；`public/assets/js/favorites-transfer.js` 定義 v1 格式 `{format:"japanword-favorites",version:1,exportedAt:ISO_UTC,favorites:[穩定詞條ID]}`。匯出所有等級、檔名含 UTC 時間，匯入以集合聯集（OR）合併，保留現有收藏、答案與回合；相容舊 ID，忽略未知 ID 並回報數量。只接受至多 2 MiB／50,000 筆的有效備份，儲存成功後才更新畫面。MessagePack 使用本機固定版本 `assets/js/vendor/`（含授權），只在收藏頁載入；不需要帳號或雲端服務。備份不包含音檔、教材或練習紀錄。

## 從哪裡修改

生活單字頁 `daily.html` 與分級詞表分開維護。原稿 `data/vocabulary/daily.txt` 以 # 開頭標註主題，每行一詞，格式為「詞形/讀音=繁中釋義」，純假名詞可省略讀音，假名別稱用 `|` 接在等號之前。執行 `npm run build:pages` 時，`build-daily.cjs` 先從五級詞庫讀取詞形、讀音和異寫，統一寬度、大小寫及假名，檢查重複與總數，僅放行清單中確認過的同音異義詞，產生 `daily-data.js`。收藏 ID 由日文詞形編碼，不依排列順序。前 2,000 筆依情境選詞，第 2,001 到 3,000 筆屬「高頻口語」，按 CEJC 雜談次數排序，日劇排名用於同次數排序。頻率與各詞主題見 data/vocabulary/daily-spoken.tsv。第 3,001 到 4,000 筆為「主題增補」，依生活情境選詞。第 4,001 到 4,320 筆為「同音異義」，依 data/vocabulary/daily-homophones.tsv 的詞形、讀音、JMdict ID 與主題建置。三個詞集用 collection 保留批次，topic 用於 47 個主題的篩選與搜尋。更新這三批語音可用 node scripts/audio/generate-daily.cjs --spoken，保留前 2,000 筆的封裝。雙語例句原稿在 `data/vocabulary/examples/daily.tsv`，建置時同步核對詞形並產生 `daily-examples.js`。

生活單字及例句由 VOICEVOX 四国めたん朗讀。更新原稿後先執行 `npm run build:pages`，再設定下方的 VOICEVOX 環境並執行 `node scripts/audio/generate-daily.cjs`。生成器核對讀音後，將每 16 詞及例句的 MP3 封裝為一組，存入 `public/audio/daily/`，由 `daily-audio.js` 記錄組別、位置和版本。網頁在播放時才載入該組，直接開啟本機 HTML 也可播放。

`search.html` 為全詞彙搜尋入口，由 `build-pages.cjs` 產生並載入五級詞彙、例句與錄音映射；`shared-shell.js` 在全站頂部加入「搜尋」連結。`learning.js` 的 `vocabularySearch()` 搜尋生活單字與 N5～N1 現行全部詞性，支援日文、讀音、繁中釋義及異寫，正規化全半形與平片假名，多關鍵字採 AND；完整符合、前綴符合優先，每頁 50 筆，沿用共用卡片及凍結分頁。URL `?q=` 保留搜尋文字；卡片顯示等級、詞性，收藏與既有頁面、備份共用 `jp-learning-v1`。停用詞條只保留於舊收藏，不混入現行搜尋。

### 舊字搜尋與同音異字卡

- 保留 7,904 筆原始分級詞條。data/vocabulary/spelling-cards.txt 逐組列出 100 組、212 張辨析卡，淨增 112 張。N5～N1 共 8,016 張，加上生活單字共 12,336 張。拆卡沿用原詞的參考等級，原卡保留收藏 ID。純字體差異、同義異寫及讀音變體可共用一張卡。
- 每行以 | 分隔等級加原詞（可加 @讀音）、卡面、釋義、用法與日中例句。★ 代入目標詞，動詞按原形、て形、ない形、常用過去式排列。每組首列沿用原 ID，請勿任意調換。
- node scripts/audio/generate-spelling.cjs 使用既有 VOICEVOX 環境產生 audio/spelling 與 data/speech/spelling-audio.json。node scripts/build/build-spelling.cjs 輸出 spelling-review.json 和 spelling-data.js。spelling.js 在詞庫和音檔索引載入後、learning.js 前套用。獨立動詞變化 CSV 和聽力題庫另行維護。
- 搜尋雙向正規化使用 data/vocabulary/kyujitai.json（kyujitai.js 1.3.0，MIT，授權見 public/assets/js/vendor/kyujitai.LICENSE，另補辨、辯、瓣、髙、﨑），並納入 JMdict 同讀音舊寫。node tests/test-spelling.cjs 核對字典、原 ID、例句和錄音。設定 PLAYWRIGHT_PATH 後執行 node tests/test-search.cjs 可測試 Chrome 搜尋、分別收藏和解碼。

| 任務 | 優先修改 | 建置入口／結果 |
|---|---|---|
| 卡片、收藏、測驗行為 | `public/assets/js/learning.js` | 直接作為網站 JS |
| 頂部選單與共用捲動 | `public/assets/js/shared-shell.js` | 直接作為網站 JS |
| 樣式與排版 | `public/assets/css/interface.css` 等 | 直接作為網站 CSS |
| HTML 載入與新增頁面 | `scripts/build/build-pages.cjs`、`build-shell.cjs` | `npm run build:pages` |
| 詞形、中文釋義、義項 | `data/vocabulary/sources/nX-overrides.json`、`nX-zh.json` | `build-verified.cjs nX --publish` |
| 基本例句 | `data/vocabulary/examples/nX.txt` 或 `nX-corpus.json` | `build-vocabulary-examples.cjs nX` |
| 名詞解釋／非動詞用法案例 | `data/vocabulary/guides/nX.json` | `build-vocabulary-examples.cjs nX` 合併 `build-word-guides.cjs` |
| 動詞原型／て形／否定形 | `data/vocabulary/examples/verbs-nX.json` | 上述例句建置會呼叫 `build-verb-examples.cjs` |
| 聽力測驗與分級 | `data/listening/`、`scripts/review/grade-listening.py` | `build-listening.cjs`；見 `docs/LISTENING.md` |
| 文法與解說 | `data/grammar/nX.txt` | `npm run build:grammar` |
| 聲線、語速、發音輸入 | `scripts/audio/vocabulary-speech-plan.cjs` 等 | 重建計畫、合成、映射與紀錄 |
| 開發與接手指引 | 本文件、`AGENTS.md`、專案 skill | 不需要重建網站 |

根目錄執行：

```sh
npm start
npm run build
node scripts/build/build-vocabulary-examples.cjs n1
```

`npm run build` 不會重新下載字典或合成音檔。更新詞表時，需要完整 JMdict：可用 `scripts/data/fetch-n2-sources.ps1` 下載固定版本，或用 `JMDICT_DIR` 指向專案外的字典目錄，再執行：

```sh
node scripts/build/build-verified.cjs n1 --publish
```

## 教材格式

原創例句每行：`詞條@讀音=句中詞形|日文|繁中`。多個詞條可以逗號共用一句；`=句中詞形` 僅在使用變形、異寫或複合詞時需要；可寫 `=句中詞形~句中讀音` 明列補送假名等特殊讀音。第四欄可填語氣／場合提醒。相同漢字有不同讀音時，務必提供讀音。原稿以穩定詞條 ID 對應到生成檔。

動詞情境以 `verbs-nX.json` 保存，穩定詞條 ID 下的 `dictionary`、`te`、`negative` 各自包含完整 `sentence`、`translation`、`surface`、`reading`；可加 `note`。可選 `common` 以原創句覆寫常用用法；未覆寫時保留原有 `nX.txt`／Tatoeba 選集及署名。四句須分別設計主語、受詞、情境與句型，不能共用前文只改活用。`build-verb-examples.cjs` 檢查覆蓋率、活用與讀音；`scripts/review/verb-contexts.py` 用 Fugashi 輔助列出詞形與情境相似候選，不代表語意或翻譯自動認證。`来たる`、`給う` 等詞保留用法提示。`negative` 必須有ない形的 `surface`、假名 `reading`、完整日中例句與 `note`（活用及接續說明）。顯示及播放次序固定為原型、て形、否定形（ない）、常用用法；共四種，收藏頁使用相同模板。詳細新增紀錄見 [否定形例句](VERB-NEGATIVE-REVIEW.md)。

文法每個區塊：第一行是 `標題::答案::錯項1/錯項2/錯項3::接續::中文說明`，下一行以 `|` 分隔十個含 `【　】` 的題幹。可加第六個欄位作為完整的顯示句型；用在答案只是句型的一部分時。每級 500 題；N1 有 50 單元，N2 有 50 單元，N3～N5 保留舊題及其 ID。

N1～N5 的詞彙分級出自固定版本 Open Anki JLPT Decks／Tanos；JMdict 不提供分級。字典 ID、讀音、適用義項與原始列號不可任意覆寫。Tatoeba 日中例句必須保留來源句 ID、作者、直接或共同譯文關係與 CC BY 2.0 FR 署名。原創例句、候選選集與已執行人工校訂的紀錄要分清楚；N1 選集經本次日中句意與用法複查，保留編輯校訂紀錄；沒有宣稱逐句外部審定。

N5～N1 動詞目前以完整獨立情境取代共用前文模板；改寫數量、特殊活用與驗證結果見 [動詞例句複查紀錄](VERB-CONTEXT-REVIEW.md)。

名詞解釋與非動詞追加案例見 [非動詞解說複查紀錄](WORD-GUIDES-REVIEW.md)。`data/vocabulary/guides/nX.json` 以穩定詞條 ID 為鍵，每筆有 `explanation`；名詞保留原例句，其餘詞性另有一筆 `usageExamples`，包含完整日文、繁中、句中詞形 `surface` 與讀音 `reading`。建置要求全部非動詞覆蓋。卡片與收藏頁共用預設收合、展開後縮排的模板；播放索引 0 是原例句，索引 1 是追加案例。修改案例後須重新生成例句音檔並更新 review 來源雜湊。

聽力頁 `listening.html?level=n5` 至 `n1` 每級 1,000 題，全部為整句錄音、中文句意挖空與近音關鍵詞四選一，使用獨立 `jp-listening-v1`。分級採累積詞表，整句檢查未知與較高級內容詞；既有詞彙／例句變更後需要重跑分級複查，不能只改快照雜湊。題庫、解析、錄音重用與驗證詳見 [聽力測驗維護說明](LISTENING.md)。

## 音訊

引擎在專案外，網站使用預先生成音檔。四国めたん（ノーマル，speaker 2）、話速 1.05、停頓比例 0.85 是現有單字／例句設定。相づち另有 A／B 聲線及替代模型路由，請讀 `data/speech/AIZUCHI-REVIEW.md`，不要套用一般例句設定覆寫它。

相づち全部使用原生語調，已移除所有手動升降與母音加工；へえ／ええ／ああ及延伸回應使用 AivisSpeech まお，其餘使用 VOICEVOX。模型路由及局部重建方式見 `data/speech/AIZUCHI-NATURAL-REVIEW.md`。修改相づち音檔後，執行 `verify-aizuchi-prosody.py` 與 `verify-aizuchi-vowels.py` 更新對應紀錄，再執行會話測試。

設定本機 `VOICEVOX_URL`、`VOICEVOX_PYTHON` 後：

```sh
npm run audio:examples
npm run audio:words
npm run build:pages
```

生成器會重用已完成的快取，新增檔案與映射存入 `public/`，計畫與生成紀錄存入 `data/speech/`。修改詞彙或例句後，要同步音檔來源雜湊與映射，避免資料和錄音不一致。

## 測試與目前狀態

使用者要求驗證時，可以執行 `npm run test:data`；瀏覽器測試另設定 `PLAYWRIGHT_PATH` 為已安裝的 Playwright 模組後執行 `npm run test:browser`。截圖集中在 `artifacts/screenshots/`。必要建置所做的完整性條件檢查，不等同資料語意驗證、瀏覽器測試或逐句試聽。

第一階段 `098d338f` 依指示先發布，未執行驗證。第二階段已複查 N1 翻譯、句型與語氣，修正教材及朗讀活用讀音，並執行全部資料、卡片互動與 MP3 解碼檢查；詳見 [N1 複查紀錄](N1-VALIDATION.md)。這不等同母語者逐句審定或逐句人工試聽。

生活單字舊頁及內嵌 478 列專用詞表已移除，選單、專用樣式與相容入口清單同步清理。保留五十音及 N1～N5 教材；不要從歷史備份復原已下架的舊頁。

## 聊天選詞與閱讀外觀

- [聊天詞彙缺口](CHAT-GAPS.md) 是選詞提案。執行 `node scripts/review/chat-gaps.cjs` 可重現擴充前的 10,016 張基準。帶參數時比對目前完整詞庫。另可帶參數，例如 `node scripts/review/chat-gaps.cjs 手土産/てみやげ 初詣/はつもうで`。
- `scripts/build/build-shell.cjs` 讓每頁在樣式表之前載入 `public/assets/js/themes.js`。它只接受清單內的十個主題，未選擇時維持原版淺色。舊有 `theme` 的 light、dark 仍有效。教材放大另存為 `jp-large-reading`，均使用 localStorage，與收藏、測驗及匯出檔分開。
- `shared-shell.js` 掛載原生 dialog、單選預覽與快速深淺開關。勾選即保存，Esc 關閉。主題樣式在 `public/assets/css/themes.css`，新主題共用首頁插圖、窄螢幕等級捷徑與單字卡樣式。原版顏色仍由 interface.css 提供。設定 PLAYWRIGHT_PATH 後可跑 `node tests/test-themes.cjs` 或 `npm run test:browser`。
- 設計參考 GitHub 查閱時的 [daisyUI](https://github.com/saadeghi/daisyui)（約 4.33 萬星）的 [data-theme 切換方式](https://daisyui.com/docs/themes/)、[next-themes](https://github.com/pacocoursey/next-themes)（約 6,400 星）的首屏主題還原，以及 [shadcn/ui](https://github.com/shadcn-ui/ui)（約 13.2 萬星）的無障礙元件設計。用原生 HTML、CSS、JS 實作，沒有增加框架或外部資源請求。

## 睡眠聽力

- 首頁及學習選單連到 `public/sleep.html`，由 `scripts/build/build-pages.cjs` 生成。頁面載入與搜尋相同的拆卡、例句、日語音檔，再由 `learning.js` 把共用卡片與收藏交給 `assets/js/sleep.js`。配色與版面在 `assets/css/sleep.css`。
- 生活主題可多選，選取任一主題的卡片都會納入，再套用收藏篩選。點「全部」或取消最後一項可清除主題限制。題目預設依序播放，隨機模式在開始時洗牌一次，暫停後繼續沿用原順序。一次播放使用按下開始時的篩選結果，收藏變更會反映在下一輪。保留目前卡與前 20 張。預設中文一次、日文兩次，中文 1 倍、日文 0.9 倍，各語言播放後停 1 和 1.5 秒，題與題之間改用 3 秒。預設不播例句，可以加第一句或全部。播放偏好保存在 `jp-sleep-settings-v1`，不改收藏匯出格式。定時器按經過時間計算，包含暫停時間。
- 中文由 [sherpa-onnx Matcha](https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/matcha.html) 與 Vocos 離線製作。模型內 README 標註 [DataBaker 訓練資料](https://en.data-baker.com/datasets/freeDatasets/) 僅供非商業用途。商用前請確認授權或更換模型。原有 Tatoeba 例句署名可在卡片展開。文字維持原繁體，合成前使用 OpenCC、讀音替換及外文近似音，含假名的詞義及例句按下方混合語音規則處理。普通話模型與台灣國語讀音可能不同。
- 在專案外建一個資料夾設定為環境變數 `ZH`。從 [模型壓縮檔](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/matcha-icefall-zh-baker.tar.bz2) 解出 `matcha-icefall-zh-baker/`，同一層放 [vocos.onnx](https://github.com/k2-fsa/sherpa-onnx/releases/download/vocoder-models/vocos-22khz-univ.onnx)。Python 3.12 環境安裝 `sherpa-onnx==2.0.4 numpy opencc-python-reimplemented lameenc soundfile`。合成預設使用 CPU，環境變數 `ZH_WORKERS` 控制工作程序數。變更模型或編碼設定時請指定新的快取目錄。
- 修改詞義或翻譯後，先重建日文教材，再從專案根目錄依序執行下列命令。第一步套用 spelling.js 的拆卡規則，第二步依朗讀文字去重，第三步打包每組最多 32 段 MP3，最後驗證音檔內容、位置與解碼。頁面依索引切出單段播放，最多保留四包中文語音。原始模型與快取不用提交。

```sh
node scripts/audio/mandarin.cjs
python scripts/audio/mandarin.py
node scripts/audio/mandarin.cjs --pack
python scripts/audio/check-mandarin.py
node tests/test-sleep.cjs
```

混合語音由 data/speech/mandarin-mixed.tsv 指定原文與朗讀稿，以 Tab 分欄、直線分段。純片假名段使用 VOICEVOX 四国めたん（speaker 2），其他段使用中文 Matcha。日文請填實際讀音，例如助詞「は」填「ワ」。新增含假名的中文文字而未提供朗讀稿時，合成會停止並指出缺漏。合成前啟動 VOICEVOX，預設 http://127.0.0.1:50022，可用 VOICEVOX_URL 指定。合成器在片段之間停頓 0.1 秒，合併成一段 MP3，沿用中文語速與重複設定。

設定 PLAYWRIGHT_PATH 後最後一項另測瀏覽器。手機鎖屏與背景播放受瀏覽器省電政策影響。
