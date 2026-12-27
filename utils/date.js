/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * utils/date.js — the YYYY-MM-DD key that daily data (usage stats, the daily timer) is stored
 * under. It is the user's local day: toISOString() gives the UTC day, which made the daily
 * limit reset at 6 AM in Dhaka and 7 PM in New York instead of at midnight.
 */
const pad = (n) => String(n).padStart(2, '0');

export const dayKey = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** The day `offset` days away (-1 = yesterday), safe across daylight-saving changes. */
export const shiftDay = (offset, from = new Date()) =>
  new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset, 12);
