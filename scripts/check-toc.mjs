#!/usr/bin/env node
// Regenerates (or verifies) the table of contents between the
// `<!-- toc -->` and `<!-- tocstop -->` markers of a markdown file.
// Zero dependencies. Replacement for the unmaintained `markdown-toc`.
//
// Usage: node scripts/check-toc.mjs [--write] <file.md>
//   (no flag)  exit 1 if the TOC is out of date
//   --write    rewrite the TOC in place
import { readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const write = args.includes("--write");
const file = args.find((a) => !a.startsWith("--"));
if (!file) {
  console.error("usage: check-toc.mjs [--write] <file.md>");
  process.exit(2);
}

const START = "<!-- toc -->";
const STOP = "<!-- tocstop -->";
const src = readFileSync(file, "utf8");
const lines = src.split("\n");
const start = lines.findIndex((l) => l.trim() === START);
const stop = lines.findIndex((l) => l.trim() === STOP);
if (start === -1 || stop === -1 || stop < start) {
  console.error(`${file}: missing ${START} / ${STOP} markers`);
  process.exit(2);
}

// GitHub-style anchor: lowercase, drop punctuation, spaces to hyphens,
// de-duplicate with -1, -2, ...
const seen = new Map();
const slug = (text) => {
  const base = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s/g, "-");
  const n = seen.get(base) ?? 0;
  seen.set(base, n + 1);
  return n === 0 ? base : `${base}-${n}`;
};

// Collect headings, skipping fenced code blocks. Headings before the TOC
// still count toward anchor de-duplication but are not listed.
const headings = [];
let fence = null;
lines.forEach((line, i) => {
  const f = line.match(/^\s*(```+|~~~+)/);
  if (f) {
    if (!fence) fence = f[1][0];
    else if (f[1][0] === fence) fence = null;
    return;
  }
  if (fence) return;
  const m = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
  if (!m) return;
  // Strip inline markdown links/formatting for the visible text.
  const text = m[2].replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*_]/g, "");
  const anchor = slug(text);
  if (i > stop) headings.push({ level: m[1].length, text: m[2], anchor });
});

const base = Math.min(...headings.map((h) => h.level));
const toc = headings.map(
  (h) => `${"  ".repeat(h.level - base)}- [${h.text}](#${h.anchor})`,
);

const out = [...lines.slice(0, start + 1), "", ...toc, "", ...lines.slice(stop)].join("\n");

if (out === src) process.exit(0);
if (write) {
  writeFileSync(file, out);
  console.log(`${file}: table of contents updated`);
} else {
  console.error(`${file}: table of contents is out of date`);
  console.error(`run: node scripts/check-toc.mjs --write ${file}`);
  process.exit(1);
}
