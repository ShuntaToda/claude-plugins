# doccheck

説明資料（HTML・md）の文章とデザインを、AI を使わずに検査する。違反は lint の形で出し、error があれば終了コード 1。

```bash
npm i            # 初回だけ。共有フォルダやネットワークのマウント上では遅いので、先に手元（/tmp など）へ写してからそこで実行する（cp -r <この場所> /tmp/doccheck && cd /tmp/doccheck）。Playwright は入っているものを使う（無ければ npm i playwright && npx playwright install chromium。Chrome を指定するなら CHROME_PATH）
node doccheck.mjs 資料.html [ほかの資料 ...] [--config 設定.json]
```

## 見ること

| 種類 | ルール | 内容 |
| --- | --- | --- |
| 文章 | ja/* | textlint の日本語ルール（文の長さ・助詞の重なり・冗長な言い方など） |
| 文章 | ng-word | 設定の NG 語（工数・確度・「要る」など） |
| 文章 | title-conclusion | タイトル・h1 が結論の言い方 |
| 文章 | yomiyasu/* | yomiyasu の lint の WARN（`YOMIYASU_DIR` か /tmp/yomiyasu にあるとき） |
| デザイン | font-size / line-height | 本文の文字の大きさ・行間 |
| デザイン | section-gap | 節（h2）の前の余白 |
| デザイン | cards-per-row | カードの横並びの数 |
| デザイン | density | 1 画面（1280×800）あたりの文字数 |
| デザイン | figure-first | 最初の節に図（svg・img・表）があるか |
| デザイン | content-width / mobile-overflow | 本文の幅、スマホ幅ではみ出さないか |

デザインは Playwright で実際に描画し、計算後の値で測る。

## ルールを足す

`doccheck.config.json` に書く。NG 語は `text.ng` に正規表現とメッセージ、デザインの数値は `design` に足す。
デザインの「やらないこと」は、数値か要素の条件で書けるものなら `designCheck` に 1 ブロック足す。

## 動作の確認

`node doccheck.mjs example-bad.html` で error 10・warn 1 が出れば正しく動いている。
