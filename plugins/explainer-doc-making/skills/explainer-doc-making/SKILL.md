---
name: "explainer-doc-making"
description: "説明資料（アーティファクト・HTML・まとめページ・構成図）を作る・直すときに使う。書いたら doccheck で文章とデザインを静的に検査し、エラーが 0 になるまで直す。"
---

# 説明資料の作り方

機械で見られる決まりは doccheck が持つ。ここには機械で見られないことだけを書く。

## 書く

- 読み手（社内・顧客・引き継ぐ AI）を決め、材料（課題・PR・チャット・決定の記録）を読んでから書く。
- 順番: 全体像の図と短い解説 → 問題（図に印）→ 対応の方針 → やること。前の会話を知らない人が 1 枚で分かるようにする。
- 顧客向けは要点だけ。社内だけの番号・ファイル名・攻撃の手順・作業の段取りは出さない。AI 向けの md は頭に 3 行の要約。
- 描いた画面の絵には「模式図」と書く。実物の画面には説明の文を重ねない。
- 同じ読み手・同じ目的の資料があれば、新しく作らずそれを直す。

## 検査する

doccheck はこのスキルの `${CLAUDE_SKILL_DIR}/doccheck` にある。初回は手元に写してから `npm i` する（プラグインの置き場所や共有フォルダの上で `npm i` しない）。

```bash
[ -d /tmp/doccheck/node_modules ] || { cp -r "${CLAUDE_SKILL_DIR}/doccheck" /tmp/doccheck && (cd /tmp/doccheck && npm i); }
node /tmp/doccheck/doccheck.mjs 資料.html
```

- HTML のデザイン検査には Playwright とブラウザが必要。無ければ `/tmp/doccheck` で `npm i playwright && npx playwright install chromium` する。Chrome を使うなら `CHROME_PATH` で指定する。
- 詳しい使い方とルールの足し方は `${CLAUDE_SKILL_DIR}/doccheck/README.md` を読む。
- error が 0 になるまで直す。warn は読んで、直すかどうかを決める。
- 指摘を消すために文字を小さくしたり、設定を緩めたりしない。

## 出す前に

- 事実（数字・日付・設定・決定）を元の情報で確かめる。
- 多視点レビューはかけない（doccheck で代える）。