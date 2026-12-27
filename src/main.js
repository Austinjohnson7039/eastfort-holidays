import cfg from '../site.config.js';
import { STOPS, ease } from './path.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], base = import.meta.env.BASE_URL;
const NAMES = ['Arrival', 'Garden', 'Rooms', 'Campfire', 'Kitchen', 'Party hall', 'Wings wall', 'Sitting spot', 'Pool'], END = STOPS.length - 1;
const reduce = matchMedia('(prefers-reduced-motion: reduce)'), walk = $('#walk'), canvas = $('#view'), stage = $('#stage'), root = document.documentElement;

/* page content driven by data */
const cards = [ // picture, place on the walk, heading, text, size, what to book, button
  ['garden', 'rooms', 'Garden view rooms', 'In the main house, looking out at the lawn and the coconut palms.', 'wide', 'garden', 'Book a garden room'],
  ['dorm', 'rooms', 'Dorm room for nine', 'Nine beds in one room on the top floor, for groups who want to stay together.', 'wide', 'dorm', 'Book the dorm'],
  ['pool', 'pool', 'Pool', 'With a stone waterfall wall that lights up after dark.', ''],
  ['sitting', 'sitting', 'Sitting spot', 'Cushioned chairs on a timber deck between the hall and the pool.', ''],
  ['campfire', 'campfire', 'Campfire', 'Log seats around a stone fire ring, under string lights.', ''],
  ['hall', 'hall', 'Party hall', 'For birthdays, weddings, reunions and company events.', 'wide', 'hall', 'Ask for a date'],
  ['kitchen', 'kitchen', 'Open kitchen', 'An airy space with terracotta screens and a painted chef.', 'wide'],
  ['lawn', 'garden', 'Garden and gazebo', 'Swing seats, a gazebo and a hand-painted wall, all under the trees.', 'wide'],
  ['wings', 'wings', 'Wings wall', 'A painted pair of wings on the hall wall, at just the right height for a photo.', 'wide'],
];
$('#cards').innerHTML = cards.map(([img, stop, h, p, c, k, b]) => `<article class="card ${c}"><a href="#${stop}" data-stop="${stop}" aria-label="See ${h.toLowerCase()} in the 3D walk"><img loading="lazy" decoding="async" width="960" height="640" src="${base}posters/${img}-card.webp${__V__}" alt=""></a><h3>${h}</h3><p>${p}</p>${b ? `<button data-book="${k}">${b}</button>` : ''}</article>`).join('');
$('#stops').innerHTML = NAMES.map((n, i) => `<li><button data-stop="${i}" aria-label="${n}"><span>${n}</span></button></li>`).join('');
const wa = cfg.whatsapp && `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(`Hello ${cfg.name}, I would like to ask about a booking.`)}`;
$('#contact').innerHTML = [`<span>${cfg.place}</span>`, cfg.phone && `<a href="tel:${cfg.phone.replace(/[^+\d]/g, '')}">${cfg.phone}</a>`, wa && `<a href="${wa}" target="_blank" rel="noopener">WhatsApp us</a>`, cfg.email && `<a href="mailto:${cfg.email}">${cfg.email}</a>`, cfg.mapsUrl && `<a href="${cfg.mapsUrl}">Directions</a>`].filter(Boolean).join('');
if (cfg.phone) { $('#call').hidden = false; $('#call').innerHTML = `Or call us on <a href="tel:${cfg.phone.replace(/[^+\d]/g, '')}">${cfg.phone}</a>${wa ? ` or <a href="${wa}" target="_blank" rel="noopener">message us on WhatsApp</a>` : ''}`; }
const qs = $('#q-stay'), qg = $('#q-guests');
const fillGuests = () => {
  const hall = qs.value === 'hall', g = cfg.stays.garden, opts = hall ? [25, 50, 100, 150, 200, 300] : Array.from({ length: qs.value === 'dorm' ? cfg.stays.dorm.maxGuests : Math.min(12, g.units * g.maxGuests) }, (_, i) => i + 1), v = opts.includes(+qg.value) ? +qg.value : hall ? 50 : qs.value === 'dorm' ? 9 : 2;
  qg.innerHTML = opts.map((n) => `<option${n === v ? ' selected' : ''}>${n}</option>`).join('');
};
qs.onchange = () => { qg.value = ''; fillGuests(); }; fillGuests();

/* booking code loads on demand */
let paused = false, bk;
const openBooking = async (o) => { bk ??= import('./booking.js'); (await bk).open(o); paused = true; $('#booking').addEventListener('close', () => { paused = false; wake(); }, { once: true }); };
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-book]'), s = e.target.closest('[data-stop]');
  if (b) openBooking({ stay: b.dataset.book }); else if (s) { e.preventDefault(); jump(isNaN(s.dataset.stop) ? STOPS.indexOf(s.dataset.stop) : +s.dataset.stop); }
});
$('#quick').addEventListener('submit', (e) => { e.preventDefault(); openBooking({ stay: qs.value, guests: +qg.value }); });
document.addEventListener('pointerover', (e) => { if (e.target.closest?.('[data-book],#quick')) bk ??= import('./booking.js'); }, { passive: true });

/* scroll position -> place on the walk */
let vh = innerHeight, step = 1, end = 1, s = 0, target = 0, world = null, visible = true, raf = 0, last = 0, mx = 0, my = 0, tx = 0, ty = 0, cur = -1, snap = false;
const measure = () => { const a = $$('.stop'); vh = innerHeight; step = a[1].offsetTop - a[0].offsetTop; end = walk.offsetHeight; };
const at = (i) => i * step + Math.max(0, step - vh) * (i === END ? .25 : .5);
const read = () => {
  const y = scrollY; target = Math.min(END, Math.max(0, (y - at(0)) / step)); visible = y < end - 4;
  root.classList.toggle('past', y > end - vh * .55); $('#top').classList.toggle('solid', y > end - 90);
  const n = Math.round(target);
  if (n !== cur) { cur = n; $$('#stops button').forEach((b, i) => i === n ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); if (!world) still(n); }
  if (visible) wake();
};
const jump = (i) => {
  const top = i ? at(i) : 0;
  if (Math.abs(i - target) < 1.2 && visible && !reduce.matches) return scrollTo({ top, behavior: 'smooth' });
  const v = $('#veil'); v.classList.add('on');
  setTimeout(() => { scrollTo({ top, behavior: 'instant' }); read(); s = target; snap = true; setTimeout(() => v.classList.remove('on'), 90); }, reduce.matches || !visible ? 0 : 230);
};
// rendered stills stand in until (or instead of) live 3D
const still = (n) => {
  const p = $('#poster'); if (n === 0 && !p.children.length) return;
  let i = $(`[data-i="${n}"]`, p);
  if (!i) { i = document.createElement('i'); i.dataset.i = n; i.style.backgroundImage = `url(${base}posters/${STOPS[n]}${innerWidth / innerHeight < .8 ? '-tall' : ''}.webp${__V__})`; p.append(i); }
  requestAnimationFrame(() => $$('i', p).forEach((e) => e.classList.toggle('on', e === i)));
};

/* render loop: runs only while the walk is on screen */
const wake = () => { if (!raf && world) raf = requestAnimationFrame(frame); };
const frame = (t) => {
  raf = 0; if (!world || !visible || paused || document.hidden) { last = 0; return; }
  const ms = last ? t - last : 16.7, dt = Math.min(.05, ms / 1000); last = t; if (ms > 250) snap = true;
  s = snap ? target : s + (target - s) * (1 - Math.exp(-dt * 7.5)); snap = false;
  const k = 1 - Math.exp(-dt * 3); mx += (tx - mx) * k; my += (ty - my) * k;
  world.render(ease(s), dt, mx, my); world.tune(ms, Math.abs(target - s) > .002); wake();
};
addEventListener('scroll', read, { passive: true }); document.addEventListener('visibilitychange', wake);
if (matchMedia('(pointer:fine)').matches) addEventListener('pointermove', (e) => { tx = e.clientX / innerWidth * 2 - 1; ty = 1 - e.clientY / innerHeight * 2; }, { passive: true });
const offset = () => { const a = stage.clientWidth / stage.clientHeight; return a < .8 ? 0 : a < 1.25 ? -.06 : -.12; };
new ResizeObserver(() => { measure(); if (world) { world.size(stage.clientWidth, stage.clientHeight); world.jumpSide(offset()); } read(); }).observe(stage);
measure(); read(); s = target;

const canRun = () => {
  if (reduce.matches || navigator.connection?.saveData || typeof DecompressionStream === 'undefined') return false;
  try { const g = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; }
};
const start = async () => {
  const load = $('#load'), stills = () => { world = null; load.classList.add('done'); canvas.classList.remove('on'); still(cur); };
  if (!canRun()) return stills();
  try {
    const { createWorld } = await import('./world.js'), low = matchMedia('(pointer:coarse)').matches || innerWidth < 800 || (navigator.deviceMemory || 8) < 4;
    const w = await createWorld({ canvas, base, tier: low ? 'low' : 'high', onProgress: (p) => { load.textContent = `Loading the 3D walk ${Math.round(p * 100)}%`; } });
    w.size(stage.clientWidth, stage.clientHeight); w.jumpSide(offset()); s = target; w.render(ease(s), 0, 0, 0);
    world = w; canvas.classList.add('on'); load.classList.add('done'); wake(); if (import.meta.env.DEV) window.W = w;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stills(); });
  } catch (e) { console.warn('3D walk unavailable, showing stills instead.', e); stills(); }
};
setTimeout(start, 80);

/* nearby waterfall: the film loads only when it is about to be seen, and plays without sound */
{
  const v = $('#fall'), b = $('#fall-play'), a = $('#fall-ask'), w = cfg.waterfall, still = reduce.matches || navigator.connection?.saveData; let held = still, seen = false;
  $('#fall-name').textContent = w.name + (w.distance ? `, ${w.distance}` : '');
  const ask = cfg.whatsapp ? `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(`Hello ${cfg.name}, how do I get to the waterfall and the other places nearby from the resort?`)}` : cfg.phone && `tel:${cfg.phone.replace(/[^+\d]/g, '')}`;
  if (ask) { a.hidden = false; a.href = ask; if (cfg.whatsapp) { a.target = '_blank'; a.rel = 'noopener'; } }
  const label = () => { b.classList.toggle('on', !v.paused); b.setAttribute('aria-label', v.paused ? 'Play the waterfall video' : 'Pause the waterfall video'); };
  const play = () => { if (!v.src) v.src = `${base}video/waterfall.mp4`; v.muted = true; v.play().catch(() => {}); };
  v.addEventListener('play', label); v.addEventListener('pause', label);
  b.onclick = v.onclick = () => { held = !v.paused; if (held) v.pause(); else play(); };
  new IntersectionObserver((e, o) => { if (e.some((x) => x.isIntersecting)) { v.poster = `${base}posters/waterfall.webp${__V__}`; o.disconnect(); } }, { rootMargin: '900px' }).observe(v);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen) v.pause(); else if (!held) play(); }, { threshold: .35 }).observe(v);
}

/* more places nearby: a photo where there is one, otherwise a drawing and a link to real photos */
{
  const art = {
    rock: '<rect width="600" height="400" fill="#f4c9a4"/><circle cx="196" cy="150" r="44" fill="#fff1d2"/><path d="M0 228q90-40 190-16t210-22 200 8v202H0z" fill="#cf9f86"/><path d="M0 262q120-34 250-8t350-28v174H0z" fill="#7d8f6b"/><path d="M96 400c22-92 108-176 236-190 126-14 214 74 268 122v68z" fill="#45514a"/><path d="M96 400c22-92 108-176 236-190 26-3 50-1 72 5-92 10-176 78-206 185z" fill="#5d6a60"/><g fill="#26332c"><path d="M352 206l5-34h12l3 32zM398 208l1-36h12l6 40z"/><path d="M338 172q46-20 94-3l-3 12h-88z"/></g><g fill="none" stroke="#26332c" stroke-width="3" stroke-linecap="round"><path d="M452 232v-28M486 250v-28M520 272v-28M554 297v-28M452 206l34 18 34 22 34 25"/></g><path d="M0 352q60-30 120-8t130 56H0z" fill="#1c3a29"/>',
    falls: '<rect width="600" height="400" fill="#1f4a33"/><path d="M0 0h600v120q-60 40-130 26T330 108t-150 30T0 116z" fill="#2f6b45"/><path d="M0 0h600v62q-70 34-150 14T300 58 150 84 0 60z" fill="#4c8a55"/><path d="M120 132q90-34 180-20t190 12l22 156H96z" fill="#2a332f"/><path d="M150 176h110M140 214h86M370 170h104M388 206h100M372 244h84M130 250h110" stroke="#3f4b45" stroke-width="5" stroke-linecap="round"/><path d="M252 116h112l14 172H238z" fill="#dfeeea"/><path d="M276 118l-8 168M304 116l-2 172M334 117l8 170" stroke="#a9cdc6" stroke-width="5" stroke-linecap="round"/><path d="M0 284q150-20 300-6t300-4v126H0z" fill="#5fa39a"/><ellipse cx="308" cy="290" rx="112" ry="15" fill="#f2f8f5"/><path d="M196 326h150M300 350h170M120 356h90" stroke="#9fd0c7" stroke-width="4" stroke-linecap="round"/><g fill="#36413c"><path d="M52 322q10-40 58-36t54 40zM430 320q18-34 62-28t48 34z"/></g><path d="M0 400V318q46 4 62 40t60 42zM600 400v-96q-46 14-60 52t-68 44z" fill="#123322"/>',
  }, x = 'target="_blank" rel="noopener"', p = (f) => `${base}photos/${f}`;
  $('#places').innerHTML = cfg.nearby.map((n) => `<article>${n.photo ? `<img loading="lazy" decoding="async" width="1200" height="800" src="${p(n.photo)}"${n.small ? ` srcset="${p(n.small)} 640w, ${p(n.photo)} 1200w" sizes="(max-width:700px) 92vw, 46vw"` : ''} alt="${n.alt || n.name}">` : `<svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Drawing of ${n.name}">${art[n.art] || art.rock}</svg>`}<h3>${n.name}</h3><p>${n.text}</p>${!n.photo && n.more ? `<a class="more" href="${n.more}" ${x}>See photos on Kerala Tourism</a>` : ''}${n.photo && n.credit ? `<small>Photo: <a href="${n.credit.page}" ${x}>${n.credit.by}</a>, <a href="${n.credit.url}" ${x}>${n.credit.licence}</a>${n.credit.changes ? `, ${n.credit.changes}` : ''}</small>` : ''}</article>`).join('');
}

/* photo tilt */
if (matchMedia('(pointer:fine)').matches && !reduce.matches) $$('.tilt').forEach((f) => {
  f.addEventListener('pointermove', (e) => { const r = f.getBoundingClientRect(); f.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 5}deg`); f.style.setProperty('--rx', `${(.5 - (e.clientY - r.top) / r.height) * 4}deg`); });
  f.addEventListener('pointerleave', () => { f.style.removeProperty('--rx'); f.style.removeProperty('--ry'); });
});
{ const i = STOPS.indexOf(location.hash.slice(1)); if (i > 0) jump(i); }
