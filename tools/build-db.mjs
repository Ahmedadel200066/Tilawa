#!/usr/bin/env node
// Builds content/tilawa.db from the verified dataset. Run tools/verify-content.mjs first.

import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { normalizeArabic, skeletonArabic } from '../core/normalize-arabic.mjs';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const CONTENT = path.join(ROOT, 'content');
const DB_PATH = path.join(CONTENT, 'tilawa.db');

const data = JSON.parse(await fs.readFile(path.join(CONTENT, 'quran-uthmani.json'), 'utf8'));
const schema = await fs.readFile(path.join(ROOT, 'db', 'schema.sql'), 'utf8');

await fs.rm(DB_PATH, { force: true });
const db = new DatabaseSync(DB_PATH);
db.exec(schema);

const insSurah = db.prepare('INSERT INTO surahs (n, name, name_latin, name_english, type, ayah_count) VALUES (?, ?, ?, ?, ?, ?)');
const insAyah = db.prepare('INSERT INTO ayahs (surah, ayah, text, text_search, text_skeleton) VALUES (?, ?, ?, ?, ?)');
const insFts = db.prepare('INSERT INTO ayahs_fts (text_search, text_skeleton, surah, ayah) VALUES (?, ?, ?, ?)');
const insMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');

db.exec('BEGIN');
for (const s of data.surahs) insSurah.run(s.n, s.name, s.nameLatin, s.nameEnglish, s.type, s.ayahCount);
for (const a of data.ayahs) {
  const exact = normalizeArabic(a.text);
  const skeleton = skeletonArabic(a.text);
  insAyah.run(a.surah, a.ayah, a.text, exact, skeleton);
  insFts.run(exact, skeleton, a.surah, a.ayah);
}
insMeta.run('text_sha256', data.meta.sha256);
insMeta.run('text_source', data.meta.textSource);
insMeta.run('built_at', new Date().toISOString());
db.exec('COMMIT');

const count = (t) => db.prepare(`SELECT count(*) AS c FROM ${t}`).get().c;
const size = (await fs.stat(DB_PATH)).size;
console.log(`tilawa.db: ${count('surahs')} surahs, ${count('ayahs')} ayahs, ${count('ayahs_fts')} indexed, ${(size / 1024 / 1024).toFixed(1)} MB`);
db.close();
