#!/usr/bin/env node
// Re-checks the committed dataset and writes content/timings/report.md.
// Hard failures (text dataset broken) exit 1. Recitation gaps are reported, not fatal:
// they come from the upstream API and the app has to handle them.

import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const CONTENT = path.join(ROOT, 'content');
const TIMINGS = path.join(CONTENT, 'timings');

const data = JSON.parse(await fs.readFile(path.join(CONTENT, 'quran-uthmani.json'), 'utf8'));
const raw = await fs.readFile(path.join(CONTENT, 'quran-uthmani.txt'));
const sha = crypto.createHash('sha256').update(raw).digest('hex');

const failures = [];
if (sha !== data.meta.sha256) failures.push(`text sha256 mismatch: file ${sha} vs dataset ${data.meta.sha256}`);
if (data.surahs.length !== 114) failures.push(`surah count ${data.surahs.length}`);
if (data.ayahs.length !== 6236) failures.push(`ayah count ${data.ayahs.length}`);

for (const surah of data.surahs) {
  const count = data.ayahs.filter((a) => a.surah === surah.n).length;
  if (count !== surah.ayahCount) failures.push(`surah ${surah.n}: ${count}/${surah.ayahCount}`);
}

const reciterFiles = (await fs.readdir(TIMINGS).catch(() => [])).filter((f) => f.endsWith('.json'));
const lines = [
  '# Recitation timings — coverage report',
  '',
  `Generated ${new Date().toISOString()} by \`tools/verify-content.mjs\`.`,
  '',
  '| Reciter | Surahs complete | Gaps |',
  '|---|---|---|',
];
const details = [];

for (const file of reciterFiles) {
  const rec = JSON.parse(await fs.readFile(path.join(TIMINGS, file), 'utf8'));
  const surahs = Object.entries(rec.surahs);
  const gaps = surahs.filter(([, v]) => !v.complete);
  lines.push(`| ${rec.reciter} | ${surahs.length - gaps.length}/${surahs.length} | ${gaps.length} |`);
  for (const [n, v] of gaps) {
    details.push(`- **${rec.reciter}** · surah ${n}: ${v.error ?? (v.problems ?? []).join(', ')}`);
  }
}

if (details.length) {
  lines.push('', '## Known upstream gaps', '', ...details, '');
}

await fs.writeFile(path.join(TIMINGS, 'report.md'), lines.join('\n') + '\n');

console.log(lines.join('\n'));
if (failures.length) {
  console.error(`\nFAILED (${failures.length}):`);
  for (const f of failures.slice(0, 20)) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('\ncontent ok');
