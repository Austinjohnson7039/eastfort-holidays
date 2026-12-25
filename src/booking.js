import cfg from '../site.config.js';
import { add, nights, today, weekday, show, SLOTS, BITS } from './dates.js';

const dlg = document.getElementById('booking'), base = import.meta.env.BASE_URL, $ = (s) => dlg.querySelector(s), $$ = (s) => [...dlg.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), money = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n), pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// Hosted without the booking server (GitHub Pages), a request is sent to the resort's phone instead.
const STATIC = import.meta.env.VITE_STATIC === '1', tel = cfg.phone.replace(/[^+\d]/g, '');
const T = today(), LAST = add(T, cfg.bookAheadDays), month0 = T.slice(0, 7) + '-01', nextMonth = (m, k) => { const y = +m.slice(0, 4), i = +m.slice(5, 7) - 1 + k; return `${y + Math.floor(i / 12)}-${String((i % 12 + 12) % 12 + 1).padStart(2, '0')}-01`; };
const OCC = ['Birthday', 'Wedding or reception', 'Engagement', 'Family reunion', 'Company event', 'Something else'];
const st = { stay: 'garden', units: 1, guests: 2, start: null, end: null, slot: null, view: month0, step: 1, me: { name: '', phone: '', email: '', occasion: OCC[0], notes: '' }, free: {}, offline: STATIC, err: '', fields: {}, busy: false, done: null };
const S = () => cfg.stays[st.stay], hall = () => st.stay === 'hall', left = (d) => { const a = st.free[st.stay]; return a ? a.left[d] ?? a.full : hall() ? 3 : S().units; };
const nightOk = (d) => hall() ? left(d) > 0 : left(d) >= st.units, rangeOk = (a, b) => { if (nights(a, b) > cfg.maxNights) return false; for (let d = a; d < b; d = add(d, 1)) if (!nightOk(d)) return false; return true; };
const picked = () => hall() ? st.start && st.slot : st.start && st.end, maxGuests = () => S().maxGuests * (hall() ? 1 : st.units);

async function load(stay, force) {
  if (STATIC) return;
  if (st.free[stay] && !force) return;
  try { const r = await fetch(`${base}api/availability?stay=${stay}&from=${T}&to=${add(LAST, 30)}`); if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw 0; st.free[stay] = await r.json(); st.offline = false; } catch { st.offline = true; }
  if (stay === st.stay) { if (st.start && !hall() && st.end && !rangeOk(st.start, st.end)) st.start = st.end = null; if (st.step === 1) draw(); }
}
export function open({ stay = 'garden', guests } = {}) {
  if (st.done) Object.assign(st, { done: null, start: null, end: null, slot: null, me: { ...st.me, notes: '' } });
  choose(stay); if (guests) { if (stay === 'garden') st.units = Math.min(S().units, Math.max(1, Math.ceil(guests / S().maxGuests))); st.guests = Math.min(maxGuests(), guests); }
  st.step = 1; st.err = ''; st.fields = {}; draw(); if (!dlg.open) dlg.showModal(); document.documentElement.style.overflow = 'hidden'; load(stay, true);
}
function choose(stay) { if (st.stay !== stay) Object.assign(st, { start: null, end: null, slot: null, units: 1, guests: { garden: 2, dorm: cfg.stays.dorm.maxGuests, hall: 50 }[stay] }); st.stay = stay; }

const month = (m) => {
  let h = `<b>${show(m, { month: 'long', year: 'numeric' })}</b>` + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<i aria-hidden="true">${d}</i>`).join('') + '<i></i>'.repeat(weekday(m));
  for (let d = m; d.slice(0, 7) === m.slice(0, 7); d = add(d, 1)) {
    const gone = d < T || d > LAST, choosingEnd = !hall() && st.start && !st.end && d > st.start, ok = !gone && (choosingEnd ? rangeOk(st.start, d) || nightOk(d) : nightOk(d)), c = ['d'];
    if (gone) c.push('gone'); if (d === st.start) c.push('a', ...(st.end ? [] : ['solo'])); if (d === st.end) c.push('z'); if (st.end && d > st.start && d < st.end) c.push('in'); if (hall() && !gone && (left(d) === 1 || left(d) === 2)) c.push('half');
    const note = gone ? '' : !nightOk(d) ? ', fully booked' : hall() && left(d) < 3 ? `, ${left(d) === 1 ? 'daytime' : 'evening'} only` : '';
    h += `<button type="button" class="${c.join(' ')}" data-d="${d}"${ok || d === st.start ? '' : ' disabled'} aria-label="${show(d, { day: 'numeric', month: 'long', year: 'numeric' })}${note}"${d === st.start || d === st.end ? ' aria-pressed="true"' : ''}>${+d.slice(8)}</button>`;
  }
  return `<div class="month">${h}</div>`;
};
const stepper = (k, label, v, min, max, by = 1) => `<div class="step"><span id="l-${k}">${label}</span><div role="group" aria-labelledby="l-${k}"><button type="button" data-k="${k}" data-by="${-by}"${v <= min ? ' disabled' : ''} aria-label="Fewer">−</button><output id="v-${k}">${v}</output><button type="button" data-k="${k}" data-by="${by}"${v >= max ? ' disabled' : ''} aria-label="More">+</button></div></div>`;
const field = (k, label, html) => `<label class="f${k === 'notes' ? ' full' : ''}" for="b-${k}"><span>${label}</span>${html}<small id="e-${k}">${esc(st.fields[k] || '')}</small></label>`;
const contact = () => [cfg.phone && `<a href="tel:${cfg.phone.replace(/[^+\d]/g, '')}">${cfg.phone}</a>`, cfg.whatsapp && `<a href="https://wa.me/${cfg.whatsapp}">WhatsApp</a>`, cfg.email && `<a href="mailto:${cfg.email}">${cfg.email}</a>`].filter(Boolean).join(' or ');

function summary() {
  const n = !hall() && st.end ? nights(st.start, st.end) : 0, r = S().rate, row = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`, total = r && picked() ? r * (hall() ? 1 : n * st.units) : 0;
  return `<div class="side" style="background-image:url(${base}posters/${st.stay}-card.webp)"><p class="h">${S().name}</p><dl>${hall() ? row('Date', st.start ? show(st.start) : 'Not chosen') + (st.slot ? row('Time', SLOTS[st.slot]) : '') : row('Check in', st.start ? show(st.start) : 'Not chosen') + row('Check out', st.end ? show(st.end) : 'Not chosen') + (n ? row('Stay', pl(n, 'night')) : '')}${st.stay === 'garden' ? row('Rooms', st.units) : ''}${row('Guests', st.guests)}${total ? row('Total', money(total)) : r ? row('Rate', money(r) + (hall() ? '' : ' a night')) : ''}</dl>${r ? '' : '<p>We’ll confirm the rate with your booking.</p>'}</div>`;
}
function draw() {
  const f = document.activeElement, keep = dlg.contains(f) ? f.dataset?.d ? `[data-d="${f.dataset.d}"]` : f.dataset?.k ? `[data-k="${f.dataset.k}"][data-by="${f.dataset.by}"]` : f.dataset?.m ? `[data-m="${f.dataset.m}"]` : f.id ? '#' + f.id : null : null, top = $('.form')?.scrollTop || 0;
  const bar = (t) => `<div class="bar"><h2 id="b-title">${t}</h2><button type="button" class="x" data-close aria-label="Close">×</button></div>`, err = st.err ? `<p class="err" role="alert">${esc(st.err)}</p>` : '';
  let body;
  if (st.done?.offline) {
    const m = message(), e = encodeURIComponent(m);
    body = `${bar('Send us your request')}<div class="done"><p>Your booking is confirmed once we reply.</p><p class="msg" id="b-msg">${esc(m)}</p><div class="act">${cfg.whatsapp ? `<a class="btn" href="https://wa.me/${cfg.whatsapp}?text=${e}" target="_blank" rel="noopener">Send on WhatsApp</a>` : ''}${tel ? `<a class="btn" href="sms:${tel}?&body=${e}">Send as a text</a><a class="btn dark" href="tel:${tel}">Call ${cfg.phone}</a>` : ''}<button type="button" class="btn ghost" data-copy>Copy message</button><button type="button" class="btn ghost" data-back>Back</button></div></div>`;
  } else if (st.done) {
    const d = st.done, msg = encodeURIComponent(`Hello Eastfort Holidays, my booking request is ${d.ref}.`);
    body = `${bar('Request received')}<div class="done"><p class="ref">${esc(d.ref)}</p><p>Thank you, ${esc(st.me.name)}. We’ve set aside ${d.stay === 'hall' ? `the party hall on ${show(d.start)} (${SLOTS[d.slot].toLowerCase()})` : `${d.stay === 'garden' ? pl(d.units, 'garden view room') : 'the dorm'} from ${show(d.start)} to ${show(d.end)}`} and will call you on ${esc(st.me.phone)} to confirm. No payment has been taken.</p><p>Please note your reference${contact() ? `. Questions? ${contact()}` : ''}.</p><div class="act">${cfg.whatsapp ? `<a class="btn" href="https://wa.me/${cfg.whatsapp}?text=${msg}" target="_blank" rel="noopener">Message us on WhatsApp</a>` : ''}<button type="button" class="btn dark" data-close>Done</button></div></div>`;
  } else if (st.step === 1) {
    const h = hall(), hint = h ? st.start ? '' : 'Pick a date. A pink line means only part of the day is free.' : !st.start ? 'Pick your check-in date.' : !st.end ? 'Now pick your check-out date.' : '';
    body = `${bar('Choose your dates')}${!st.offline ? '' : contact() ? '<p class="note">Choose your dates and send them to us. We’ll check they’re free and confirm.</p>' : '<p class="err" role="alert">Online booking can’t be reached right now. Please try again in a little while.</p>'}
      <fieldset class="seg" aria-label="What would you like to book?">${Object.entries(cfg.stays).map(([k, s]) => `<label><input type="radio" name="stay" id="s-${k}" value="${k}"${k === st.stay ? ' checked' : ''}><span>${s.name}</span></label>`).join('')}</fieldset>
      <div class="months"><button type="button" data-m="-1" aria-label="Earlier months"${st.view <= month0 ? ' disabled' : ''}>‹</button>${month(st.view)}${month(nextMonth(st.view, 1))}<button type="button" data-m="1" aria-label="Later months"${nextMonth(st.view, 1) > LAST ? ' disabled' : ''}>›</button></div>
      ${h && st.start ? `<fieldset class="seg" aria-label="Time of day">${Object.entries(SLOTS).map(([k, n]) => `<label><input type="radio" name="slot" id="t-${k}" value="${k}"${k === st.slot ? ' checked' : ''}${(left(st.start) & BITS[k]) === BITS[k] ? '' : ' disabled'}><span>${n}</span></label>`).join('')}</fieldset>` : ''}
      <div class="row">${st.stay === 'garden' ? stepper('units', 'Rooms', st.units, 1, S().units) : ''}${stepper('guests', 'Guests', st.guests, h ? 10 : 1, maxGuests(), h ? 10 : 1)}</div>${err}
      <div class="act"><p class="hint" aria-live="polite">${hint}</p><button type="button" class="btn" data-next${picked() && (!st.offline || contact()) ? '' : ' disabled'}>Continue</button></div>`;
  } else {
    const v = st.me, inv = (k) => st.fields[k] ? ` aria-invalid="true" aria-describedby="e-${k}"` : '';
    body = `${bar('Your details')}<form id="b-form" novalidate class="row">${field('name', 'Name', `<input id="b-name" name="name" autocomplete="name" value="${esc(v.name)}"${inv('name')}>`)}${st.offline ? '' : field('phone', 'Phone number', `<input id="b-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" value="${esc(v.phone)}"${inv('phone')}>`)}${st.offline ? '' : field('email', 'Email <em>(optional)</em>', `<input id="b-email" name="email" type="email" autocomplete="email" value="${esc(v.email)}"${inv('email')}>`)}${hall() ? field('occasion', 'Occasion', `<select id="b-occasion" name="occasion">${OCC.map((o) => `<option${o === v.occasion ? ' selected' : ''}>${o}</option>`).join('')}</select>`) : ''}${field('notes', 'Anything we should know? <em>(optional)</em>', `<textarea id="b-notes" name="notes" rows="3" maxlength="600">${esc(v.notes)}</textarea>`)}<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label></form>${err}
      <div class="act"><p class="hint">Nothing to pay now. We’ll ${st.offline ? 'reply' : 'call'} to confirm.</p><button type="button" class="btn ghost" data-back>Back</button><button type="submit" form="b-form" class="btn"${st.busy ? ' disabled' : ''}>${st.busy ? 'Sending' : st.offline ? 'Continue' : hall() ? 'Request this date' : 'Request booking'}</button></div>`;
  }
  dlg.innerHTML = `${summary()}<div class="form">${body}</div>`; $('.form').scrollTop = top; if (keep) (dlg.querySelector(keep + ':not(:disabled)') || $('.x'))?.focus({ preventScroll: true });
}
const message = () => {
  const m = st.me, l = [`Booking request for Eastfort Holidays`, `${S().name}${st.stay === 'garden' ? ` x ${st.units}` : ''}`, hall() ? `${show(st.start)}, ${SLOTS[st.slot].toLowerCase()}, ${m.occasion}` : `${show(st.start)} to ${show(st.end)} (${pl(nights(st.start, st.end), 'night')})`, `${st.guests} guest${st.guests === 1 ? '' : 's'}`, `Name: ${m.name}`]; if (m.notes) l.push(m.notes); return l.join('\n');
};
const pick = (d) => {
  st.err = '';
  if (hall()) { st.start = d; st.end = null; const l = left(d); if (!st.slot || (l & BITS[st.slot]) !== BITS[st.slot]) st.slot = l === 3 ? null : l === 1 ? 'day' : 'evening'; }
  else if (!st.start || st.end || d <= st.start || !rangeOk(st.start, d)) { st.start = d; st.end = null; } else st.end = d;
  draw();
};
async function submit() {
  const data = Object.fromEntries(new FormData($('#b-form'))); Object.assign(st.me, data);
  if (st.offline) { st.err = ''; st.fields = st.me.name.trim().length < 2 ? { name: 'Please enter your name' } : {}; if (!st.fields.name) st.done = { offline: true }; draw(); $('.form').scrollTop = 0; return $(st.fields.name ? '#b-name' : '.x').focus(); }
  st.busy = true; st.err = ''; st.fields = {}; draw();
  try {
    const r = await fetch(`${base}api/bookings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stay: st.stay, start: st.start, end: st.end, slot: st.slot, units: st.units, guests: st.guests, ...st.me }) }), j = await r.json();
    if (r.ok) { st.done = j; delete st.free[st.stay]; } else { st.err = j.error; st.fields = j.fields || {}; if (r.status === 409 || st.fields.dates) { st.step = 1; st.start = st.end = st.slot = null; load(st.stay, true); } }
  } catch { st.err = `We couldn’t send that. Check your connection and try again${contact() ? `, or contact us on ${contact().replace(/<[^>]+>/g, '')}` : ''}.`; }
  st.busy = false; draw(); $('.form').scrollTop = 0; (Object.keys(st.fields).length ? $('[aria-invalid]') : $('.x'))?.focus();
}
dlg.addEventListener('click', (e) => {
  if (e.target === dlg) return dlg.close(); const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if ('close' in d) dlg.close(); else if (d.d) pick(d.d); else if (d.m) { st.view = nextMonth(st.view, +d.m); draw(); }
  else if (d.k) { if (d.k === 'units') { st.units = Math.min(S().units, Math.max(1, st.units + +d.by)); st.guests = Math.max(st.units, Math.min(st.guests, maxGuests())); if (st.start && st.end && !rangeOk(st.start, st.end)) st.start = st.end = null; } else st.guests = Math.max(1, Math.min(maxGuests(), st.guests + +d.by)); draw(); }
  else if ('next' in d) { st.step = 2; st.err = ''; draw(); $('.form').scrollTop = 0; $('#b-name').focus(); } else if ('copy' in d) { navigator.clipboard?.writeText(message()).then(() => { b.textContent = 'Copied'; }, () => getSelection().selectAllChildren($('#b-msg'))); }
  else if ('back' in d && st.done) { st.done = null; draw(); $('#b-name').focus(); } else if ('back' in d) { Object.assign(st.me, Object.fromEntries(new FormData($('#b-form')))); st.step = 1; st.fields = {}; st.err = ''; draw(); $('.x').focus(); }
});
dlg.addEventListener('change', (e) => { if (e.target.name === 'stay') { choose(e.target.value); st.err = ''; draw(); load(st.stay); } else if (e.target.name === 'slot') { st.slot = e.target.value; draw(); } });
dlg.addEventListener('submit', (e) => { e.preventDefault(); if (!st.busy) submit(); });
dlg.addEventListener('keydown', (e) => { // arrow keys move through the calendar
  const d = e.target.dataset?.d, k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!d || !k) return; e.preventDefault(); const dir = Math.sign(k); let n = add(d, k), i = 0; while (i++ < 60) { if (n < T || n > LAST) return; if (n < st.view || n >= nextMonth(st.view, matchMedia('(max-width:820px)').matches ? 1 : 2)) { st.view = nextMonth(st.view, dir); draw(); } const b = $(`[data-d="${n}"]`); if (b && !b.disabled) return b.focus(); n = add(n, dir); }
});
dlg.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
