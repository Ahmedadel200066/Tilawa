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
const AR_DIGITS = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/* ---------- theme ---------- */
const applyTheme = (t) => {
  document.documentElement.dataset.theme = t;
  localStorage.setItem('theme', t);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t === 'dark' ? '#05130e' : '#ffffff';
};
applyTheme(localStorage.getItem('theme') || 'light');
$('#theme').onclick = () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

/* ---------- tabs ---------- */
document.querySelectorAll('.tabs button').forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + b.dataset.view));
  };
});

const RECITERS = [
  { id: 'mahmoud-husary', name: 'محمود خليل الحصري' },
  { id: 'mishary-alafasy', name: 'مشاري راشد العفاسي' },
  { id: 'abdulbasit-abdulsamad', name: 'عبدالباسط عبدالصمد' },
];
const BASES = {
  'mahmoud-husary': 'https://server13.mp3quran.net/husr/',
  'mishary-alafasy': 'https://server8.mp3quran.net/afs/',
  'abdulbasit-abdulsamad': 'https://server7.mp3quran.net/basit/',
};

/* ---------- data ---------- */
async function loadData() {
  const q = await fetch('data/quran.json').then((r) => r.json());
  state.quran = q;
  renderSurahList('');
  $('#data-info').textContent = `${q.meta.surahCount} سورة · ${q.meta.ayahCount} آية · بصمة ${q.meta.sha256.slice(0, 12)}…`;
  $('#reciter').innerHTML = RECITERS.map((r) => `<option value="${r.id}">${r.name}</option>`).join('');
  $('#reciter').value = state.reciter;
  $('#reciter').onchange = () => {
    state.reciter = $('#reciter').value;
    localStorage.setItem('reciter', state.reciter);
    loadTimings();
  };
  await loadTimings();
  openSurah(state.surah);
}

function renderSurahList(filter) {
  const f = norm(filter || '');
  const rows = state.quran.surahs.filter((s) => !f || norm(s.name).includes(f) || String(s.n) === f);
  $('#surah-list').innerHTML = rows.map((s) =>
    `<button data-n="${s.n}" class="${s.n === state.surah ? 'on' : ''}">
       <span class="num">${AR_DIGITS(s.n)}</span>
       <span class="nm">${s.name}</span>
       <span class="ct">${AR_DIGITS(s.ayahCount)}</span>
     </button>`).join('');
  $('#surah-list').querySelectorAll('button').forEach((b) => { b.onclick = () => openSurah(Number(b.dataset.n)); });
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
  $('#surah-title').textContent = s.name;
  $('#surah-chips').innerHTML =
    `<span>سورة ${AR_DIGITS(s.n)}</span><span>${s.type === 'Meccan' ? 'مكية' : 'مدنية'}</span><span>${AR_DIGITS(s.ayahCount)} آية</span>`;
  document.querySelectorAll('#surah-list button').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === n));
  const ayahs = state.quran.ayahs.filter((a) => a.surah === n);
  $('#ayahs').innerHTML = ayahs.map((a) =>
    `<div class="ayah" id="a${a.ayah}">${a.text}<span class="n">${AR_DIGITS(a.ayah)}</span></div>`).join('');
  $('#now').textContent = s.name;
  stop();
}

const audio = $('#audio') || new Audio();
audio.preload = 'none';
let raf = 0;

const audioUrl = (surah) => BASES[state.reciter] + String(surah).padStart(3, '0') + '.mp3';
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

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
  if (audio.paused) return;
  highlight(audio.currentTime * 1000);
  $('#time').textContent = fmtTime(audio.currentTime);
  const d = audio.duration || 0;
  $('#bar').style.width = d ? `${(audio.currentTime / d) * 100}%` : '0%';
  raf = requestAnimationFrame(tick);
}

function play() {
  if (state.offline) { alert('وضع أوفلاين شغال: الصوت محتاج نت.'); return; }
  if (!audio.src) audio.src = audioUrl(state.surah);
  audio.play().then(() => {
    state.playing = true;
    $('#play').innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>';
    cancelAnimationFrame(raf); tick();
  }).catch(() => alert('مش قادر يشغّل الصوت. اتأكد من الاتصال.'));
}

function stop() {
  audio.pause();
  state.playing = false;
  $('#play').innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
  $('#bar').style.width = '0%';
  cancelAnimationFrame(raf);
  document.querySelectorAll('.ayah.on').forEach((el) => el.classList.remove('on'));
}
$('#play').onclick = () => (state.playing ? stop() : play());
audio.onended = () => stop();

$('#surah-filter').oninput = (e) => renderSurahList(e.target.value);

/* ---------- search ---------- */
function markTokens(text, q) {
  const nq = norm(q);
  const sk = skeleton(q);
  return text.split(' ').map((w) => {
    const nw = norm(w);
    const hit = nw.includes(nq) || skeleton(w).includes(sk);
    return hit ? `<mark>${w}</mark>` : w;
  }).join(' ');
}

const input = $('#q');
input.oninput = () => {
  const q = input.value.trim();
  if (q.length < 2) { $('#results').innerHTML = ''; $('#qcount').textContent = ''; return; }
  const exact = norm(q), skel = skeleton(q);
  let hits = state.quran.ayahs.filter((a) => norm(a.text).includes(exact));
  if (!hits.length) hits = state.quran.ayahs.filter((a) => skeleton(a.text).includes(skel));
  $('#qcount').textContent = `${AR_DIGITS(hits.length)} نتيجة`;
  $('#results').innerHTML = hits.slice(0, 60).map((a) => {
    const s = state.quran.surahs.find((x) => x.n === a.surah);
    return `<div class="hit" data-s="${a.surah}" data-a="${a.ayah}">
      <div class="where"><span class="chip">${s.name}</span><span>آية ${AR_DIGITS(a.ayah)}</span></div>
      <div class="txt">${markTokens(a.text, q)}</div></div>`;
  }).join('');
  $('#results').querySelectorAll('.hit').forEach((el) => {
    el.onclick = () => {
      openSurah(Number(el.dataset.s));
      document.querySelector('.tabs button[data-view="read"]').click();
      setTimeout(() => document.getElementById('a' + el.dataset.a)?.scrollIntoView({ block: 'center' }), 60);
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

  $('#prayer-date').textContent = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long', day: 'numeric', month: 'long', calendar: 'islamic-umalqura',
  }).format(now) + ' هـ · ' + new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(now);

  if (upcoming) {
    $('#nextcard').innerHTML =
      `<div><div class="lbl">الصلاة الجاية · ${city.name}</div><div class="big">${LABELS[upcoming]} · ${format(t[upcoming])}</div></div>
       <div class="cd"><b>${Math.floor(t[upcoming] - nowMin)}</b>دقيقة</div>`;
  } else {
    const tomorrow = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);
    const tt = prayerTimes({ date: tomorrow, lat: city.lat, lng: city.lng, timezoneOffsetHours: tz });
    const mins = 24 * 60 - nowMin + tt.fajr;
    $('#nextcard').innerHTML =
      `<div><div class="lbl">الصلاة الجاية · ${city.name}</div><div class="big">الفجر · ${format(tt.fajr)}</div></div>
       <div class="cd"><b>${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}</b>ساعة</div>`;
  }

  $('#times').innerHTML = Object.keys(LABELS).map((k) =>
    `<div class="t ${k === upcoming ? 'next' : ''}"><span class="nm">${LABELS[k]}</span><span class="vl">${format(t[k])}</span></div>`).join('');
}
$('#city').innerHTML = CITIES.map((c, i) => `<option value="${i}">${c.name}</option>`).join('');
$('#city').onchange = renderPrayer;
setInterval(renderPrayer, 60000);

/* ---------- settings ---------- */
$('#offline').checked = state.offline;
$('#offline').onchange = (e) => {
  state.offline = e.target.checked;
  localStorage.setItem('offline', state.offline ? '1' : '0');
};

/* ---------- deep links for testing: ?view=search&q=...&theme=dark ---------- */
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
