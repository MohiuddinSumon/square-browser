/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * utils/siteColors.js — a steady color per website for SiteIcon's letter tiles.
 */
export const TILE_COLORS = ['#0D47A1', '#00707F', '#5B3FA0', '#9A3B26', '#2C6B3F', '#7A4A00', '#8A2C62', '#455A64'];

export const tileColor = (host) => {
  let hash = 0;
  for (let i = 0; i < host.length; i++) hash = (hash * 31 + host.charCodeAt(i)) >>> 0;
  return TILE_COLORS[hash % TILE_COLORS.length];
};
