// Calendar dates are plain 'YYYY-MM-DD' strings everywhere, so time zones can never shift a booking by a day.
const DAY = 864e5, ms = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const isDate = (d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(ms(d)).toISOString().slice(0, 10) === d;
export const add = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
export const nights = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
export const weekday = (d) => (new Date(ms(d)).getUTCDay() + 6) % 7; // Monday = 0
export const show = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' }).format(new Date(ms(d)));
export const SLOTS = { day: 'Daytime', evening: 'Evening', full: 'Full day' }, BITS = { day: 1, evening: 2, full: 3 };
