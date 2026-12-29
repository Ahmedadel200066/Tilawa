import { prayerTimes, format } from './prayer-times.js';

const $ = (s) => document.querySelector(s);
const state = {
  quran: null,
  timings: null,
  reciter: localStorage.getItem('reciter') || 'mahmoud-husary',
  surah: Number(localStorage.getItem('surah') || 1),
  playing: false,
  offline: localStorage.getItem('offline') === '1',
};

/* ---------- Arabic normalisation (search only) ---------- */
const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\uFEFF]/g;
const norm = (s) => s.replace(MARKS, '').replace(/\u0640/g, '')
  .replace(/[\u0622\u0623\u0625\u0671-\u0673]/g, '\u0627')
  .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
  .replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u064A')
  .replace(/[\u200C-\u200F\u202A-\u202E]/g, '').replace(/\s+/g, ' ').trim();
const skeleton = (s) => norm(s).replace(/[\u0627\u0648\u064A]/g, '').replace(/\s+/g, ' ').trim();

/* ---------- theme ---------- */
const applyTheme = (t) => { document.documentElement.dataset.theme = t; localStorage.setItem('theme', t); };
applyTheme(localStorage.getItem('theme') || 'light');
$('#theme').onclick = () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

/* ---------- tabs ---------- */
document.querySelectorAll('.tabs button').forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + b.dataset.view));
  };
});

/* ---------- data ---------- */
const RECITERS = [
  { id: 'mahmoud-husary', name: 'محمود خليل الحصري' },
  { id: 'mishary-alafasy', name: 'مشاري راشد العفاسي' },
  { id: 'abdulbasit-abdulsamad', name: 'عبدالباسط عبدالصمد' },
];

async function loadData() {
  const q = await fetch('data/quran.json').then((r) => r.json());
  state.quran = q;
  const list = $('#surah-list');
  list.innerHTML = q.surahs.map((s) =>
    `<button data-n="${s.n}"><span>${s.n}. ${s.name}</span><small>${s.ayahCount}</small></button>`).join('');
  list.querySelectorAll('button').forEach((b) => { b.onclick = () => openSurah(Number(b.dataset.n)); });
  $('#data-info').textContent = `${q.meta.surahCount} سورة · ${q.meta.ayahCount} آية · بصمة ${q.meta.sha256.slice(0, 12)}…`;
  $('#reciter').innerHTML = RECITERS.map((r) => `<option value="${r.id}">${r.name}</option>`).join('');
  $('#reciter').value = state.reciter;
  $('#reciter').onchange = () => { state.reciter = $('#reciter').value; localStorage.setItem('reciter', state.reciter); loadTimings(); };
  await loadTimings();
  openSurah(state.surah);
}

async function loadTimings() {
  try {
    state.timings = await fetch(`data/timings/${state.reciter}.json`).then((r) => r.json());
  } catch { state.timings = null; }
}

/* ---------- reader ---------- */
function openSurah(n) {
  state.surah = n;
  localStorage.setItem('surah', String(n));
  const s = state.quran.surahs.find((x) => x.n === n);
  $('#surah-title').textContent = `${s.name} · ${s.ayahCount} آية`;
  document.querySelectorAll('#surah-list button').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === n));
  const ayahs = state.quran.ayahs.filter((a) => a.surah === n);
  $('#ayahs').innerHTML = ayahs.map((a) =>
    `<div class="ayah" id="a${a.ayah}">${a.text}<span class="n">${a.ayah}</span></div>`).join('');
  $('#now').textContent = s.name;
  stop();
}

function audioUrl(surah) {
  const pad = (x) => String(x).padStart(3, '0');
  const bases = {
    'mahmoud-husary': 'https://server13.mp3quran.net/husr/',
    'mishary-alafasy': 'https://server8.mp3quran.net/afs/',
    'abdulbasit-abdulsamad': 'https://server7.mp3quran.net/basit/',
  };
  return bases[state.reciter] + pad(surah) + '.mp3';
}

const audio = $('#audio');
let raf = 0;

function highlight(ms) {
  const t = state.timings?.surahs?.[state.surah];
  if (!t?.ayahs) return;
  const hit = t.ayahs.find(([, s, e]) => ms >= s && ms < e);
  document.querySelectorAll('.ayah.on').forEach((el) => el.classList.remove('on'));
  if (hit) {
    const el = document.getElementById('a' + hit[0]);
    if (el) { el.classList.add('on'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }
}

function tick() {
  if (!audio.paused) {
    highlight(audio.currentTime * 1000);
    $('#time').textContent = fmtTime(audio.currentTime);
    raf = requestAnimationFrame(tick);
  }
}
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function play() {
  if (state.offline) { alert('وضع أوفلاين شغال: الصوت محتاج نت.'); return; }
  if (!audio.src) audio.src = audioUrl(state.surah);
  audio.play().then(() => { state.playing = true; $('#play').textContent = '⏸'; cancelAnimationFrame(raf); tick(); })
    .catch(() => alert('مش قادر يشغّل الصوت. اتأكد من الاتصال.'));
}
function stop() {
  audio.pause(); state.playing = false; $('#play').textContent = '▶'; cancelAnimationFrame(raf);
  document.querySelectorAll('.ayah.on').forEach((el) => el.classList.remove('on'));
}
$('#play').onclick = () => (state.playing ? stop() : play());
audio.onended = () => stop();

/* ---------- search ---------- */
const input = $('#q');
input.oninput = () => {
  const q = input.value.trim();
  if (q.length < 2) { $('#results').innerHTML = ''; $('#qcount').textContent = ''; return; }
  const exact = norm(q), skel = skeleton(q);
  let hits = state.quran.ayahs.filter((a) => norm(a.text).includes(exact));
  if (!hits.length) hits = state.quran.ayahs.filter((a) => skeleton(a.text).includes(skel));
  $('#qcount').textContent = `${hits.length} نتيجة`;
  $('#results').innerHTML = hits.slice(0, 60).map((a) => {
    const s = state.quran.surahs.find((x) => x.n === a.surah);
    return `<div class="hit" data-s="${a.surah}" data-a="${a.ayah}">
      <div class="where">${s.name} · آية ${a.ayah}</div>
      <div class="txt">${a.text}</div></div>`;
  }).join('');
  $('#results').querySelectorAll('.hit').forEach((el) => {
    el.onclick = () => {
      openSurah(Number(el.dataset.s));
      document.querySelector('.tabs button[data-view="read"]').click();
      setTimeout(() => document.getElementById('a' + el.dataset.a)?.scrollIntoView({ block: 'center' }), 50);
    };
  });
};

/* ---------- prayer times ---------- */
const CITIES = [
  { name: 'القاهرة', lat: 30.0444, lng: 31.2357 },
  { name: 'الجيزة', lat: 30.0131, lng: 31.2089 },
  { name: 'الإسكندرية', lat: 31.2001, lng: 29.9187 },
  { name: 'أسوان', lat: 24.0889, lng: 32.8998 },
];
const LABELS = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };

function renderPrayer() {
  const city = CITIES[Number($('#city').value || 0)];
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  const tz = -now.getTimezoneOffset() / 60;
  const t = prayerTimes({ date, lat: city.lat, lng: city.lng, timezoneOffsetHours: tz });
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const upcoming = Object.keys(LABELS).filter((k) => t[k] != null && t[k] > nowMin).sort((a, b) => t[a] - t[b])[0];
  $('#times').innerHTML = Object.keys(LABELS).map((k) =>
    `<div class="t ${k === upcoming ? 'next' : ''}">${LABELS[k]}<b>${format(t[k])}</b></div>`).join('');
  $('#next').textContent = upcoming
    ? `الصلاة الجاية: ${LABELS[upcoming]} بعد ${Math.floor(t[upcoming] - nowMin)} دقيقة`
    : 'خلص وقت صلوات النهارده';
}
$('#city').innerHTML = CITIES.map((c, i) => `<option value="${i}">${c.name}</option>`).join('');
$('#city').onchange = renderPrayer;

/* ---------- settings ---------- */
$('#offline').checked = state.offline;
$('#offline').onchange = (e) => {
  state.offline = e.target.checked;
  localStorage.setItem('offline', state.offline ? '1' : '0');
};

/* deep links for screenshots and quick testing: ?view=search&q=...&theme=dark */
const params = new URLSearchParams(location.search);
if (params.get('theme')) applyTheme(params.get('theme'));

loadData().then(() => {
  renderPrayer();
  const v = params.get('view');
  if (v) document.querySelector(`.tabs button[data-view="${v}"]`)?.click();
  const q = params.get('q');
  if (q) { input.value = q; input.dispatchEvent(new Event('input')); }
  const surah = params.get('surah');
  if (surah) openSurah(Number(surah));
});
