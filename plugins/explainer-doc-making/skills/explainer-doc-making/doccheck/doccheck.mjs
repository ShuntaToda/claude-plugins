#!/usr/bin/env node
// 説明資料（HTML / md）を文章とデザインの両方で静的に検査する。違反は lint の形で出し、error があれば終了コード 1。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const cfgIdx = args.indexOf("--config");
const cfgPath = cfgIdx >= 0 ? args.splice(cfgIdx, 2)[1] : path.join(here, "doccheck.config.json");
const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
const files = args;
if (!files.length) { console.error("使い方: doccheck <資料.html|資料.md> [...] [--config 設定.json]"); process.exit(2); }

const out = [];
const add = (file, loc, level, rule, msg) => out.push({ file, loc, level, rule, msg });

// ---- 文章: textlint（日本語ルール）
async function textCheck(file) {
  const { createLinter } = require("textlint");
  const { TextlintKernelDescriptor } = require("@textlint/kernel");
  const { moduleInterop } = require("@textlint/module-interop");
  const preset = moduleInterop(require("textlint-rule-preset-ja-technical-writing"));
  const html = moduleInterop(require("textlint-plugin-html"));
  const md = moduleInterop(require("@textlint/textlint-plugin-markdown"));
  const txt = moduleInterop(require("@textlint/textlint-plugin-text"));
  const opts = cfg.text.textlint["preset-ja-technical-writing"] || {};
  const rules = Object.entries(preset.rules).map(([id, rule]) => ({
    ruleId: `ja/${id}`, rule, options: opts[id] === undefined ? (preset.rulesConfig?.[id] ?? true) : opts[id],
  })).filter((r) => r.options !== false);
  const descriptor = new TextlintKernelDescriptor({
    rules,
    plugins: [{ pluginId: "html", plugin: html }, { pluginId: "markdown", plugin: md }, { pluginId: "text", plugin: txt }],
    filterRules: [],
  });
  const linter = createLinter({ descriptor });
  const [res] = await linter.lintFiles([file]);
  for (const m of res?.messages ?? []) add(file, `${m.line}:${m.column}`, "error", m.ruleId, m.message.split("\n")[0]);
}

// ---- 文章: NG 語（設定ファイルの正規表現）と、タイトルの結論の言い方
function ngCheck(file, raw) {
  const lines = raw.split("\n");
  lines.forEach((line, i) => {
    const plain = line.replace(/<[^>]+>/g, "");
    for (const ng of cfg.text.ng) {
      const m = plain.match(new RegExp(ng.pattern));
      if (m) add(file, `${i + 1}`, "error", "ng-word", `${ng.message}（「${m[0]}」）`);
    }
  });
}
function titleCheck(file, titles) {
  for (const t of titles) {
    for (const p of cfg.text.titleConclusion) {
      if (new RegExp(p).test(t.text)) { add(file, t.where, "error", "title-conclusion", `タイトルが結論の言い方です（「${t.text}」）。何の課題の何の資料かが分かる名前にする`); break; }
    }
  }
}

// ---- デザイン: ブラウザで描画して測る
async function designCheck(file, browser) {
  const d = cfg.design;
  const page = await browser.newPage({ viewport: d.viewport });
  await page.goto("file://" + path.resolve(file));
  await page.waitForTimeout(300);
  const r = await page.evaluate((d) => {
    const res = [];
    const label = (el) => el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}「${(el.textContent || "").trim().slice(0, 16)}」`;
    const vis = (el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && b.width > 0 && b.height > 0; };
    const titles = [];
    if (document.title) titles.push({ where: "<title>", text: document.title.trim() });
    const h1 = document.querySelector("h1"); if (h1) titles.push({ where: "<h1>", text: h1.textContent.trim() });
    // 文字の大きさ・行間（本文の要素だけ）
    const seenFont = new Set(), seenLh = new Set();
    for (const el of document.querySelectorAll("p, li, td, dd")) {
      if (!vis(el) || !el.textContent.trim()) continue;
      const s = getComputedStyle(el); const fs = parseFloat(s.fontSize);
      if (fs < d.minFontPx && el.textContent.trim().length > (d.smallTextMaxChars ?? 30) && !seenFont.has(fs)) { seenFont.add(fs); res.push(["error", "font-size", label(el), `本文の文字が ${fs}px です（${d.minFontPx}px 以上）`]); }
      const lh = s.lineHeight === "normal" ? 1.2 : parseFloat(s.lineHeight) / fs;
      if (lh < d.minLineHeight - 0.01 && !seenLh.has(lh.toFixed(2))) { seenLh.add(lh.toFixed(2)); res.push(["error", "line-height", label(el), `行間が ${lh.toFixed(2)} です（${d.minLineHeight} 以上）`]); }
    }
    // 本文の幅
    let maxW = 0, wEl = null;
    for (const el of document.querySelectorAll("p, li, h2, h3, table")) { if (!vis(el)) continue; const w = el.getBoundingClientRect().width; if (w > maxW) { maxW = w; wEl = el; } }
    if (maxW > d.maxContentWidthPx) res.push(["warn", "content-width", label(wEl), `本文の幅が ${Math.round(maxW)}px です（${d.maxContentWidthPx}px まで）`]);
    // 節の間の余白（h2 の上の空き）
    const h2s = [...document.querySelectorAll("h2")].filter(vis);
    for (const h of h2s.slice(1)) {
      let block = h; while (block.parentElement && block.parentElement !== document.body && block.parentElement.firstElementChild === block && block.parentElement.tagName !== "MAIN") block = block.parentElement;
      let prev = block.previousElementSibling; while (prev && !vis(prev)) prev = prev.previousElementSibling;
      if (!prev) continue;
      const gap = h.getBoundingClientRect().top - prev.getBoundingClientRect().bottom;
      if (gap < d.minSectionGapPx) res.push(["error", "section-gap", label(h), `節の前の余白が ${Math.round(gap)}px です（${d.minSectionGapPx}px 以上）`]);
    }
    // カードの横並び
    for (const el of document.querySelectorAll("body *")) {
      const s = getComputedStyle(el);
      if (!/(grid|flex)/.test(s.display) || (s.display.includes("flex") && s.flexDirection.startsWith("column"))) continue;
      const kids = [...el.children].filter((c) => vis(c) && c.getBoundingClientRect().width > 120 && c.textContent.trim().length > 20);
      if (kids.length < 2) continue;
      const top = kids[0].getBoundingClientRect().top;
      const row = kids.filter((c) => Math.abs(c.getBoundingClientRect().top - top) < 4).length;
      if (row > d.maxCardsPerRow) res.push(["error", "cards-per-row", label(el), `カードが横に ${row} 枚並んでいます（${d.maxCardsPerRow} 枚まで）`]);
    }
    // 1 画面の文字数
    const H = window.innerHeight, total = document.documentElement.scrollHeight, counts = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode());) {
      const t = n.textContent.replace(/\s/g, ""); if (!t || !n.parentElement || !vis(n.parentElement)) continue;
      const tag = n.parentElement.closest("script,style,svg"); if (tag && tag.tagName !== "svg") continue;
      const range = document.createRange(); range.selectNodeContents(n); const b = range.getBoundingClientRect();
      const i = Math.floor((b.top + window.scrollY) / H); counts[i] = (counts[i] || 0) + t.length;
    }
    counts.forEach((c, i) => { if (c > d.maxCharsPerScreen) res.push(["warn", "density", `画面 ${i + 1}（${i * H}〜${(i + 1) * H}px）`, `1 画面の文字が ${c} 字です（${d.maxCharsPerScreen} 字まで）`]); });
    // 冒頭に図があるか（2 つ目の h2 より前に svg/img/canvas/table）
    if (d.requireFigureFirst) {
      const stop = h2s[1] || null; let found = false;
      for (const f of document.querySelectorAll("svg, img, canvas, figure, table")) {
        if (!vis(f)) continue;
        if (!stop || (stop.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_PRECEDING)) { found = true; break; }
      }
      if (!found) res.push(["error", "figure-first", "冒頭", "最初の節に全体像の図がありません（svg・img・表など）"]);
    }
    return { res, titles };
  }, d);
  for (const [lv, rule, loc, msg] of r.res) add(file, loc, lv, rule, msg);
  titleCheck(file, r.titles);
  // スマホの幅で横にはみ出さないか
  await page.setViewportSize({ width: d.mobileWidth, height: 800 });
  await page.waitForTimeout(100);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 2) add(file, "スマホ幅", "error", "mobile-overflow", `スマホの幅（${d.mobileWidth}px）で横に ${over}px はみ出しています`);
  await page.close();
}

// ---- 文章: yomiyasu の lint（YOMIYASU_DIR か /tmp/yomiyasu にあるときだけ。WARN だけを warn として出す）
import { execFileSync } from "node:child_process";
import os from "node:os";
function yomiyasuCheck(file, raw) {
  const dir = process.env.YOMIYASU_DIR || "/tmp/yomiyasu";
  const lint = path.join(dir, "scripts", "yomiyasu_lint.py");
  if (!fs.existsSync(lint)) return;
  let text = raw;
  if (isHtml(file)) {
    text = raw.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
      .replace(/<\/(p|li|h[1-6]|div|td|th|tr|text|caption|figcaption|title|section|br)\s*>|<br\s*\/?>/gi, "\n\n")
      .replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .split("\n").map((l) => l.trim()).filter((l, i, a) => l || (a[i - 1] ?? "")).join("\n");
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "doccheck-"));
  fs.writeFileSync(path.join(work, "body.txt"), text);
  let outp = "";
  try { outp = execFileSync("python3", ["-I", lint, "body.txt", "--doc-type", cfg.text.yomiyasuDocType || "slides"], { cwd: work, encoding: "utf8" }); }
  catch (e) { outp = e.stdout || ""; }
  const lines = text.split("\n");
  for (const m of outp.matchAll(/^L(\d+) \[WARN\] (\w+): ([^\n]*)/gm)) {
    const src = (lines[+m[1] - 1] || "").slice(0, 20);
    add(file, `本文「${src}」`, "warn", `yomiyasu/${m[2]}`, m[3].split("。")[0] + "。");
  }
}

const isHtml = (f) => /\.html?$/i.test(f);
let browser = null;
for (const f of files) {
  const raw = fs.readFileSync(f, "utf8");
  await textCheck(f).catch((e) => add(f, "-", "warn", "textlint", `textlint を実行できませんでした: ${e.message}`));
  ngCheck(f, raw);
  yomiyasuCheck(f, raw);
  if (isHtml(f)) {
    if (!browser) { const { chromium } = require("playwright"); browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); }
    await designCheck(f, browser);
  } else {
    const h = raw.match(/^#\s+(.+)$/m); if (h) titleCheck(f, [{ where: "見出し1", text: h[1].trim() }]);
  }
}
if (browser) await browser.close();

// 同じファイル・同じルール・同じ内容の指摘はまとめて 1 行にする（×件数）
const grouped = new Map();
for (const o of out) { const k = `${o.file}|${o.level}|${o.rule}|${o.msg}`; const g = grouped.get(k); g ? g.n++ : grouped.set(k, { ...o, n: 1 }); }
for (const o of grouped.values()) console.log(`${o.file}:${o.loc}  ${o.level.padEnd(5)}  [${o.rule}] ${o.msg}${o.n > 1 ? `（ほか ${o.n - 1} か所）` : ""}`);
const errs = out.filter((o) => o.level === "error").length, warns = out.length - errs;
console.log(`\n${errs} error, ${warns} warn`);
process.exit(errs ? 1 : 0);
