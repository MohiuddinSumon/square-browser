#!/usr/bin/env node
// Copyright (c) 2025 SquareBrowser Contributors
//
// Builds the adult-site list for Settings > Accountability > Block Adult Sites.
//
//   node scripts/build-adultlist.js
//
// Source: The Block List Project's porn list (public domain, ~950k domains). It also holds
// plenty of ordinary sites (dating, shops, web hosts), so an entry that belongs to a popular
// site is kept only when a second list (StevenBlack/hosts porn, MIT) has it too or its name
// is explicit. The page check (screens/adultCheckScript.js) covers what that drops.
//
// The app only needs "is this host listed?", so the file holds 40-bit fingerprints instead of
// names: about 3 MB, and roughly one wrong match per million lookups. Layout (big-endian):
//   'SQA1', int32 count, int32[65537] bucket starts, then 3 bytes per entry, sorted per bucket
//   (bucket = top 16 bits of the fingerprint, entry = low 24 bits).
// Everything runs at build time; the app makes no request for this.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { fingerprint, matches } = require('./adultlist/hash');

const MAIN = 'https://raw.githubusercontent.com/blocklistproject/Lists/master/porn.txt';
const SECOND = 'https://raw.githubusercontent.com/StevenBlack/hosts/master/alternates/porn-only/hosts';
const POPULAR = 'https://s3-us-west-1.amazonaws.com/umbrella-static/top-1m.csv.zip'; // only used to filter
const OUT = path.join(__dirname, '..', 'modules', 'square-webview', 'android', 'src', 'main', 'assets', 'adultlist.bin');

const DOMAIN = /^(?=.{4,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z0-9-]{2,63}$/;
const EXPLICIT = /porn|xxx|xvid|hentai|xnxx|milf|xhamster|sexcam|sexvid|camgirl|nude|fuck|bokep|redtube|stripchat|strip-chat|chaturb|livejasmin|onlyfans|spankbang|faphouse|escort/;
const MUST_NOT_BLOCK = [
  'google.com', 'youtube.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'reddit.com', 'tumblr.com',
  'pinterest.com', 'tiktok.com', 'wikipedia.org', 'bbc.com', 'nytimes.com', 'theguardian.com', 'cosmopolitan.com',
  'match.com', 'tinder.com', 'badoo.com', 'bumble.com', 'opensea.io', 'pbteen.com', 'yes24.com', 'period-calendar.com',
  'plannedparenthood.org', 'nhs.uk', 'webmd.com', 'mayoclinic.org', 'who.int', 'healthline.com', 'scarleteen.com',
  'nofap.com', 'fightthenewdrug.org', 'github.com', 'blogspot.com', 'wordpress.com', 'medium.com', 'amazon.com',
  'ebay.com', 'daraz.com.bd', 'prothomalo.com', 'essex.ac.uk', 'sussex.ac.uk', 'camscanner.com', 'imgur.com',
  'cloudflare.com', 'cloudfront.net', 'akamaihd.net', 'fastly.net', 'bing.com', 'duckduckgo.com', 'victoriassecret.com',
];
const MUST_BLOCK = ['pornhub.com', 'cdn77-pic.xvideos-cdn.com', 'xnxx.com', 'xhcdn.com', 'chaturbate.com', 'redgifs.com', 'explicit.bing.net'];

const readList = (file) =>
  fs.readFileSync(path.join(__dirname, 'adultlist', file), 'utf8').split(/\r?\n/)
    .map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith('#'));

const download = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
};

const parseHosts = (text) => {
  const out = new Set();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^(?:0\.0\.0\.0|127\.0\.0\.1)\s+(\S+)/);
    if (m && DOMAIN.test(m[1].toLowerCase()) && !/^[\d.]+$/.test(m[1])) out.add(m[1].toLowerCase());
  }
  return out;
};

/** The first (only) file of a zip, read through its central directory. */
const unzip = (zip) => {
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  const dir = zip.readUInt32LE(end + 16);
  const size = zip.readUInt32LE(dir + 20);
  const local = zip.readUInt32LE(dir + 42);
  const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  return zlib.inflateRawSync(zip.subarray(start, start + size)).toString();
};

const covering = (set, host) => {
  for (let h = host; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) if (set.has(h)) return h;
  return null;
};

const isInside = (host, roots) => covering(roots, host) !== null;

async function main() {
  const [mainText, secondText, popularZip] = await Promise.all([MAIN, SECOND, POPULAR].map(download));
  const domains = parseHosts(mainText.toString());
  const second = parseHosts(secondText.toString());
  const fromSource = domains.size;

  let doubtful = 0;
  for (const line of unzip(popularZip).split('\n')) {
    const host = (line.split(',')[1] || '').trim().toLowerCase();
    for (let hit = covering(domains, host); hit; hit = covering(domains, host)) {
      if (EXPLICIT.test(hit) || isInside(hit, second)) break;
      domains.delete(hit);
      doubtful++;
    }
  }
  for (const d of second) domains.add(d);
  const never = new Set(readList('never-block.txt'));
  for (const d of domains) if (isInside(d, never)) domains.delete(d);
  for (const d of readList('extra-domains.txt')) domains.add(d);
  const short = fs.readFileSync(path.join(__dirname, '..', 'utils', 'adultDomains.js'), 'utf8');
  for (const [, d] of short.matchAll(/^ {2}'([^']+)',$/gm)) domains.add(d);

  // A listed domain covers its sub-domains.
  const kept = [...domains].filter((d) => !covering(domains, d.slice(d.indexOf('.') + 1)));
  const prints = Float64Array.from(new Set(kept.map(fingerprint))).sort();

  const data = Buffer.alloc(8 + 65537 * 4 + prints.length * 3);
  data.write('SQA1', 0, 'latin1');
  data.writeInt32BE(prints.length, 4);
  let next = 0;
  for (let bucket = 0; bucket <= 65536; bucket++) {
    while (next < prints.length && Math.floor(prints[next] / 0x1000000) < bucket) next++;
    data.writeInt32BE(next, 8 + bucket * 4);
  }
  prints.forEach((f, i) => data.writeUIntBE(f % 0x1000000, 8 + 65537 * 4 + i * 3, 3));

  const wrong = MUST_NOT_BLOCK.filter((h) => matches(data, h)).concat(MUST_BLOCK.filter((h) => !matches(data, h)));
  if (wrong.length) {
    console.error('Refusing to write, wrong result for:', wrong.join(', '));
    console.error('Fix scripts/adultlist/never-block.txt or extra-domains.txt.');
    process.exit(1);
  }
  fs.writeFileSync(OUT, data);
  console.log(`source ${fromSource}, dropped as doubtful ${doubtful}, written ${prints.length} (${Math.round(data.length / 1024)} KB)`);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
