/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Checks that the permanent history survives storage failures (utils/historyStore.js) and that
 * daily data uses the local day (utils/date.js). Run with: npm run check:storage
 */
import assert from 'node:assert/strict';

process.env.TZ = 'Asia/Dhaka'; // UTC+6
const { createHistoryStore, CHUNK_SIZE } = await import('../utils/historyStore.js');
const { dayKey, shiftDay } = await import('../utils/date.js');
const { lastSevenDays } = await import('../utils/exportData.js');

const LEGACY = '@squarebrowser_history';
const fakeStorage = (data = {}) => {
  const store = {
    data,
    unreadable: new Set(),
    failWrites: false,
    failKeys: false,
    getAllKeys: async () => {
      if (store.failKeys) throw new Error('storage unavailable');
      return Object.keys(store.data);
    },
    getItem: async (key) => {
      await null;
      if (store.unreadable.has(key)) throw new Error('Row too big to fit into CursorWindow');
      return store.data[key] ?? null;
    },
    setItem: async (key, value) => {
      if (store.failWrites) throw new Error('database or disk is full');
      store.data[key] = value;
    },
  };
  return store;
};

const realError = console.error;
let failures = 0;
const check = async (name, fn) => {
  console.error = () => {}; // the failures below are on purpose
  try { await fn(); } catch (e) { failures += 1; realError(`FAIL  ${name}: ${e.message}`); }
  console.error = realError;
};
const visit = (n) => ({ id: `old${n}`, url: `https://site${n}.com/`, title: `Site ${n}`, timestamp: '2026-01-01T00:00:00.000Z', visitCount: 1 });

await check('history from older versions is kept and never rewritten', async () => {
  const before = JSON.stringify([visit(1), visit(2)]);
  const storage = fakeStorage({ [LEGACY]: before });
  const list = await createHistoryStore(storage).append('https://site1.com/', 'Site 1');
  assert.equal(list.length, 3);
  assert.equal(list[2].visitCount, 2, 'counts earlier visits');
  assert.equal(storage.data[LEGACY], before);
  assert.equal((await createHistoryStore(storage).load()).length, 3, 'after a restart');
});

await check('an unreadable old history is not overwritten', async () => {
  const storage = fakeStorage({ [LEGACY]: 'x'.repeat(100) });
  storage.unreadable.add(LEGACY);
  await createHistoryStore(storage).append('https://a.com/', 'A');
  assert.equal(storage.data[LEGACY], 'x'.repeat(100));
});

await check('a damaged chunk is left alone', async () => {
  const storage = fakeStorage({ [`${LEGACY}_0`]: JSON.stringify([visit(1)]), [`${LEGACY}_1`]: '[{"broken' });
  const list = await createHistoryStore(storage).append('https://a.com/', 'A');
  assert.equal(list.length, 2);
  assert.equal(storage.data[`${LEGACY}_1`], '[{"broken');
  assert.ok(storage.data[`${LEGACY}_2`]);
});

await check('visits recorded at the same moment are all kept', async () => {
  const storage = fakeStorage();
  const store = createHistoryStore(storage);
  await Promise.all(Array.from({ length: 50 }, (_, i) => store.append(`https://s${i}.com/`, 'S')));
  assert.equal((await createHistoryStore(storage).load()).length, 50);
});

await check('chunks roll over and stay in order', async () => {
  const storage = fakeStorage();
  const store = createHistoryStore(storage);
  for (let i = 0; i < CHUNK_SIZE * 2 + 5; i++) await store.append(`https://s.com/${i}`, 'S');
  assert.equal(Object.keys(storage.data).length, 3);
  const list = await createHistoryStore(storage).load();
  assert.equal(list.length, CHUNK_SIZE * 2 + 5);
  list.forEach((e, i) => assert.equal(e.url, `https://s.com/${i}`));
});

await check('a failed save is retried with the next visit', async () => {
  const storage = fakeStorage();
  const store = createHistoryStore(storage);
  storage.failWrites = true;
  await store.append('https://a.com/', 'A');
  storage.failWrites = false;
  await store.append('https://b.com/', 'B');
  assert.equal((await createHistoryStore(storage).load()).length, 2);
});

await check('nothing is written while storage cannot be listed', async () => {
  const storage = fakeStorage({ [`${LEGACY}_0`]: JSON.stringify([visit(1)]) });
  storage.failKeys = true;
  const store = createHistoryStore(storage);
  assert.equal(await store.append('https://a.com/', 'A'), null);
  storage.failKeys = false;
  assert.equal((await store.append('https://a.com/', 'A')).length, 2, 'works again afterwards');
});

await check('the day changes at local midnight, not UTC midnight', async () => {
  assert.equal(dayKey(new Date('2026-12-27T17:59:00Z')), '2026-12-27'); // 23:59 in Dhaka
  assert.equal(dayKey(new Date('2026-12-27T18:01:00Z')), '2026-12-28'); // 00:01 in Dhaka
  assert.equal(dayKey(shiftDay(-1, new Date(2026, 0, 1, 0, 5))), '2025-12-31');
  const week = lastSevenDays(new Date(2026, 2, 2, 0, 30));
  assert.equal(week.length, 7);
  assert.equal(week[0], '2026-02-24');
  assert.equal(week[6], '2026-03-02');
});

if (failures) process.exit(1);
console.log('storage rules OK');
