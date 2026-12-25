// Booking rules and storage. Every check-then-save runs inside one database transaction, so two guests can never take the same night.
import { DatabaseSync } from 'node:sqlite';
import { randomInt } from 'node:crypto';
import cfg from '../site.config.js';
import { isDate, add, nights, today, BITS } from '../src/dates.js';

export class Refused extends Error { constructor(code, message, fields) { super(message); this.code = code; this.fields = fields; } }
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n), ABC = 'ACDEFGHJKLMNPQRTUVWXY34679';

export function openStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY, ref TEXT UNIQUE NOT NULL, stay TEXT NOT NULL, units INTEGER NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, slot TEXT NOT NULL DEFAULT '', guests INTEGER NOT NULL,
      name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', occasion TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new', created TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS by_dates ON bookings(stay, start, end);`);
  const overlap = db.prepare("SELECT id, units, start, end, slot FROM bookings WHERE stay=? AND status<>'cancelled' AND start<? AND end>?");
  const tx = (fn) => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };

  // units left per night (rooms, dorm) or a bit mask of free slots (hall: 1 daytime, 2 evening)
  function left(stay, from, to, except = 0) {
    const s = cfg.stays[stay], full = stay === 'hall' ? 3 : s.units, out = {};
    for (const b of overlap.all(stay, to, from)) { if (b.id === except) continue; for (let d = b.start < from ? from : b.start; d < b.end && d < to; d = add(d, 1)) out[d] = stay === 'hall' ? (out[d] ?? full) & ~BITS[b.slot] : Math.max(0, (out[d] ?? full) - b.units); }
    return { full, left: out };
  }
  function ensureFree(b, except) {
    const { full, left: l } = left(b.stay, b.start, b.end, except);
    for (let d = b.start; d < b.end; d = add(d, 1)) { const n = l[d] ?? full; if (b.stay === 'hall' ? (n & BITS[b.slot]) !== BITS[b.slot] : n < b.units) throw new Refused(409, b.stay === 'hall' ? 'The hall has just been taken for that time. Please pick another date or slot.' : 'Those dates have just been taken. Please pick different dates.'); }
  }
  function parse(i, owner = false) {
    const f = {}, stay = Object.hasOwn(cfg.stays, i.stay) ? i.stay : null; if (!stay) throw new Refused(400, 'Please choose what you want to book.');
    const s = cfg.stays[stay], hall = stay === 'hall', b = { stay, start: i.start, end: hall && isDate(i.start) ? add(i.start, 1) : i.end, slot: hall ? i.slot : '', units: hall ? 1 : Number(i.units ?? 1), guests: Number(i.guests), name: clean(i.name, 80), phone: clean(i.phone, 24), email: clean(i.email, 120), occasion: hall ? clean(i.occasion, 60) : '', notes: clean(i.notes, 600) };
    if (owner && hall && isDate(i.end) && i.end > i.start) b.end = i.end;
    if (!isDate(b.start) || !isDate(b.end) || b.end <= b.start) throw new Refused(400, 'Please choose your dates.', { dates: 'Choose your dates' });
    if (b.start < today()) throw new Refused(400, 'That date has already passed.', { dates: 'Choose a later date' });
    if (nights(today(), b.start) > cfg.bookAheadDays) throw new Refused(400, 'That is too far ahead to book online.', { dates: 'Choose an earlier date' });
    if (nights(b.start, b.end) > (owner ? 366 : cfg.maxNights)) throw new Refused(400, `Online bookings can be up to ${cfg.maxNights} nights.`, { dates: 'Choose a shorter stay' });
    if (hall && !BITS[b.slot]) f.slot = 'Choose a time'; if (!Number.isInteger(b.units) || b.units < 1 || b.units > s.units) f.units = `Choose 1 to ${s.units}`;
    if (owner) { b.guests = Number.isInteger(b.guests) && b.guests > 0 ? b.guests : 0; b.name ||= 'Blocked by owner'; }
    else {
      const max = s.maxGuests * (hall ? 1 : b.units); if (!Number.isInteger(b.guests) || b.guests < 1 || b.guests > max) f.guests = `Between 1 and ${max} guests`;
      if (b.name.length < 2) f.name = 'Please enter your name'; if (!/^\+?\d{8,15}$/.test(b.phone.replace(/[\s()-]/g, ''))) f.phone = 'Please enter a phone number we can call'; if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(b.email)) f.email = 'That email doesn’t look right';
    }
    if (Object.keys(f).length) throw new Refused(400, 'Please check the highlighted details.', f); return b;
  }
  const insert = db.prepare('INSERT INTO bookings(ref,stay,units,start,end,slot,guests,name,phone,email,occasion,notes,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  function create(input, owner = false) {
    const b = parse(input, owner); return tx(() => { ensureFree(b); const ref = 'EF-' + Array.from({ length: 6 }, () => ABC[randomInt(ABC.length)]).join(''); insert.run(ref, b.stay, b.units, b.start, b.end, b.slot, b.guests, b.name, b.phone, b.email, b.occasion, b.notes, owner ? 'confirmed' : 'new', new Date().toISOString()); return { ref, stay: b.stay, start: b.start, end: b.end, slot: b.slot, guests: b.guests, units: b.units, status: owner ? 'confirmed' : 'new' }; });
  }
  function setStatus(id, status) {
    if (!['new', 'confirmed', 'cancelled'].includes(status)) throw new Refused(400, 'Unknown status.');
    return tx(() => { const b = db.prepare('SELECT * FROM bookings WHERE id=?').get(id); if (!b) throw new Refused(404, 'Booking not found.'); if (b.status === 'cancelled' && status !== 'cancelled') ensureFree(b, b.id); db.prepare('UPDATE bookings SET status=? WHERE id=?').run(status, id); return { ...b, status }; });
  }
  return { left, create, setStatus, list: () => db.prepare('SELECT * FROM bookings ORDER BY start, id').all(), close: () => db.close() };
}
