// Copyright (c) 2025 SquareBrowser Contributors
//
// 40-bit fingerprint of a domain name: FNV-1a 64 followed by murmur3's fmix64, top 40 bits.
// HostFingerprints.kt must compute exactly the same value (vectors in HostFingerprintsTest).
const M = (1n << 64n) - 1n;
exports.fingerprint = (host) => {
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < host.length; i++) h = ((h ^ BigInt(host.charCodeAt(i))) * 0x100000001b3n) & M;
  h ^= h >> 33n;
  h = (h * 0xff51afd7ed558ccdn) & M;
  h ^= h >> 33n;
  h = (h * 0xc4ceb9fe1a85ec53n) & M;
  h ^= h >> 33n;
  return Number(h >> 24n); // fits a JS number (< 2^53)
};

/** Looks a host (or any parent domain) up in a built file, like HostFingerprints.kt. */
exports.matches = (data, host) => {
  let h = host;
  while (h.includes('.')) {
    const f = exports.fingerprint(h);
    const bucket = Math.floor(f / 0x1000000);
    const low = f % 0x1000000;
    for (let i = data.readInt32BE(8 + bucket * 4); i < data.readInt32BE(12 + bucket * 4); i++) {
      if (data.readUIntBE(8 + 65537 * 4 + i * 3, 3) === low) return h;
    }
    h = h.slice(h.indexOf('.') + 1);
  }
  return null;
};
