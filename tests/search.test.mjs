// Exercises the search index with the queries a reader actually types: no diacritics,
// plain alef instead of alef wasla, ta marbuta typed as ha, and so on.

import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { normalizeArabic, skeletonArabic } from '../core/normalize-arabic.mjs';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const db = new DatabaseSync(path.join(ROOT, 'content', 'tilawa.db'), { readOnly: true });

const run = (column, term, limit) =>
  db
    .prepare(
      `SELECT a.surah, a.ayah, a.text, s.name
       FROM ayahs_fts f
       JOIN ayahs a ON a.surah = f.surah AND a.ayah = f.ayah
       JOIN surahs s ON s.n = a.surah
       WHERE ayahs_fts MATCH ?
       ORDER BY bm25(ayahs_fts)
       LIMIT ?`
    )
    .all(`${column}:"${term}"`, limit);

// exact normalised match first; only if it finds nothing, fall back to the vowel-less form
const search = (q, limit = 5) => {
  const exact = run('text_search', normalizeArabic(q), limit);
  if (exact.length) return exact;
  return run('text_skeleton', skeletonArabic(q), limit);
};

const cases = [
  { q: 'الرحمن', min: 5, expectSurah: 1 },
  { q: 'الله', min: 10 },
  { q: 'مريم', min: 5 },
  { q: 'الصلاة', min: 5 },
  { q: 'ٱلْحَمْدُ لِلَّهِ', min: 1, expectSurah: 1, note: 'typed with diacritics' },
  { q: 'إبراهيم', min: 3 },
  { q: 'الكتاب', min: 5 },
];

let failed = 0;
for (const c of cases) {
  const rows = search(c.q, 5);
  const ok = rows.length >= Math.min(c.min, 5) && (!c.expectSurah || rows.some((r) => r.surah === c.expectSurah));
  if (!ok) failed++;
  const first = rows[0];
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} «${c.q}» → ${rows.length} rows` +
      (first ? ` · أولها ${first.name} ${first.surah}:${first.ayah}` : '') +
      (c.note ? ` (${c.note})` : '')
  );
}

// the display text must still carry its diacritics
const sample = db.prepare('SELECT text FROM ayahs WHERE surah = 1 AND ayah = 2').get();
const hasMarks = /[\u064B-\u0652]/.test(sample.text);
console.log(`${hasMarks ? 'ok  ' : 'FAIL'} النص المعروض لسه فيه التشكيل: ${sample.text}`);
if (!hasMarks) failed++;

db.close();
if (failed) {
  console.error(`\n${failed} failing case(s)`);
  process.exit(1);
}
console.log('\nsearch ok');
