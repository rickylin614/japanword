# 日常口語詞彙交叉分析

本報告保存擴充前的 10,016 張卡片基準。現行生活單字已從 2,000 筆增加至 4,320 筆，總數為 12,336 張。分析工具會略過後續三個詞集，以便重現舊基準。

[實際新增的 1,000 詞](../../data/vocabulary/daily-spoken.tsv) 全部出自 chat.csv。篩選條件為雜談至少 3 次、日劇排名在前 20,000 名、至少兩個假名字元、排除感動詞及已標示疑義的項目。以（雜談候選序號 + 160）乘（日劇排名 + 2,400）由小到大初選，再依日常實用性替換部分候選，採用常用寫法並複查詞義。這項選詞權重是本專案的編輯決定。排序依雜談次數降序、同次數以日劇排名升序。ラーメン 依飲食語境選用 JMdict 1137720，避開同形的建築義。詞頻代表語料中的詞形，不保證每次都是本卡的義項。

頁面選「生活單字」→「切換主題」→「高頻口語」即可練習。新增例句為專案編寫，音檔由 VOICEVOX 四国めたん生成。更新此分類時可用 node scripts/audio/generate-daily.cjs --spoken 保留前 125 組舊音檔。此模式僅供前 2,000 筆原稿及讀音未變動時使用。

請先開啟 index.html。已按雜談次數由高到低排列，資料出處、匹配方法和限制在頁尾。請勿將未精確匹配或只在日劇中出現的項目直接視為需要新增的詞條。

## 同音異義增補

[320 詞清單](../../data/vocabulary/daily-homophones.tsv) 保留原始候選序號及詞頻。舊候選表的同音標記共 862 筆，另有 9 筆在初選時與先入選的讀音衝突。通過其他資格的 157 筆經義項複查後選入 134 筆。再從餘下候選中挑選 186 筆，包含 140 筆日劇排名在 20,000 以外的詞。依 CEJC 雜談次數降序、同次數依日劇排名升序排列。收錄依據包含日常情境、語義差異及常見搭配，詞頻不等於該義項的出現次數。新香的原表讀音為しんこう，例句使用お新香，卡片採 JMdict 1649780 同列的しんこ。來源與授權沿用下方版本。

## 本次輸入與重現方式
使用 japanword 4977e3e2 的詞庫。將以下資料放在 artifacts/gaps 下，解壓 CEJC、JMdict，再從專案根目錄執行 node scripts/review/spoken-coverage.cjs。原始資料依來源條款提供，不含於報告內。下列為下載時 SHA-256，Jiten 會更新排名。

* 國立國語研究所『日本語日常会話コーパス』短単位語彙表・語数表 ver.2022.09，語彙素のみ_語形別壓縮檔內 2_cejc_frequencylist_suw_token.tsv。小磯花絵ほか（2022）「『日本語日常会話コーパス』の設計と特徴」言語処理学会第28回年次大会発表論文集，2008–2012。https://www2.ninjal.ac.jp/conversation/cejc/cejc-wc.html
  ZIP 8B016BFAD7A4415BC8D9632F1BDB23E27C52B5F659166C70076B51518FD59BAA
* Jiten Drama，https://jiten.moe/frequency-dictionaries 。https://api.jiten.moe/api/frequency-list/download?mediaType=2&downloadType=csv 存為 drama.csv
  CSV 67DFEC5764F7B8C97A9CD0AEDE8CCA4FB173ACAAB223E17D10C8A5187E0CD031
* JMdict © EDRDG，https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project 。使用 data/vocabulary/sources/download.json 指定的 https://github.com/scriptin/jmdict-simplified/releases/download/3.6.2%2B20260928191014/jmdict-eng-3.6.2%2B20260928191014.json.zip
  ZIP 39D57329E4E17CBA037072F3189CCD23B2A6BD5D98B563FBE3FEEF040F1DCDB3

Jiten 以及 JMdict 衍生結果依 CC BY-SA 4.0，https://creativecommons.org/licenses/by-sa/4.0/ 。變動包含正規化、分組、篩選、排序及加入本專案的複查提示。

## 分析檔案

- [互動報告](index.html) 下載至本機後可直接開啟，支援排序、搜尋、詞性篩選與輸入頁碼。點總頁數可直接前往末頁。
- [雜談候選](chat.csv) 有 9,808 筆，[優先複查](priority.csv) 有 330 筆，[前次選詞](previous36.csv) 記錄 36 個詞的比對結果。統計見 [counts.json](counts.json)。
- [其餘交叉比對資料](cross-checks.zip) 收錄 both、cejc、drama、review、covered 五張表。各表涵蓋範圍見互動報告底部。未驗證的候選並未直接加入正式教材。

重新產生時，將 artifacts/gaps/report 中的 index.html、chat.csv、priority.csv、previous36.csv、counts.json 複製至 docs/spoken，並將同一目錄中上述五張 CSV 壓縮為 cross-checks.zip。
