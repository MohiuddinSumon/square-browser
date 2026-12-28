/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Checks that every text color in theme.js is readable (WCAG AA, 4.5:1) on the surfaces it is
 * used on, in both modes. Run with: npm run check:theme
 */
import { getTheme } from '../theme.js';
import { TILE_COLORS } from '../utils/siteColors.js';

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const luminance = (hex) => {
  const [r, g, b] = channels(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

let failures = 0;
const check = (name, text, background) => {
  const ratio = contrast(text, background);
  if (ratio < 4.5) { failures += 1; console.error(`FAIL  ${name}: ${ratio.toFixed(2)}:1`); }
};

for (const dark of [false, true]) {
  const { mode, colors: c, dialog: d } = getTheme(dark);
  for (const surface of ['page', 'card']) for (const key of ['text', 'textSoft']) check(`${mode} dialog ${key} on ${surface}`, d[key], d[surface]);
  check(`${mode} dialog go link on page`, d.onGoSoft, d.page);
  for (const [bg, fg] of [['go', 'onGo'], ['goSoft', 'onGoSoft'], ['danger', 'onDanger'], ['dangerSoft', 'onDangerSoft']]) check(`${mode} dialog ${fg}`, d[fg], d[bg]);
  for (const key of ['text', 'textSecondary', 'textTertiary', 'accent', 'success', 'warning', 'danger']) {
    for (const surface of ['surface', 'groupedBackground', 'surfaceAlt']) check(`${mode} ${key} on ${surface}`, c[key], c[surface]);
  }
  check(`${mode} text on accent`, c.textOnPrimary, c.accent);
  check(`${mode} accent on accentSoft`, c.accent, c.accentSoft);
}
TILE_COLORS.forEach((color) => check(`white on site tile ${color}`, '#FFFFFF', color));

if (failures) process.exit(1);
console.log('theme contrast OK');
