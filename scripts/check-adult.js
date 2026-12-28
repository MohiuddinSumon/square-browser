/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Checks the adult-site filter: the bundled list (modules/square-webview) and the page guess
 * (utils/adultText.js). Run with: npm run check:adult
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { ADULT_DOMAINS } from '../utils/adultDomains.js';
import { checkAdultPage, scoreAdultPage } from '../utils/adultText.js';
import { getBlockReason, isLoosening, DEFAULT_BLOCKING } from '../utils/protection.js';

const { matches } = createRequire(import.meta.url)('./adultlist/hash.js');
const list = readFileSync(new URL('../modules/square-webview/android/src/main/assets/adultlist.bin', import.meta.url));

let failures = 0;
const check = (name, fn) => {
  try { fn(); } catch (e) { failures += 1; console.error(`FAIL  ${name}: ${e.message}`); }
};

check('bundled list', () => {
  assert.deepEqual(ADULT_DOMAINS.filter((d) => !matches(list, d)), [], 'the short list is included');
  assert.equal(matches(list, 'de.pornhub.com'), 'pornhub.com');
  for (const h of ['google.com', 'wikipedia.org', 'match.com', 'essex.ac.uk', 'nhs.uk', 'nofap.com', 'squarebrowser.com', 'prothomalo.com']) {
    assert.equal(matches(list, h), null, h);
  }
  // Invented names: the fingerprints must not hit things at random.
  let hits = 0;
  for (let i = 0; i < 100000; i++) if (matches(list, `site-${i}.example`)) hits++;
  assert.ok(hits <= 2, `${hits} random hits`);
});

check('block reasons and allowed sites', () => {
  const on = { ...DEFAULT_BLOCKING, adult: true };
  const listed = (h) => h.endsWith('listed.test');
  assert.equal(getBlockReason('https://www.listed.test/a', on, listed), 'adult');
  assert.equal(getBlockReason('https://www.listed.test/a', { ...on, adult: false }, listed), null);
  assert.equal(getBlockReason('https://www.listed.test/a', { ...on, allowed: ['listed.test'] }, listed), null);
  assert.equal(getBlockReason('https://listed.test/', { ...on, allowed: ['listed.test'], sites: ['listed.test'] }, listed), 'site', 'own list wins');
  assert.equal(isLoosening('blocking', on, { ...on, allowed: ['a.test'] }), true, 'allowing a site goes through the lock');
  assert.equal(isLoosening('blocking', { ...on, allowed: ['a.test'] }, on), false);
  assert.equal(isLoosening('blocking', { sites: [], adult: true, safeSearch: false }, on), false, 'settings from before 1.2');
});

const ADULT = [
  { url: 'https://freshtube.test/v/1', title: 'Hot milf creampie - free porn videos', text: 'Categories: amateur, anal, blowjob, big tits, threesome, lesbian. All models are 18 years of age or older.' },
  { url: 'https://golpo.test/1', title: 'বাংলা চটি গল্প - নতুন চটি গল্প', text: 'সেক্স ভিডিও এবং চোদার গল্প পড়ুন। যৌন গল্প।' },
  { url: 'https://kino.test/1', title: 'Порно видео онлайн бесплатно', text: 'Русское порно, минет, анал, эротика. Только для взрослых.' },
  { url: 'https://filmy.test/1', title: 'Darmowe porno - sex filmy', text: 'Filmy erotyczne, cipki, cycki, lesbijki. Tylko dla dorosłych.' },
  { url: 'https://filme.test/1', title: 'Pornofilme kostenlos - geile Titten', text: 'Ficken, Muschi, Sexfilme, Amateur. Nur für Erwachsene.' },
];
const ORDINARY = [
  { url: 'https://recovery.test/', title: 'How to quit porn: a recovery guide', text: 'Porn addiction is treatable. Talk to a therapist or counselor. Studies show accountability helps people stop watching porn.' },
  { url: 'https://clinic.test/', title: 'Sexual health: contraception and STIs', text: 'Anal sex and oral sex can pass on infections. See a doctor if you have symptoms. Condoms protect against HIV.' },
  { url: 'https://news.test/porn-law', title: 'Government plans age checks for porn sites', text: 'The minister said the law would make porn sites verify age. Pornhub said it would comply, according to a court filing.' },
  { url: 'https://shop.test/', title: 'Bikinis and swimwear for summer', text: 'Sexy bikinis, nude colour tights, lingerie and more. Free returns.' },
  { url: 'https://bn.test/', title: 'যৌন স্বাস্থ্য ও গর্ভনিরোধ', text: 'চিকিৎসক বলেন যৌন রোগের চিকিৎসা আছে। ডাক্তার দেখান।' },
  { url: 'https://www.google.com/search?q=porn', title: 'porn - Google Search', text: 'porn xxx sex videos milf' },
  { url: 'https://travel.test/', title: 'Middlesex and Essex day trips', text: 'Cockermouth, Scunthorpe and other towns worth a visit.' },
  { url: 'https://cook.test/', title: 'Chicken breast recipes', text: 'Season the breast, cook until done. Hot and juicy.' },
];
check('page guess', () => {
  for (const page of ADULT) assert.equal(checkAdultPage(page), 'words', `${page.title} (${scoreAdultPage(page).toFixed(1)})`);
  for (const page of ORDINARY) assert.equal(checkAdultPage(page), null, `${page.title} (${scoreAdultPage(page).toFixed(1)})`);
  assert.equal(checkAdultPage({ ...ORDINARY[7], label: 'adult' }), 'label');
  assert.equal(checkAdultPage({}), null);
});

if (failures) process.exit(1);
console.log('Adult filter checks passed.');
