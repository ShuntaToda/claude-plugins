# claude-plugins

Shunta Toda が使っている Claude Code のプラグイン集（マーケットプレイス）です。

## 使い方

```bash
claude plugin marketplace add ShuntaToda/claude-plugins
claude plugin install explainer-doc-making@shuntatoda-plugins
```

Claude Code のセッションの中からは `/plugin marketplace add ShuntaToda/claude-plugins` でも追加できます。

## プラグイン

| 名前 | 内容 |
| --- | --- |
| [explainer-doc-making](plugins/explainer-doc-making) | 説明資料（HTML・まとめページ・構成図）を作る・直すときの書き方と、文章とデザインの静的検査ツール doccheck（同梱） |

## 必要なもの

- Node.js 20 以上（doccheck を動かすため）
- HTML のデザイン検査には Playwright とブラウザ（詳しくは [doccheck の README](plugins/explainer-doc-making/skills/explainer-doc-making/doccheck/README.md)）

## ライセンス

MIT
