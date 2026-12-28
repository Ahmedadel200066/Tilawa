#!/usr/bin/env node
// Builds content/quran-uthmani.json from the Tanzil Uthmani text and its metadata.
// The Quran text is copied verbatim. Nothing is normalised, trimmed or rewritten.
// Tanzil license: https://tanzil.net/docs/text_license (CC BY 3.0, verbatim only)

import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const CONTENT = path.join(ROOT, 'content');

const SRC = {
  text: 'https://tanzil.net/pub/download/index.php?quranType=uthmani&outType=txt-2&agree=true',
  meta: 'https://tanzil.net/res/text/metadata/quran-data.js',
};

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(dest, buf);
  return buf;
}

async function ensure(url, dest) {
  try {
    return await fs.readFile(dest);
  } catch {
    const buf = await download(url, dest);
    console.log(`downloaded ${path.basename(dest)} (${buf.length} bytes)`);
    return buf;
  }
}

// quran-data.js holds the sura table as plain JS literals. We read the rows with a
// regex instead of evaluating third-party code.
function parseSuraTable(js) {
  const rows = [];
  for (const m of js.matchAll(/^\s*\[(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*'([^']*)',\s*"([^"]*)",\s*'([^']*)',\s*'([^']*)'\]/gm)) {
    rows.push({
      index: rows.length + 1, // the table's first column is the global ayah start, not the sura number
      startIndex: Number(m[1]),
      ayahCount: Number(m[2]),
      revelationOrder: Number(m[3]),
      rukuCount: Number(m[4]),
      nameArabic: m[5],
      nameLatin: m[6],
      nameEnglish: m[7],
      revelationType: m[8],
    });
  }
  return rows;
}

function parseAyahLines(text) {
  const ayahs = [];
  for (const line of text.split('\n')) {
    const clean = line.replace(/^\uFEFF/, '');
    if (!clean.trim()) continue;
    // the raw file opens with Tanzil's copyright notice; keep it in the file, skip it here
    if (clean.trimStart().startsWith('#') || clean.trimStart().startsWith('//')) continue;
    const parts = clean.split('|');
    if (parts.length !== 3) throw new Error(`bad line: ${clean.slice(0, 40)}`);
    ayahs.push({ surah: Number(parts[0]), ayah: Number(parts[1]), text: parts[2] });
  }
  return ayahs;
}

function validate(ayahs, surahs) {
  const errors = [];
  if (surahs.length !== 114) errors.push(`expected 114 suras in metadata, got ${surahs.length}`);
  if (ayahs.length !== 6236) errors.push(`expected 6236 ayahs, got ${ayahs.length}`);

  for (const sura of surahs) {
    const own = ayahs.filter((a) => a.surah === sura.index);
    if (own.length !== sura.ayahCount) {
      errors.push(`surah ${sura.index}: metadata says ${sura.ayahCount}, text has ${own.length}`);
    }
    own.forEach((a, i) => {
      if (a.ayah !== i + 1) errors.push(`surah ${sura.index}: ayah order broken at ${a.ayah}`);
      if (!a.text.length) errors.push(`surah ${sura.index}:${a.ayah} empty`);
    });
  }

  // every ayah must belong to a known surah
  const known = new Set(surahs.map((s) => s.index));
  for (const a of ayahs) if (!known.has(a.surah)) errors.push(`unknown surah ${a.surah}`);

  return errors;
}

const textBuf = await ensure(SRC.text, path.join(CONTENT, 'quran-uthmani.txt'));
const metaBuf = await ensure(SRC.meta, path.join(CONTENT, 'quran-data.js'));

const ayahs = parseAyahLines(textBuf.toString('utf8'));
const surahs = parseSuraTable(metaBuf.toString('utf8'));
const errors = validate(ayahs, surahs);
if (errors.length) {
  console.error(`validation failed (${errors.length}):`);
  for (const e of errors.slice(0, 20)) console.error(`  - ${e}`);
  process.exit(1);
}

const sha256 = crypto.createHash('sha256').update(textBuf).digest('hex');

const payload = {
  meta: {
    textSource: 'Tanzil Project — Uthmani, text-2 (aya numbers inline)',
    textUrl: SRC.text,
    license: 'Creative Commons Attribution 3.0 — verbatim copies only, no changes; credit Tanzil and link tanzil.net',
    downloadedAt: new Date().toISOString(),
    surahCount: surahs.length,
    ayahCount: ayahs.length,
    sha256,
  },
  surahs: surahs.map((s) => ({
    n: s.index,
    name: s.nameArabic,
    nameLatin: s.nameLatin,
    nameEnglish: s.nameEnglish,
    type: s.revelationType,
    ayahCount: s.ayahCount,
  })),
  ayahs,
};

await fs.writeFile(path.join(CONTENT, 'quran-uthmani.json'), JSON.stringify(payload));
await fs.writeFile(
  path.join(CONTENT, 'checksums.json'),
  JSON.stringify({ 'quran-uthmani.txt': sha256, 'quran-uthmani.json': 'generated' }, null, 2) + '\n'
);

console.log(`ok: ${surahs.length} suras, ${ayahs.length} ayahs`);
console.log(`sha256(text) = ${sha256}`);
