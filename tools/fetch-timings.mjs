#!/usr/bin/env node
// Fetches ayah timings from the MP3Quran API and writes one aggregate file per reciter.
// Docs: https://docs.mp3quran.net/  (free, read-only, no key)
//
// usage: node tools/fetch-timings.mjs [reciter-slug ...]
// default: mahmoud-husary

import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const CONTENT = path.join(ROOT, 'content');
const OUT = path.join(CONTENT, 'timings');

const API = 'https://api.mp3quran.net/v4';
const DEFAULT_RECITERS = ['mahmoud-husary'];
const reciters = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_RECITERS;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.status === 404) return { notFound: true };
      if (!res.ok) throw new Error(`${res.status}`);
      return await res.json();
    } catch (err) {
      if (i === tries - 1) throw new Error(`${url}: ${err.message}`);
      await sleep(600 * (i + 1));
    }
  }
}

async function loadSurahMeta() {
  const raw = await fs.readFile(path.join(CONTENT, 'quran-uthmani.json'), 'utf8');
  return JSON.parse(raw).surahs;
}

const surahs = await loadSurahMeta();
await fs.mkdir(OUT, { recursive: true });

for (const reciter of reciters) {
  const out = { reciter, fetchedAt: new Date().toISOString(), source: 'MP3Quran API v4', surahs: {} };
  let complete = 0;
  let failed = [];

  for (const surah of surahs) {
    const url = `${API}/recitations/${reciter}/r1/surahs/${surah.n}/ayah-timings`;
    const res = await getJson(url);
    if (res.notFound || !res.data) {
      failed.push(surah.n);
      out.surahs[surah.n] = { complete: false, error: res.notFound ? 'not-found' : 'no-data' };
      continue;
    }
    let ayahs = res.data.ayahs ?? [];
    // Surahs 2-114 come with an extra leading segment indexed 0: the basmala that
    // precedes the surah. It is not an ayah, so keep it separately. Al-Fatiha has no
    // such segment (its basmala is ayah 1).
    let basmala = null;
    if (ayahs.length && ayahs[0][0] === 0) {
      basmala = [ayahs[0][1], ayahs[0][2]];
      ayahs = ayahs.slice(1);
    }
    const problems = [];
    if (ayahs.length !== surah.ayahCount) problems.push(`count ${ayahs.length}/${surah.ayahCount}`);
    let prevEnd = -1;
    for (const [ayah, start, end] of ayahs) {
      if (!(start < end)) problems.push(`ayah ${ayah}: start>=end`);
      if (start < prevEnd) problems.push(`ayah ${ayah}: overlaps previous`);
      prevEnd = end;
    }
    out.surahs[surah.n] = {
      complete: Boolean(res.data.complete) && problems.length === 0,
      ...(basmala ? { basmala } : {}),
      ayahs,
      ...(problems.length ? { problems: problems.slice(0, 5) } : {}),
    };
    if (out.surahs[surah.n].complete) complete++;
    await sleep(120);
  }

  const file = path.join(OUT, `${reciter}.json`);
  await fs.writeFile(file, JSON.stringify(out));
  const size = (await fs.stat(file)).size;

  console.log(
    `${reciter}: ${complete}/${surahs.length} suras complete` +
      (failed.length ? `, not found: ${failed.join(',')}` : '') +
      ` — ${(size / 1024).toFixed(0)} KB`
  );
}
