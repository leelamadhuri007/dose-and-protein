'use strict';

/* =========================================================
   Dose & Protein: a private GLP-1 tracker.
   All data lives in this browser's localStorage. No server.
   ========================================================= */

const STORE = 'dp_v1';
const SITES = ['Abdomen L', 'Abdomen R', 'Thigh L', 'Thigh R', 'Arm L', 'Arm R'];
const SYMPTOMS = [['nausea', 'Nausea'], ['fatigue', 'Fatigue'], ['appetite', 'Low appetite'], ['constipation', 'Constipation'], ['reflux', 'Heartburn']];
const LEVELS = ['None', 'Mild', 'Moderate', 'Strong', 'Severe'];
const MEDS = {
  semaglutide: 'Semaglutide (Ozempic, Wegovy)',
  tirzepatide: 'Tirzepatide (Mounjaro, Zepbound)',
  other: 'Another GLP-1 medication',
};
const TITLES = { today: 'Today', doses: 'Doses', trends: 'Trends', report: 'Report', settings: 'Settings' };

/* ---------- Storage ---------- */
function defaults() {
  return {
    v: 1,
    settings: {
      onboarded: false, med: 'semaglutide', medOther: '', interval: 7, dose: 0.25,
      proteinGoal: 100, waterGoal: 8, unit: 'lb', goalWeight: null, hideInstallTip: false,
    },
    doses: [],   // {id, t, date:'YYYY-MM-DD', mg, site, note}
    days: {},    // 'YYYY-MM-DD': {protein, water, sym:{key:0-4}, note}
    weights: [], // {date, value}
  };
}
function normalize(d) {
  const b = defaults();
  return {
    ...b, ...d,
    settings: { ...b.settings, ...(d.settings || {}) },
    doses: Array.isArray(d.doses) ? d.doses : [],
    weights: Array.isArray(d.weights) ? d.weights : [],
    days: d.days && typeof d.days === 'object' ? d.days : {},
  };
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE));
    if (d && d.settings) return normalize(d);
  } catch (e) { /* fall through */ }
  return defaults();
}
let db = load();
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(db)); }
  catch (e) { toast('Could not save. Storage may be full or blocked.'); }
}

/* ---------- Helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const daysBetween = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
const fmt = (k, o = { month: 'short', day: 'numeric' }) => parseKey(k).toLocaleDateString(undefined, o);
const today = () => dkey();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const r1 = n => Math.round(n * 10) / 10;
const mg = n => `${+n} mg`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const lastNDays = n => Array.from({ length: n }, (_, i) => dkey(addDays(new Date(), i - n + 1)));
const emptyDay = () => ({ protein: 0, water: 0, sym: {}, note: '' });
const peek = k => db.days[k] || emptyDay();
const touch = k => (db.days[k] ||= emptyDay());
const hasData = d => !!d && (d.protein > 0 || d.water > 0 || Object.keys(d.sym || {}).length > 0 || !!(d.note || '').trim());
const dosesDesc = () => [...db.doses].sort((a, b) => b.date.localeCompare(a.date) || b.t - a.t);
const weightsAsc = () => [...db.weights].sort((a, b) => a.date.localeCompare(b.date));
const medName = () => (db.settings.med === 'other' ? (db.settings.medOther.trim() || 'GLP-1') : MEDS[db.settings.med].split(' (')[0]);
const nextSite = s => SITES[(SITES.indexOf(s) + 1) % SITES.length];
const clampNum = (v, lo, hi, fallback) => { const n = +v; return Number.isFinite(n) && n >= lo && n <= hi ? n : fallback; };

function nextDose() {
  const last = dosesDesc()[0];
  if (!last) return null;
  const due = dkey(addDays(parseKey(last.date), db.settings.interval));
  return { last, due, diff: daysBetween(today(), due), site: nextSite(last.site) };
}
function setWeight(date, value) {
  db.weights = db.weights.filter(w => w.date !== date);
  db.weights.push({ date, value: r1(value) });
}
function changeText(x) {
  const u = db.settings.unit;
  if (Math.abs(x) < 0.05) return 'No change';
  return x < 0 ? `Down ${r1(-x)} ${u}` : `Up ${r1(x)} ${u}`;
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2200);
}
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}

/* ---------- Icons ---------- */
const GLASS = '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M3 3h18l-2.5 25a2 2 0 0 1-2 1.8H7.5a2 2 0 0 1-2-1.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path class="w" d="M5.3 12h13.4l-1.6 15.5H6.9z" fill="currentColor"/></svg>';
const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';

/* ---------- Install (PWA) ---------- */
let deferredPrompt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installHelp() {
  if (deferredPrompt) return '<button class="btn small" data-act="install">Install app</button>';
  if (isIOS()) return '<p>In Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</p>';
  return '<p>Open your browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>';
}
function installTip() {
  if (isStandalone() || db.settings.hideInstallTip) return '';
  return `<section class="card tip no-print"><div><p><strong>Put it on your home screen</strong></p>${installHelp()}</div>
    <button class="icon-btn" data-act="hideTip" aria-label="Dismiss tip">✕</button></section>`;
}
function installCard() {
  if (isStandalone()) return '';
  return `<section class="card"><h2>Install on your phone</h2><p class="muted">It works offline and opens like a normal app.</p>${installHelp()}</section>`;
}

/* ---------- Shared bits ---------- */
function medFields(s) {
  return `<label>Medication
      <select name="med" data-change="med">${Object.entries(MEDS).map(([k, v]) => `<option value="${k}" ${s.med === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
    </label>
    <label class="other" ${s.med === 'other' ? '' : 'hidden'}>Medication name
      <input type="text" name="medOther" maxlength="40" value="${esc(s.medOther)}" placeholder="e.g. Liraglutide">
    </label>`;
}
function readPlan(e, s) {
  s.med = MEDS[e.med.value] ? e.med.value : 'semaglutide';
  s.medOther = e.medOther.value.trim().slice(0, 40);
  s.interval = Math.round(clampNum(e.interval.value, 1, 60, 7));
  s.dose = clampNum(e.dose.value, 0, 100, s.dose);
  s.proteinGoal = Math.round(clampNum(e.proteinGoal.value, 10, 400, 100));
  s.waterGoal = Math.round(clampNum(e.waterGoal.value, 1, 20, 8));
}
function ring(val, goal) {
  const r = 52, c = 2 * Math.PI * r, p = Math.min(val / goal, 1);
  return `<svg viewBox="0 0 120 120" class="ring" role="img" aria-label="${val} of ${goal} grams of protein">
    <circle cx="60" cy="60" r="${r}" class="ring-bg"/>
    <circle cx="60" cy="60" r="${r}" class="ring-fg ${val >= goal ? 'done' : ''}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - p)).toFixed(1)}" transform="rotate(-90 60 60)"/>
    <text x="60" y="62" class="ring-val">${val}g</text>
    <text x="60" y="80" class="ring-sub">of ${goal}g</text></svg>`;
}
const stat = (v, l) => `<div class="stat"><strong>${v}</strong><span>${l}</span></div>`;

/* ---------- Views ---------- */
function viewOnboard() {
  const s = db.settings;
  return `<section class="card hero"><p class="eyebrow">Dose &amp; Protein</p>
      <h2>Track your GLP-1 journey, privately.</h2>
      <p>Doses, protein, water, side effects and weight. Everything stays on this phone. No account needed.</p></section>
    <section class="card"><form data-act="onboard" class="stack">
      ${medFields(s)}
      <div class="row">
        <label>Current dose (mg)<input type="number" name="dose" step="0.05" min="0" max="100" inputmode="decimal" value="${s.dose}" required></label>
        <label>Every (days)<input type="number" name="interval" min="1" max="60" inputmode="numeric" value="${s.interval}" required></label>
      </div>
      <label><span>Last dose date <span class="muted">(optional)</span></span><input type="date" name="lastDose" max="${today()}"></label>
      <div class="row">
        <label><span>Weight <span class="muted">(optional)</span></span><input type="number" name="weight" step="0.1" min="20" max="1000" inputmode="decimal"></label>
        <label>Unit<select name="unit"><option value="lb">lb</option><option value="kg">kg</option></select></label>
      </div>
      <div class="row">
        <label>Protein goal (g)<input type="number" name="proteinGoal" min="10" max="400" inputmode="numeric" value="${s.proteinGoal}" required></label>
        <label>Water goal (glasses)<input type="number" name="waterGoal" min="1" max="20" inputmode="numeric" value="${s.waterGoal}" required></label>
      </div>
      <p class="hint">Not sure about your protein goal? Ask your doctor or dietitian. You can change it later.</p>
      <label class="check"><input type="checkbox" name="ok" required> I understand this app is a personal tracker, not medical advice.</label>
      <button class="btn">Start tracking</button>
    </form></section>`;
}

function doseCard(nd) {
  if (!nd) {
    return `<section class="card hero"><p class="eyebrow">Next dose</p><h2>No doses logged yet</h2>
      <p>Log your most recent shot and the countdown starts.</p><a class="btn" href="#doses">Log a dose</a></section>`;
  }
  const { diff, due, last, site } = nd;
  const head = diff > 1 ? `In ${diff} days` : diff === 1 ? 'Tomorrow' : diff === 0 ? 'Due today' : `Overdue by ${plural(-diff, 'day')}`;
  const cls = diff < 0 ? 'late' : diff === 0 ? 'due' : '';
  return `<section class="card hero ${cls}"><p class="eyebrow">Next dose · ${esc(medName())}</p><h2>${head}</h2>
    <p>${fmt(due, { weekday: 'long', month: 'short', day: 'numeric' })} · ${mg(last.mg)} · try <strong>${site}</strong></p>
    ${diff <= 1 ? '<button class="btn" data-act="quickDose">I took it today</button>' : ''}</section>`;
}

function viewToday() {
  const s = db.settings, d = peek(today()), ws = weightsAsc(), lw = ws.at(-1), fw = ws[0];
  const glasses = Math.max(s.waterGoal, d.water);
  return `${doseCard(nextDose())}
    <section class="card">
      <div class="card-head"><h2>Protein</h2><span class="muted">${d.protein >= s.proteinGoal ? 'Goal reached' : `${s.proteinGoal - d.protein}g to go`}</span></div>
      <div class="protein">
        ${ring(d.protein, s.proteinGoal)}
        <div class="quick">
          <div class="chips">${[10, 20, 30].map(n => `<button class="chip" data-act="protein" data-n="${n}">+${n}g</button>`).join('')}</div>
          <form class="inline" data-act="proteinCustom">
            <input type="number" name="g" min="1" max="300" inputmode="numeric" placeholder="Other" aria-label="Protein in grams">
            <button class="btn small">Add</button>
          </form>
          ${d.protein > 0 ? '<button class="link" data-act="protein" data-n="-10">Remove 10g</button>' : ''}
        </div>
      </div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Water</h2><span class="muted">${d.water} of ${s.waterGoal} glasses</span></div>
      <div class="glasses">${Array.from({ length: glasses }, (_, i) => `<button class="glass ${i < d.water ? 'full' : ''}" data-act="water" data-i="${i}" aria-label="Glass ${i + 1}" aria-pressed="${i < d.water}">${GLASS}</button>`).join('')}<button class="glass add" data-act="water" data-i="${glasses}" aria-label="Add a glass beyond your goal">+</button></div>
    </section>
    <section class="card">
      <div class="card-head"><h2>How do you feel?</h2><span class="muted">tap to rate</span></div>
      ${SYMPTOMS.map(([k, label]) => `<div class="sym"><span>${label}</span><div class="seg" role="group" aria-label="${label}">${LEVELS.map((L, i) => `<button data-act="sym" data-k="${k}" data-v="${i}" class="lv${i}" aria-pressed="${d.sym[k] === i}" title="${L}" aria-label="${label}: ${L}">${i}</button>`).join('')}</div></div>`).join('')}
      <p class="legend muted">0 none · 1 mild · 2 moderate · 3 strong · 4 severe</p>
    </section>
    <section class="card">
      <div class="card-head"><h2>Weight</h2><span class="muted">${lw ? `last ${r1(lw.value)} ${s.unit} · ${fmt(lw.date)}` : 'optional'}</span></div>
      <form class="inline" data-act="weight">
        <input type="number" name="w" step="0.1" min="20" max="1000" inputmode="decimal" placeholder="${lw ? r1(lw.value) : 'Today\'s weight'}" aria-label="Weight in ${s.unit}">
        <span class="unit">${s.unit}</span><button class="btn small">Save</button>
      </form>
      ${ws.length > 1 ? `<p class="muted">${changeText(lw.value - fw.value)} since ${fmt(fw.date)}${s.goalWeight ? ` · ${r1(Math.abs(lw.value - s.goalWeight))} ${s.unit} from goal` : ''}</p>` : ''}
    </section>
    <section class="card">
      <h2>Notes for today</h2>
      <textarea data-change="note" rows="2" maxlength="1000" placeholder="Meals, energy, anything to tell your doctor" aria-label="Notes for today">${esc(d.note)}</textarea>
    </section>
    ${installTip()}`;
}

function viewDoses() {
  const s = db.settings, list = dosesDesc(), last = list[0], sug = nextSite(last?.site);
  const rows = list.map((x, i) => {
    const prev = list[i + 1];
    const change = prev && +prev.mg !== +x.mg ? `<span class="tag">${+x.mg > +prev.mg ? 'step up' : 'step down'}</span>` : '';
    return `<li><div><strong>${fmt(x.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</strong>${change}
      <div class="muted">${mg(x.mg)} · ${esc(x.site || 'site not recorded')}${x.note ? ' · ' + esc(x.note) : ''}</div></div>
      <button class="icon-btn" data-act="delDose" data-id="${x.id}" aria-label="Delete dose on ${fmt(x.date)}">${TRASH}</button></li>`;
  }).join('');
  return `<section class="card"><h2>Log a dose</h2>
      <form data-act="addDose" class="stack">
        <div class="row">
          <label>Date<input type="date" name="date" value="${today()}" max="${today()}" required></label>
          <label>Dose (mg)<input type="number" name="mg" step="0.05" min="0" max="100" inputmode="decimal" value="${last ? last.mg : s.dose}" required></label>
        </div>
        <fieldset><legend>Injection site <span class="muted">· suggested: ${sug}</span></legend>
          <div class="sites">${SITES.map(x => `<label class="site"><input type="radio" name="site" value="${x}" ${x === sug ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div>
        </fieldset>
        <label><span>Note <span class="muted">(optional)</span></span><input type="text" name="note" maxlength="200" placeholder="e.g. new pen, felt fine"></label>
        <button class="btn">Save dose</button>
      </form>
    </section>
    <section class="card">
      <div class="card-head"><h2>History</h2><span class="muted">${plural(list.length, 'dose')}</span></div>
      ${list.length ? `<ul class="list">${rows}</ul>` : '<p class="empty">Nothing yet. Your doses will show here.</p>'}
    </section>`;
}

function weightChart() {
  const ws = weightsAsc(), s = db.settings;
  if (ws.length < 2) return '<p class="empty">Log your weight on at least two days to see a trend.</p>';
  const W = 340, H = 190, L = 36, R = 12, T = 18, B = 26;
  const t0 = parseKey(ws[0].date).getTime(), t1 = parseKey(ws.at(-1).date).getTime(), span = Math.max(t1 - t0, 864e5);
  const vals = ws.map(w => w.value);
  const vmin = Math.min(...vals), vmax = Math.max(...vals);
  const p = Math.max((vmax - vmin) * 0.15, 1);
  let lo = vmin - p, hi = vmax + p;
  const showGoal = s.goalWeight && s.goalWeight > lo - (hi - lo) && s.goalWeight < hi + (hi - lo);
  if (showGoal) { lo = Math.min(lo, s.goalWeight - p / 2); hi = Math.max(hi, s.goalWeight + p / 2); }
  const X = t => L + (t - t0) / span * (W - L - R);
  const Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw)), norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(+v.toFixed(1));
  const grid = ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="grid"/><text x="${L - 6}" y="${(Y(v) + 3).toFixed(1)}" class="axis" text-anchor="end">${v}</text>`).join('');
  const asc = [...db.doses].sort((a, b) => a.date.localeCompare(b.date) || a.t - b.t);
  const marks = asc.map((d, i) => {
    if (i === 0 || +d.mg === +asc[i - 1].mg) return '';
    const t = parseKey(d.date).getTime();
    if (t < t0 || t > t1) return '';
    const x = X(t).toFixed(1);
    return `<line x1="${x}" x2="${x}" y1="${T - 4}" y2="${H - B}" class="mark"/><text x="${+x + 3}" y="${T + 4}" class="axis mark-t">${+d.mg} mg</text>`;
  }).join('');
  const goal = showGoal ? `<line x1="${L}" x2="${W - R}" y1="${Y(s.goalWeight).toFixed(1)}" y2="${Y(s.goalWeight).toFixed(1)}" class="goal"/><text x="${W - R}" y="${(Y(s.goalWeight) - 4).toFixed(1)}" class="axis goal-t" text-anchor="end">goal ${r1(s.goalWeight)}</text>` : '';
  const pts = ws.map(w => [X(parseKey(w.date).getTime()), Y(w.value)]);
  const line = pts.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ');
  const area = `${line} L${pts.at(-1)[0].toFixed(1)} ${H - B} L${pts[0][0].toFixed(1)} ${H - B} Z`;
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Weight went from ${r1(ws[0].value)} to ${r1(ws.at(-1).value)} ${s.unit}">
    ${grid}${goal}${marks}<path d="${area}" class="area"/><path d="${line}" class="line"/>
    ${pts.map((q, i) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3" class="dot"><title>${fmt(ws[i].date)}: ${r1(ws[i].value)} ${s.unit}</title></circle>`).join('')}
    <text x="${L}" y="${H - 8}" class="axis">${fmt(ws[0].date)}</text><text x="${W - R}" y="${H - 8}" class="axis" text-anchor="end">${fmt(ws.at(-1).date)}</text></svg>`;
}

function proteinChart() {
  const ks = lastNDays(14), g = db.settings.proteinGoal, vals = ks.map(k => peek(k).protein);
  if (!vals.some(v => v > 0)) return '<p class="empty">Add protein on the Today tab to see your last two weeks.</p>';
  const W = 340, H = 150, L = 6, R = 6, T = 14, B = 22, bw = (W - L - R) / 14, max = Math.max(g, ...vals) * 1.1;
  const Y = v => T + (1 - v / max) * (H - T - B);
  const bars = vals.map((v, i) => `<rect x="${(L + i * bw + 3).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${(H - B - Y(v)).toFixed(1)}" rx="3" class="bar ${v >= g ? 'hit' : ''}"><title>${fmt(ks[i])}: ${v}g</title></rect>`).join('');
  const gy = Y(g).toFixed(1);
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Protein for the last 14 days against a ${g} gram goal">
    ${bars}<line x1="${L}" x2="${W - R}" y1="${gy}" y2="${gy}" class="goal"/>
    <text x="${L}" y="${H - 6}" class="axis">${fmt(ks[0])}</text><text x="${W - R}" y="${H - 6}" class="axis" text-anchor="end">Today</text></svg>
    <p class="legend muted">Dashed line = your ${g}g goal. Dark bars hit it.</p>`;
}

function symGrid() {
  const ks = lastNDays(14);
  if (!ks.some(k => Object.keys(peek(k).sym).length)) return '<p class="empty">Check in on the Today tab to spot patterns after each dose.</p>';
  const doseDays = new Set(db.doses.map(d => d.date));
  const doseRow = `<span class="sl">Dose</span>${ks.map(k => `<i class="c ${doseDays.has(k) ? 'dose' : 'blank'}" title="${fmt(k)}${doseDays.has(k) ? ': dose' : ''}"></i>`).join('')}`;
  const rows = SYMPTOMS.map(([k, label]) => `<span class="sl">${label}</span>${ks.map(day => {
    const v = peek(day).sym[k];
    return `<i class="c ${v === undefined ? '' : 'lv' + v}" title="${fmt(day)}: ${v === undefined ? 'no check-in' : LEVELS[v]}"></i>`;
  }).join('')}`).join('');
  return `<div class="sgrid">${doseRow}${rows}<span></span><div class="sdates"><span>${fmt(ks[0])}</span><span>Today</span></div></div>
    <p class="legend muted">Teal = none. Yellow to red = mild to severe. Outlined = no check-in. Dots mark dose days.</p>`;
}

function viewTrends() {
  const s = db.settings, ws = weightsAsc(), p7 = lastNDays(7).map(k => peek(k).protein), logged = p7.filter(p => p > 0);
  const change = ws.length > 1 ? ws.at(-1).value - ws[0].value : null;
  return `<div class="stats">
      ${stat(change === null ? '–' : `${change > 0 ? '+' : ''}${r1(change)} ${s.unit}`, 'weight change')}
      ${stat(logged.length ? `${Math.round(avg(logged))}g` : '–', 'avg protein, 7 days')}
      ${stat(`${p7.filter(p => p >= s.proteinGoal).length}/7`, 'days at protein goal')}
      ${stat(db.doses.length, 'doses logged')}
    </div>
    <section class="card"><h2>Weight</h2>${weightChart()}${ws.length > 1 ? '<p class="legend muted">Dashed amber lines mark dose changes.</p>' : ''}</section>
    <section class="card"><h2>Protein · last 14 days</h2>${proteinChart()}</section>
    <section class="card"><h2>Side effects · last 14 days</h2>${symGrid()}</section>`;
}

let reportDays = 30;
function viewReport() {
  const s = db.settings, ks = lastNDays(reportDays), start = ks[0], end = ks.at(-1);
  const inRange = d => d >= start && d <= end;
  const doses = dosesDesc().filter(d => inRange(d.date));
  const ws = weightsAsc().filter(w => inRange(w.date));
  const days = ks.map(k => [k, db.days[k]]).filter(([, d]) => hasData(d));
  const pDays = days.filter(([, d]) => d.protein > 0).map(([, d]) => d.protein);
  const wDays = days.filter(([, d]) => d.water > 0).map(([, d]) => d.water);
  const notes = days.filter(([, d]) => (d.note || '').trim());
  const cur = dosesDesc()[0];
  const long = { month: 'short', day: 'numeric', year: 'numeric' };

  const symRows = SYMPTOMS.map(([k, label]) => {
    const v = days.map(([, d]) => d.sym?.[k]).filter(x => x !== undefined);
    if (!v.length) return `<tr><td>${label}</td><td colspan="3" class="muted">no check-ins</td></tr>`;
    return `<tr><td>${label}</td><td>${v.filter(x => x > 0).length} of ${v.length}</td><td>${r1(avg(v))}</td><td>${LEVELS[Math.max(...v)]}</td></tr>`;
  }).join('');

  return `<div class="toolbar no-print">
      <label>Period<select data-change="range">${[30, 60, 90].map(n => `<option value="${n}" ${n === reportDays ? 'selected' : ''}>Last ${n} days</option>`).join('')}</select></label>
      <button class="btn" data-act="print">Print or save PDF</button>
    </div>
    <article class="card report">
      <header><h2>GLP-1 tracking summary</h2>
        <p>${fmt(start, long)} to ${fmt(end, long)} · ${esc(medName())} · current dose ${cur ? mg(cur.mg) : 'not logged'} every ${plural(s.interval, 'day')}</p></header>

      <h3>Doses (${doses.length})</h3>
      ${doses.length ? `<table><thead><tr><th>Date</th><th>Dose</th><th>Site</th><th>Note</th></tr></thead><tbody>
        ${doses.map(d => `<tr><td>${fmt(d.date, long)}</td><td>${mg(d.mg)}</td><td>${esc(d.site || '–')}</td><td>${esc(d.note || '')}</td></tr>`).join('')}</tbody></table>`
        : '<p class="muted">No doses logged in this period.</p>'}

      <h3>Weight</h3>
      ${ws.length ? `<p>${ws.length > 1 ? `${r1(ws[0].value)} ${s.unit} on ${fmt(ws[0].date)} → ${r1(ws.at(-1).value)} ${s.unit} on ${fmt(ws.at(-1).date)}. <strong>${changeText(ws.at(-1).value - ws[0].value)}.</strong>` : `${r1(ws[0].value)} ${s.unit} on ${fmt(ws[0].date)}.`}</p>`
        : '<p class="muted">No weights logged in this period.</p>'}

      <h3>Nutrition</h3>
      <p>Protein: ${pDays.length ? `average <strong>${Math.round(avg(pDays))}g</strong> a day on ${plural(pDays.length, 'logged day')}; goal of ${s.proteinGoal}g reached on ${plural(pDays.filter(p => p >= s.proteinGoal).length, 'day')}.` : 'not logged.'}</p>
      <p>Water: ${wDays.length ? `average <strong>${r1(avg(wDays))}</strong> glasses a day on ${plural(wDays.length, 'logged day')}.` : 'not logged.'}</p>

      <h3>Side effects</h3>
      <table><thead><tr><th>Symptom</th><th>Days felt</th><th>Avg (0–4)</th><th>Worst</th></tr></thead><tbody>${symRows}</tbody></table>

      ${notes.length ? `<h3>Notes</h3><table><tbody>${notes.map(([k, d]) => `<tr><td style="white-space:nowrap">${fmt(k)}</td><td>${esc(d.note)}</td></tr>`).join('')}</tbody></table>` : ''}

      <footer>Self-reported with the Dose &amp; Protein app. Not a medical record.</footer>
    </article>
    <section class="card no-print"><h2>Your data</h2>
      <p class="muted">Everything is stored only on this device. Back it up before clearing your browser or switching phones.</p>
      <div class="btn-row">
        <button class="btn ghost" data-act="csv">Export spreadsheet (CSV)</button>
        <button class="btn ghost" data-act="backup">Back up</button>
        <label class="btn ghost">Restore backup<input type="file" accept="application/json,.json" data-change="restore" hidden></label>
      </div>
    </section>`;
}

function viewSettings() {
  const s = db.settings;
  return `<section class="card"><h2>Your plan</h2>
      <form data-act="saveSettings" class="stack">
        ${medFields(s)}
        <div class="row">
          <label>Usual dose (mg)<input type="number" name="dose" step="0.05" min="0" max="100" inputmode="decimal" value="${s.dose}"></label>
          <label>Every (days)<input type="number" name="interval" min="1" max="60" inputmode="numeric" value="${s.interval}" required></label>
        </div>
        <div class="row">
          <label>Protein goal (g)<input type="number" name="proteinGoal" min="10" max="400" inputmode="numeric" value="${s.proteinGoal}" required></label>
          <label>Water goal (glasses)<input type="number" name="waterGoal" min="1" max="20" inputmode="numeric" value="${s.waterGoal}" required></label>
        </div>
        <div class="row">
          <label>Weight unit<select name="unit">${['lb', 'kg'].map(u => `<option ${s.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
          <label>Goal weight<input type="number" name="goalWeight" step="0.1" min="20" max="1000" inputmode="decimal" value="${s.goalWeight ?? ''}" placeholder="Optional"></label>
        </div>
        <p class="hint">Changing the unit converts your saved weights. Ask your care team which protein goal is right for you.</p>
        <button class="btn">Save changes</button>
      </form>
    </section>
    <section class="card"><h2>Dose reminders</h2>
      <p class="muted">Add a repeating reminder to your phone's calendar. It follows your ${plural(s.interval, 'day')} schedule, starting from your next dose. If you change your schedule, add it again.</p>
      <button class="btn ghost" data-act="ics">Add to calendar</button>
    </section>
    ${installCard()}
    <section class="card"><h2>About</h2>
      <p>Dose &amp; Protein is a personal tracker. It does not give medical advice. Talk to your doctor or pharmacist about your dose, side effects and nutrition.</p>
      <p class="muted">Your data never leaves this device. No account, no ads, no tracking.</p>
    </section>
    <section class="card danger"><h2>Erase everything</h2>
      <p class="muted">Deletes all doses, logs and settings from this device. Back up first from the Report tab.</p>
      <button class="btn warn" data-act="reset">Erase all data</button>
    </section>`;
}

const VIEWS = { today: viewToday, doses: viewDoses, trends: viewTrends, report: viewReport, settings: viewSettings };

/* ---------- Exports ---------- */
function toCSV() {
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const dates = [...new Set([...Object.keys(db.days), ...db.doses.map(d => d.date), ...db.weights.map(w => w.date)])].sort();
  const head = ['date', 'dose_mg', 'site', `weight_${db.settings.unit}`, 'protein_g', 'water_glasses', ...SYMPTOMS.map(([k]) => k), 'note'];
  const lines = dates.map(k => {
    const d = peek(k), ds = db.doses.filter(x => x.date === k), w = db.weights.find(x => x.date === k);
    return [k, ds.map(x => +x.mg).join('; '), ds.map(x => x.site || '').join('; '), w ? w.value : '', d.protein || '', d.water || '',
      ...SYMPTOMS.map(([s]) => d.sym?.[s] ?? ''), d.note || ''].map(q).join(',');
  });
  return [head.join(','), ...lines].join('\r\n');
}
function toICS() {
  const nd = nextDose(), start = nd ? parseKey(nd.due) : new Date();
  const dt = `${start.getFullYear()}${pad(start.getMonth() + 1)}${pad(start.getDate())}T090000`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dose and Protein//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${uid()}@dose-and-protein`, `DTSTAMP:${stamp}`, `DTSTART:${dt}`, 'DURATION:PT15M',
    `RRULE:FREQ=DAILY;INTERVAL=${db.settings.interval}`, `SUMMARY:${medName()} dose day`,
    'DESCRIPTION:Time for your dose. Log it in Dose & Protein.',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Dose day', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

/* ---------- Actions ---------- */
const ACTIONS = {
  onboard(f) {
    const e = f.elements, s = db.settings;
    readPlan(e, s);
    s.unit = e.unit.value === 'kg' ? 'kg' : 'lb';
    if (e.lastDose.value && e.lastDose.value <= today()) {
      db.doses.push({ id: uid(), t: Date.now(), date: e.lastDose.value, mg: s.dose, site: null, note: '' });
    }
    const w = +e.weight.value;
    if (w >= 20 && w <= 1000) setWeight(today(), w);
    s.onboarded = true;
    save();
    if (location.hash !== '#today') location.hash = '#today'; else route();
    toast('All set. Welcome!');
  },
  med(t) { t.form.querySelector('.other').hidden = t.value !== 'other'; },
  protein(b) { const d = touch(today()); d.protein = Math.max(0, d.protein + +b.dataset.n); save(); refresh(); },
  proteinCustom(f) {
    const g = Math.round(+f.elements.g.value);
    if (!(g > 0 && g <= 300)) return toast('Enter grams between 1 and 300');
    touch(today()).protein += g; save(); refresh(); toast(`Added ${g}g protein`);
  },
  water(b) { const i = +b.dataset.i, d = touch(today()); d.water = d.water === i + 1 ? i : i + 1; save(); refresh(); },
  sym(b) {
    const d = touch(today()), k = b.dataset.k, v = +b.dataset.v;
    if (d.sym[k] === v) delete d.sym[k]; else d.sym[k] = v;
    save(); refresh();
  },
  note(t) { touch(today()).note = t.value.slice(0, 1000); save(); toast('Note saved'); },
  weight(f) {
    const v = +f.elements.w.value;
    if (!(v >= 20 && v <= 1000)) return toast('Enter a weight between 20 and 1000');
    setWeight(today(), v); save(); refresh(); toast('Weight saved');
  },
  quickDose() {
    const nd = nextDose();
    if (!nd) return;
    if (db.doses.some(d => d.date === today())) return toast('You already logged a dose today');
    db.doses.push({ id: uid(), t: Date.now(), date: today(), mg: nd.last.mg, site: nd.site, note: '' });
    save(); refresh(); toast(`Logged ${mg(nd.last.mg)} · ${nd.site}`);
  },
  addDose(f) {
    const e = f.elements, date = e.date.value, m = +e.mg.value;
    if (!date || !(m >= 0 && m <= 100)) return toast('Check the date and dose');
    if (date > today()) return toast('That date is in the future');
    db.doses.push({ id: uid(), t: Date.now(), date, mg: m, site: e.site.value || null, note: e.note.value.trim().slice(0, 200) });
    db.settings.dose = m;
    save(); refresh(); toast('Dose saved');
  },
  delDose(b) {
    const x = db.doses.find(d => d.id === b.dataset.id);
    if (!x || !confirm(`Delete the ${mg(x.mg)} dose on ${fmt(x.date)}?`)) return;
    db.doses = db.doses.filter(d => d !== x);
    save(); refresh(); toast('Dose deleted');
  },
  saveSettings(f) {
    const e = f.elements, s = db.settings;
    readPlan(e, s);
    const gw = +e.goalWeight.value;
    s.goalWeight = e.goalWeight.value && gw >= 20 && gw <= 1000 ? r1(gw) : null;
    const nu = e.unit.value === 'kg' ? 'kg' : 'lb';
    if (nu !== s.unit) {
      const k = nu === 'kg' ? 0.45359237 : 1 / 0.45359237;
      db.weights.forEach(w => { w.value = r1(w.value * k); });
      if (s.goalWeight) s.goalWeight = r1(s.goalWeight * k);
      s.unit = nu;
    }
    save(); refresh(); toast('Settings saved');
  },
  range(t) { reportDays = +t.value || 30; refresh(); },
  print() { window.print(); },
  csv() { download(`dose-and-protein-${today()}.csv`, toCSV(), 'text/csv'); },
  backup() { download(`dose-and-protein-backup-${today()}.json`, JSON.stringify(db, null, 2), 'application/json'); toast('Backup downloaded'); },
  restore(t) {
    const file = t.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result);
        if (!d || !d.settings || !Array.isArray(d.doses)) throw new Error('bad file');
        if (!confirm('Replace everything on this device with this backup?')) return;
        db = normalize(d); save(); refresh(); toast('Backup restored');
      } catch (err) { toast('That file is not a Dose & Protein backup'); }
      t.value = '';
    };
    reader.readAsText(file);
  },
  ics() { download('dose-reminder.ics', toICS(), 'text/calendar'); toast('Open the file to add it to your calendar'); },
  install() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.finally(() => { deferredPrompt = null; refresh(); });
  },
  hideTip() { db.settings.hideInstallTip = true; save(); refresh(); },
  reset() {
    if (!confirm('Erase all your data on this device? This cannot be undone.')) return;
    localStorage.removeItem(STORE);
    db = defaults();
    location.hash = '';
    route();
  },
};

/* ---------- Router ---------- */
const currentTab = () => { const t = location.hash.slice(1); return TITLES[t] ? t : 'today'; };
let lastTab = null, lastDay = today();
function render(tab) {
  const v = $('#view');
  $('#topdate').textContent = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  document.body.classList.toggle('onboarding', !db.settings.onboarded);
  if (!db.settings.onboarded) {
    $('#title').textContent = 'Welcome';
    v.innerHTML = viewOnboard();
    lastTab = 'onboard';
    return;
  }
  $('#title').textContent = TITLES[tab];
  document.querySelectorAll('.tabs a').forEach(a => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  v.innerHTML = VIEWS[tab]();
  if (tab !== lastTab) { window.scrollTo(0, 0); lastTab = tab; }
}
const route = () => render(currentTab());
function refresh() {
  if (!db.settings.onboarded && lastTab === 'onboard') return; // never wipe a half-filled welcome form
  route();
}

const view = $('#view');
view.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && b.tagName !== 'FORM') ACTIONS[b.dataset.act]?.(b, e);
});
view.addEventListener('submit', e => {
  e.preventDefault();
  ACTIONS[e.target.dataset.act]?.(e.target, e);
});
view.addEventListener('change', e => {
  const t = e.target.closest('[data-change]');
  if (t) ACTIONS[t.dataset.change]?.(t, e);
});
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && today() !== lastDay) { lastDay = today(); route(); }
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; refresh(); });
window.addEventListener('appinstalled', () => { deferredPrompt = null; refresh(); });

route();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
