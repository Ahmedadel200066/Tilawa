// Offline prayer times. No network, no dependencies.
// Egyptian General Authority of Survey parameters:
//   Fajr 19.5°, Isha 17.5°, sunrise/maghrib at 0.845° below the horizon,
//   Dhuhr at solar transit, Asr at one shadow length (Shafi'i), no safety margins.

const DEG = Math.PI / 180;
const sin = (d) => Math.sin(d * DEG);
const cos = (d) => Math.cos(d * DEG);
const tan = (d) => Math.tan(d * DEG);
const asin = (x) => Math.asin(x) / DEG;
const acos = (x) => Math.acos(x) / DEG;
const atan2 = (y, x) => Math.atan2(y, x) / DEG;

export const METHODS = {
  egypt: { fajr: 19.5, isha: 17.5, horizon: 0.845, asrShadow: 1 },
};

function julianDay(year, month, day) {
  if (month <= 2) {
    year -= 1;
    month += 12;
  }
  const A = Math.floor(year / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;
}

// Sun declination and equation of time (Meeus, low precision).
function sunPosition(jd) {
  const d = jd - 2451545.0;
  const g = (357.529 + 0.98560028 * d) % 360;
  const q = (280.459 + 0.98564736 * d) % 360;
  const L = (q + 1.915 * sin(g) + 0.02 * sin(2 * g)) % 360;
  const e = 23.439 - 0.00000036 * d;
  const declination = asin(sin(e) * sin(L));
  const RA = atan2(cos(e) * sin(L), cos(L)) / 15;
  const eqTime = q / 15 - ((RA + 24) % 24);
  return { declination, eqTime };
}

// Hour angle (in hours) for a given altitude.
function hourAngle(altitude, lat, declination) {
  const c = (sin(altitude) - sin(lat) * sin(declination)) / (cos(lat) * cos(declination));
  if (c > 1 || c < -1) return null; // sun never reaches this altitude that day
  return acos(c) / 15;
}

function asrAltitude(lat, declination, shadow) {
  return atan2(1, shadow + tan(Math.abs(lat - declination)));
}

const round = (minutes) => Math.round(minutes);

export function prayerTimes({ date, lat, lng, timezoneOffsetHours, method = 'egypt' }) {
  const m = METHODS[method];
  if (!m) throw new Error(`unknown method ${method}`);

  const [year, month, day] = date.split('-').map(Number);
  const jd = julianDay(year, month, day) - lng / (15 * 24);
  const { declination, eqTime } = sunPosition(jd);

  const dhuhr = 12 + timezoneOffsetHours - lng / 15 - eqTime;

  const sunriseHA = hourAngle(-m.horizon, lat, declination);
  const fajrHA = hourAngle(-m.fajr, lat, declination);
  const ishaHA = hourAngle(-m.isha, lat, declination);
  const asrHA = hourAngle(asrAltitude(lat, declination, m.asrShadow), lat, declination);

  const t = (hours) => (hours == null ? null : round((dhuhr + hours) * 60));
  const before = (hours) => (hours == null ? null : round((dhuhr - hours) * 60));

  return {
    fajr: before(fajrHA),
    sunrise: before(sunriseHA),
    dhuhr: round(dhuhr * 60),
    asr: t(asrHA),
    maghrib: t(sunriseHA),
    isha: t(ishaHA),
  };
}

export const format = (minutes) => {
  if (minutes == null) return '—';
  const h = Math.floor(minutes / 60) % 24;
  const mm = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};
