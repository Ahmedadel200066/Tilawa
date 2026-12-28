// Compares the offline engine with the Egyptian authority's printed table.
// Reference: mihrab-api.elghamri.se (authority=egypt), which reproduces the printed
// timetable minute for minute. Run: node tests/prayer-times.test.mjs

import { prayerTimes, format } from '../core/prayer-times.mjs';

const CITIES = [
  { name: 'القاهرة', lat: 30.0444, lng: 31.2357 },
  { name: 'الإسكندرية', lat: 31.2001, lng: 29.9187 },
  { name: 'أسوان', lat: 24.0889, lng: 32.8998 },
];
const DATES = ['2026-12-28', '2026-06-21', '2026-03-15'];
const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const TOLERANCE = 2; // minutes

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

let worst = 0;
let rows = 0;
let failures = 0;

for (const city of CITIES) {
  for (const date of DATES) {
    const url = `https://mihrab-api.elghamri.se/v1/times?authority=egypt&lat=${city.lat}&lng=${city.lng}&date=${date}`;
    const res = await fetch(url);
    if (!res.ok) {
      console.error(`reference failed for ${city.name} ${date}: ${res.status}`);
      failures++;
      continue;
    }
    const ref = await res.json();
    const offset = ref.clock.offsetMinutes / 60;
    const mine = prayerTimes({ date, lat: city.lat, lng: city.lng, timezoneOffsetHours: offset });

    const parts = [];
    for (const p of PRAYERS) {
      const want = toMinutes(ref.times[p].printed);
      const got = mine[p];
      const delta = got == null ? 999 : got - want;
      worst = Math.max(worst, Math.abs(delta));
      rows++;
      if (Math.abs(delta) > TOLERANCE) failures++;
      parts.push(`${p} ${format(got)}/${ref.times[p].printed}${delta === 0 ? '' : ` (${delta > 0 ? '+' : ''}${delta})`}`);
    }
    console.log(`${city.name} ${date}: ${parts.join('  ')}`);
  }
}

console.log(`\n${rows} prayer times compared · worst delta ${worst} min · ${failures} outside ±${TOLERANCE} min`);
if (failures) {
  console.error('FAILED');
  process.exit(1);
}
console.log('ok');
