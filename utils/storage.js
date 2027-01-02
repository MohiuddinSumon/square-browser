/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * storage.js - Local storage utilities for history, bookmarks, and usage statistics
 * All data is stored locally on the device using AsyncStorage
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { createHistoryStore } from './historyStore';

const BOOKMARKS_KEY = '@squarebrowser_bookmarks';

// Read-change-write on one key has to run one at a time, or two saves at the same moment
// (two tabs, or a page change plus the app closing) overwrite each other.
let writeQueue = Promise.resolve();
const oneAtATime = (task) => {
  const run = writeQueue.then(task);
  writeQueue = run.catch(() => {});
  return run;
};

const historyStore = createHistoryStore(AsyncStorage);

/** Load all history entries, oldest first. */
export const loadHistory = () => historyStore.load();

/** Record a visit (append-only). Resolves to the updated list, or null if it wasn't saved. */
export const appendHistory = (url, title) => historyStore.append(url, title);

// Throws when the saved bookmarks can't be read, so a save never replaces them with a
// near-empty list.
const readBookmarks = async () => {
  const json = await AsyncStorage.getItem(BOOKMARKS_KEY);
  return json ? JSON.parse(json) : [];
};

/**
 * Save a bookmark
 * @param {Object} bookmark - Bookmark object with { id, url, title, timestamp }
 */
export const saveBookmark = (bookmark) => oneAtATime(async () => {
  try {
    const existingBookmarks = await readBookmarks();
    // Check if bookmark already exists
    const exists = existingBookmarks.some(b => b.url === bookmark.url);
    if (!exists) {
      const updatedBookmarks = [...existingBookmarks, bookmark];
      await AsyncStorage.setItem(BOOKMARKS_KEY, JSON.stringify(updatedBookmarks));
      return true;
    }
    return false;
  } catch (error) {
    console.error('Error saving bookmark:', error);
    return false;
  }
});

/**
 * Add many bookmarks at once (import), skipping URLs that are already saved
 * @param {Array} bookmarks - [{ id, url, title, timestamp }]
 * @returns {number} How many were added
 */
export const saveBookmarks = (bookmarks) => oneAtATime(async () => {
  try {
    const existing = await readBookmarks();
    const known = new Set(existing.map(b => b.url));
    const added = bookmarks.filter(b => !known.has(b.url) && known.add(b.url));
    if (added.length > 0) {
      await AsyncStorage.setItem(BOOKMARKS_KEY, JSON.stringify([...existing, ...added]));
    }
    return added.length;
  } catch (error) {
    console.error('Error saving bookmarks:', error);
    return 0;
  }
});

/**
 * Remove a bookmark by ID
 * @param {string} id - Bookmark ID to remove
 */
export const removeBookmark = (id) => oneAtATime(async () => {
  try {
    const existingBookmarks = await readBookmarks();
    const updatedBookmarks = existingBookmarks.filter(b => b.id !== id);
    await AsyncStorage.setItem(BOOKMARKS_KEY, JSON.stringify(updatedBookmarks));
    return true;
  } catch (error) {
    console.error('Error removing bookmark:', error);
    return false;
  }
});

/**
 * Load all bookmarks
 * @returns {Array} Array of bookmarks
 */
export const loadBookmarks = async () => {
  try {
    const bookmarksJson = await AsyncStorage.getItem(BOOKMARKS_KEY);
    if (bookmarksJson) {
      return JSON.parse(bookmarksJson);
    }
    return [];
  } catch (error) {
    console.error('Error loading bookmarks:', error);
    return [];
  }
};

/**
 * Check if a URL is bookmarked
 * @param {string} url - URL to check
 * @returns {Object|null} Bookmark object if found, null otherwise
 */
export const isBookmarked = async (url) => {
  try {
    const bookmarks = await loadBookmarks();
    return bookmarks.find(b => b.url === url) || null;
  } catch (error) {
    console.error('Error checking bookmark:', error);
    return null;
  }
};

const TABS_KEY = '@squarebrowser_tabs';
const ACTIVE_TAB_INDEX_KEY = '@squarebrowser_active_tab_index';
const USAGE_KEY = '@squarebrowser_usage';

/**
 * Save usage duration for a domain on a specific date
 * @param {string} date - Date string (YYYY-MM-DD)
 * @param {string} domain - Domain name
 * @param {number} duration - Duration in milliseconds to add
 */
export const saveUsage = (date, domain, duration) => oneAtATime(async () => {
  try {
    const usageDataJson = await AsyncStorage.getItem(USAGE_KEY);
    const usageData = usageDataJson ? JSON.parse(usageDataJson) : {};
    
    if (!usageData[date]) {
      usageData[date] = {};
    }
    
    if (!usageData[date][domain]) {
      usageData[date][domain] = 0;
    }
    
    usageData[date][domain] += duration;
    
    await AsyncStorage.setItem(USAGE_KEY, JSON.stringify(usageData));
    return true;
  } catch (error) {
    console.error('Error saving usage:', error);
    return false;
  }
});

/**
 * Load usage statistics for a specific date
 * @param {string} date - Date string (YYYY-MM-DD)
 * @returns {Object} Object with domain keys and duration values
 */
export const loadUsage = async (date) => {
  try {
    const usageDataJson = await AsyncStorage.getItem(USAGE_KEY);
    if (usageDataJson) {
      const usageData = JSON.parse(usageDataJson);
      return usageData[date] || {};
    }
    return {};
  } catch (error) {
    console.error('Error loading usage:', error);
    return {};
  }
};

/**
 * Save tabs state
 * @param {Array} tabs - Array of tab objects
 */
export const saveTabs = async (tabs) => {
  try {
    await AsyncStorage.setItem(TABS_KEY, JSON.stringify(tabs));
    return true;
  } catch (error) {
    console.error('Error saving tabs:', error);
    return false;
  }
};

/**
 * Load tabs state
 * @returns {Array} Array of tab objects
 */
export const loadTabs = async () => {
  try {
    const tabsJson = await AsyncStorage.getItem(TABS_KEY);
    if (tabsJson) {
      const tabs = JSON.parse(tabsJson);
      // Validate and return tabs, or default to single blank tab
      if (Array.isArray(tabs) && tabs.length > 0) {
        return tabs;
      }
    }
    // Return default tab state
    return [{ id: Date.now().toString(), url: 'about:blank', canGoBack: false, canGoForward: false }];
  } catch (error) {
    console.error('Error loading tabs:', error);
    return [{ id: Date.now().toString(), url: 'about:blank', canGoBack: false, canGoForward: false }];
  }
};

/**
 * Save active tab index
 * @param {number} index - Active tab index
 */
export const saveActiveTabIndex = async (index) => {
  try {
    await AsyncStorage.setItem(ACTIVE_TAB_INDEX_KEY, JSON.stringify(index));
    return true;
  } catch (error) {
    console.error('Error saving active tab index:', error);
    return false;
  }
};

/**
 * Load active tab index
 * @returns {number} Active tab index
 */
export const loadActiveTabIndex = async () => {
  try {
    const indexJson = await AsyncStorage.getItem(ACTIVE_TAB_INDEX_KEY);
    if (indexJson) {
      const index = JSON.parse(indexJson);
      // Ensure index is a valid number
      if (typeof index === 'number' && index >= 0) {
        return index;
      }
    }
    return 0;
  } catch (error) {
    console.error('Error loading active tab index:', error);
    return 0;
  }
};

const TIMER_SETTINGS_KEY = '@squarebrowser_timer_settings';
const TIMER_DAILY_PREFIX = '@squarebrowser_timer_daily_';

/**
 * Save timer settings
 * @param {Object} settings - { enabled, dailyLimitMs, strictMode }
 */
export const saveTimerSettings = async (settings) => {
  try {
    await AsyncStorage.setItem(TIMER_SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch (error) {
    console.error('Error saving timer settings:', error);
    return false;
  }
};

/**
 * Load timer settings
 * @returns {Object} { enabled, dailyLimitMs, strictMode }
 */
export const loadTimerSettings = async () => {
  try {
    const json = await AsyncStorage.getItem(TIMER_SETTINGS_KEY);
    if (json) {
      return JSON.parse(json);
    }
    return { enabled: false, dailyLimitMs: 3600000, strictMode: true };
  } catch (error) {
    console.error('Error loading timer settings:', error);
    return { enabled: false, dailyLimitMs: 3600000, strictMode: true };
  }
};

/**
 * Save daily timer record
 * @param {string} date - YYYY-MM-DD
 * @param {Object} record - { totalMs, extensionMs }
 */
export const saveTimerDaily = async (date, record) => {
  try {
    await AsyncStorage.setItem(TIMER_DAILY_PREFIX + date, JSON.stringify({ ...record, date }));
    return true;
  } catch (error) {
    console.error('Error saving timer daily:', error);
    return false;
  }
};

/**
 * Load daily timer record
 * @param {string} date - YYYY-MM-DD
 * @returns {Object} { totalMs, extensionMs, date }
 */
export const loadTimerDaily = async (date) => {
  try {
    const json = await AsyncStorage.getItem(TIMER_DAILY_PREFIX + date);
    if (json) {
      return JSON.parse(json);
    }
    return { totalMs: 0, extensionMs: 0, date };
  } catch (error) {
    console.error('Error loading timer daily:', error);
    return { totalMs: 0, extensionMs: 0, date };
  }
};

/**
 * Load all saved usage, keyed by date (YYYY-MM-DD) -> { domain: ms }
 * @returns {Object}
 */
export const loadAllUsage = async () => {
  try {
    const json = await AsyncStorage.getItem(USAGE_KEY);
    return json ? JSON.parse(json) : {};
  } catch (error) {
    console.error('Error loading usage:', error);
    return {};
  }
};

// Accountability settings (schedules, block list, commitment lock) and changes that are
// waiting out the commitment delay. Each is one JSON value.
const SCHEDULES_KEY = '@squarebrowser_schedules';
const BLOCKING_KEY = '@squarebrowser_blocking';
const COMMITMENT_KEY = '@squarebrowser_commitment';
const PENDING_CHANGES_KEY = '@squarebrowser_pending_changes';

const loadJson = async (key, fallback) => {
  try {
    const json = await AsyncStorage.getItem(key);
    return json ? JSON.parse(json) : fallback;
  } catch (error) {
    console.error('Error loading ' + key + ':', error);
    return fallback;
  }
};

const saveJson = async (key, value) => {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error('Error saving ' + key + ':', error);
    return false;
  }
};

/** Sites installed as apps: [{ id, name, startUrl, scope, iconUrl, maskable, orientation }] */
/** null when the list could not be read, so that nothing is saved over it. */
export const loadSiteApps = async () => {
  try {
    const json = await AsyncStorage.getItem('@squarebrowser_site_apps');
    return json ? JSON.parse(json) : [];
  } catch (error) {
    console.error('Error loading site apps:', error);
    return null;
  }
};
export const saveSiteApps = (apps) => saveJson('@squarebrowser_site_apps', apps);

/** @returns {Array} [{ id, enabled, start, end, days }] */
export const loadSchedules = () => loadJson(SCHEDULES_KEY, []);
export const saveSchedules = (schedules) => saveJson(SCHEDULES_KEY, schedules);

/** @returns {Object|null} { sites, adult, safeSearch } */
export const loadBlocking = () => loadJson(BLOCKING_KEY, null);
export const saveBlocking = (blocking) => saveJson(BLOCKING_KEY, blocking);

/** @returns {Object|null} { mode, pinHash, salt } */
export const loadCommitment = () => loadJson(COMMITMENT_KEY, null);
export const saveCommitment = (commitment) => saveJson(COMMITMENT_KEY, commitment);

/** @returns {Array} [{ type, value, applyAt }] */
export const loadPendingChanges = () => loadJson(PENDING_CHANGES_KEY, []);
export const savePendingChanges = (changes) => saveJson(PENDING_CHANGES_KEY, changes);
