/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * utils/historyStore.js — append-only storage for the permanent browsing history.
 *
 * History is kept in numbered chunks (`@squarebrowser_history_0`, `_1`, ...) of up to
 * CHUNK_SIZE entries. It used to be one JSON value, which had two problems:
 *   - Android can't read an AsyncStorage value above about 2 MB, so a long history became
 *     unreadable, was treated as empty, and the next page visit overwrote it.
 *   - Every visit re-read and re-wrote the whole history, and two tabs finishing at the same
 *     moment could drop one of the entries.
 *
 * Rules that keep it permanent:
 *   - The old single value is read but never written or removed.
 *   - A chunk that can't be read is left alone; new entries go to the next number.
 *   - Nothing is written until the list of existing chunks is known.
 *   - Writes run one at a time.
 *
 * `storage` is AsyncStorage (or a stand-in: scripts/check-storage.js).
 */
const LEGACY_KEY = '@squarebrowser_history';
const CHUNK_PREFIX = '@squarebrowser_history_';
export const CHUNK_SIZE = 500;

export const createHistoryStore = (storage) => {
  let entries = null; // everything read so far, oldest first; null until loaded
  let chunkIndex = 0;
  let chunk = [];
  const visits = new Map(); // url -> number of visits
  let queue = Promise.resolve();

  const enqueue = (task) => {
    const run = queue.then(task);
    queue = run.catch(() => {});
    return run;
  };

  const readList = async (key) => {
    try {
      const list = JSON.parse(await storage.getItem(key));
      return Array.isArray(list) ? list.filter((e) => e && typeof e.url === 'string') : null;
    } catch (error) {
      console.error(`History part ${key} could not be read; leaving it as it is:`, error);
      return null;
    }
  };

  const ensureLoaded = async () => {
    if (entries) return;
    // If this throws, nothing is marked as loaded and nothing gets written.
    const keys = await storage.getAllKeys();
    const indexes = keys
      .filter((key) => key.startsWith(CHUNK_PREFIX) && /^\d+$/.test(key.slice(CHUNK_PREFIX.length)))
      .map((key) => Number(key.slice(CHUNK_PREFIX.length)))
      .sort((a, b) => a - b);

    const all = keys.includes(LEGACY_KEY) ? (await readList(LEGACY_KEY)) || [] : [];
    let last = null;
    for (const index of indexes) {
      last = await readList(CHUNK_PREFIX + index);
      if (last) all.push(...last);
    }

    if (indexes.length > 0) {
      const lastIndex = indexes[indexes.length - 1];
      const canContinue = last && last.length < CHUNK_SIZE;
      chunkIndex = canContinue ? lastIndex : lastIndex + 1;
      chunk = canContinue ? last : [];
    }
    all.forEach((e) => visits.set(e.url, (visits.get(e.url) || 0) + 1));
    entries = all;
  };

  /** All entries, oldest first. Empty if storage can't be read right now. */
  const load = () => enqueue(async () => {
    try {
      await ensureLoaded();
      return entries;
    } catch (error) {
      console.error('Error loading history:', error);
      return [];
    }
  });

  /** Adds a visit and returns the new list, or null when it could not be recorded. */
  const append = (url, title) => enqueue(async () => {
    try {
      await ensureLoaded();
    } catch (error) {
      console.error('Error saving history:', error);
      return null;
    }
    if (chunk.length >= CHUNK_SIZE) {
      chunkIndex += 1;
      chunk = [];
    }
    const visitCount = (visits.get(url) || 0) + 1;
    const entry = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 11),
      url,
      title: title || url,
      timestamp: new Date().toISOString(),
      visitCount,
    };
    visits.set(url, visitCount);
    chunk = [...chunk, entry];
    entries = [...entries, entry];
    try {
      await storage.setItem(CHUNK_PREFIX + chunkIndex, JSON.stringify(chunk));
    } catch (error) {
      // The entry stays in the chunk, so the next successful save includes it.
      console.error('Error saving history:', error);
    }
    return entries;
  });

  return { load, append };
};
