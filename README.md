# 日語練習室

N1～N5 詞彙、文法、收藏與 VOICEVOX 朗讀的靜態學習網站。現有 8,016 張分級單字卡與 4,320 個生活單字（5 大類、47 個主題，含市場料理、日本節慶、和裝穿搭及 [1,000 個高頻口語詞](docs/spoken/README.md)）、每級 500 題文法；分級是民間學習參考，並非官方完整考試清單。

```sh
npm start
```

開啟 http://127.0.0.1:8000/layout.html 。不需安裝前端套件；Node.js 20 以上即可啟動（沒有 npm 時，直接執行 `node scripts/serve.cjs`）。也可以使用 `python -m http.server 8000 --directory public`。

- [整體檔案結構與維護入口](docs/ARCHITECTURE.md)
- [Codex／AI 工作指引](AGENTS.md)
- [專案專用 AI skill](.agents/skills/japanword-maintenance/SKILL.md)
- [詞彙資料授權](data/vocabulary/sources/LICENSE-DATA.md)
- [例句出處](data/vocabulary/examples/ATTRIBUTION.md)
- [VOICEVOX 音檔說明](data/speech/EXAMPLE-AUDIO.md)

根目錄只保留啟動設定、說明與相容入口。網站發布檔在 `public/`，教材原稿在 `data/`，工具在 `scripts/`，測試在 `tests/`，文件在 `docs/`。正式部署可直接把 `public/` 設為網站根目錄；GitHub Pages 若發布 main 的根目錄，入口頁會轉到 `public/layout.html`。

```sh
npm run build
```

這會重建文法、動詞 CSV、例句與 HTML，不會下載整本字典或重新合成音訊。字典核對、音訊生成與測試命令見結構文件。

這次新增 N1 全部 2,671 詞的例句，402 個動詞各有原型、て形及常用用法，合計 3,475 組詞彙例句用法；另新增 50 個文法單元、500 題，並生成對應 VOICEVOX。已依後續要求完成翻譯、句型與語氣的編輯複查，修正誤配與誤譯，並執行資料、瀏覽器與全部 MP3 解碼檢查。驗證範圍與限制見 [N1 複查紀錄](docs/N1-VALIDATION.md)；未宣稱母語者逐句試聽認證。

相づち全部使用原生語調；へえ／ええ／ああ與延伸回應採 AivisSpeech まお模型，出處與署名見 [語音說明](data/speech/ATTRIBUTION.md)。生活單字舊頁及其專用詞表已移除。
