#!/usr/bin/env node
/**
 * Theme token completeness check (Themes milestone).
 *
 * Every CSS variable referenced via var(--x) anywhere in globals.css
 * must resolve under EVERY theme:
 *   - fgw (default)  : the :root block itself.
 *   - presets        : :root (cascade) ∪ the preset's own
 *                      html[data-theme="<id>"] block in globals.css.
 *   - custom (dark)  : :root ∪ the inline properties applyTheme sets
 *                      in app/useSettings.ts (accent tokens).
 *   - custom (light) : :root ∪ those inline properties ∪
 *                      CUSTOM_LIGHT_VARS keys (also in useSettings.ts).
 * --font-inter / --font-barlow are supplied by next/font in
 * app/layout.tsx (variable: "--font-…"), so they count as defined.
 *
 * Usage: node scripts/check-theme-tokens.mjs   (exit 1 on any gap)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "app/globals.css"), "utf8");
const settings = readFileSync(join(root, "app/useSettings.ts"), "utf8");
const layout = readFileSync(join(root, "app/layout.tsx"), "utf8");

const referenced = new Set([...css.matchAll(/var\(--([a-z0-9-]+)/g)].map((m) => m[1]));

const defsIn = (block) => new Set([...block.matchAll(/--([a-z0-9-]+)\s*:/g)].map((m) => m[1]));

const rootBlock = css.match(/:root\s*\{([\s\S]*?)\n\}/)[1];
const rootDefs = defsIn(rootBlock);

const fontVars = new Set(
  [...layout.matchAll(/variable:\s*"--([a-z0-9-]+)"/g)].map((m) => m[1]),
);

const presetBlocks = new Map();
for (const m of css.matchAll(/html\[data-theme="([\w-]+)"\]\{([^}]*)\}/g)) {
  presetBlocks.set(m[1], defsIn(m[2]));
}

// Inline properties the Custom theme can set from JS: every "--name"
// string literal in useSettings.ts (accent setProperty calls +
// CUSTOM_LIGHT_VARS keys + ACCENT_VARS entries).
const jsVars = new Set([...settings.matchAll(/"--([a-z0-9-]+)"/g)].map((m) => m[1]));
// The pre-paint script in layout.tsx must be able to set the same set.
const layoutJsVars = new Set([...layout.matchAll(/"--([a-z0-9-]+)"/g)].map((m) => m[1]));

const themes = [
  ["fgw (default :root)", new Set([...rootDefs, ...fontVars])],
  ...[...presetBlocks.entries()].map(([id, defs]) => [
    `${id} (preset)`,
    new Set([...rootDefs, ...fontVars, ...defs]),
  ]),
  ["custom/dark (JS inline)", new Set([...rootDefs, ...fontVars, ...jsVars])],
  ["custom/light (JS inline)", new Set([...rootDefs, ...fontVars, ...jsVars])],
];

let failed = false;
console.log(`Referenced variables in globals.css: ${referenced.size}`);
console.log(`Defined in :root: ${rootDefs.size}; next/font vars: ${[...fontVars].join(", ")}`);
for (const [id, defs] of presetBlocks) console.log(`Preset ${id}: ${defs.size} own overrides`);
console.log(`Custom JS inline vars (useSettings.ts): ${jsVars.size}`);
for (const [name, defs] of themes) {
  const missing = [...referenced].filter((v) => !defs.has(v));
  if (missing.length) {
    failed = true;
    console.log(`FAIL ${name}: missing ${missing.map((v) => "--" + v).join(", ")}`);
  } else {
    console.log(`PASS ${name}: all ${referenced.size} referenced variables resolve`);
  }
}
const layoutGap = [...jsVars].filter((v) => !layoutJsVars.has(v));
if (layoutGap.length) {
  failed = true;
  console.log(`FAIL layout pre-paint script: cannot set ${layoutGap.map((v) => "--" + v).join(", ")}`);
} else {
  console.log("PASS layout pre-paint script: covers every Custom inline variable");
}
process.exit(failed ? 1 : 0);
