// The walk through the grounds. `s` is the stop number; whole numbers are where the camera rests.
export const STOPS = ['arrival', 'garden', 'rooms', 'play', 'kitchen', 'hall', 'pool'];
const K = [
  // s, position, look-at, vertical fov, time of day (0 afternoon … 1 night), exposure, lamp level
  [0, [0, 1.62, 15.75], [-.1, 3.3, 0], 46, 0, 1.08, .13], [.5, [-4.3, 2.2, 20.9], [.8, 2.1, 6], 48, .05, 1.08, .15],
  [1, [-1.95, 1.72, 25.7], [3.3, 1.55, 17.6], 54, .1, 1.1, .18], [1.34, [-4.2, 2.1, 21.6], [.6, 2.3, 6], 50, .13, 1.08, .18], [1.62, [-1.9, 2.15, 16.1], [-.2, 3.2, 0], 47, .16, 1.08, .19],
  [2, [-3.3, 2.5, 11.3], [.5, 3.95, 0], 46, .2, 1.08, .22], [2.5, [2.2, 1.95, 13.7], [11.2, 1.6, 7], 50, .26, 1.1, .25],
  [3, [7.7, 1.8, 11.4], [14.4, 1.3, 5.2], 50, .32, 1.12, .28], [3.5, [7, 1.8, 19.4], [10.8, 1.55, 25], 52, .46, 1.1, .4],
  [3.78, [7.2, 1.85, 28.6], [12.4, 1.7, 33.6], 51, .62, 1.25, .75],
  [4, [10.4, 1.78, 35.4], [19.4, 2.05, 36.9], 50, .74, 1.42, 1], [4.35, [6.2, 2.05, 30.6], [-.5, 2, 19], 50, .88, 1.25, 1], [4.65, [-5, 2.2, 22.6], [-13, 2.2, 14.6], 50, .97, 1.12, 1],
  [5, [-11.5, 2.1, 13.1], [-21.8, 3, 14.5], 54, 1, .98, 1], [5.3, [-6.4, 2.15, 14.5], [.2, 3.2, 1], 50, 1, 1.1, 1], [5.55, [.4, 2.1, 14.4], [12, 2.3, 13.6], 50, 1, 1.15, 1], [5.84, [11.7, 1.9, 14.4], [19.6, 1.9, 19.6], 52, 1, 1.15, 1],
  [6, [11.15, 1.5, 19.5], [22.6, 1.95, 21.25], 43, 1, 1.12, 1],
].map(([s, p, t, f, d, e, l]) => { const v = t.map((q, i) => q - p[i]), n = Math.hypot(...v); return { s, v: [...p, ...v.map((q) => q / n), f, d, e, l] }; });
const M = K.map((k, i) => { const a = K[Math.max(0, i - 1)], b = K[Math.min(K.length - 1, i + 1)]; return k.v.map((_, j) => (i === 0 || i === K.length - 1) ? 0 : (b.v[j] - a.v[j]) / (b.s - a.s)); });
const out = new Float64Array(10);
export function sample(s) {
  s = Math.min(K.at(-1).s, Math.max(0, s)); let i = 0; while (i < K.length - 2 && s > K[i + 1].s) i++;
  const a = K[i], b = K[i + 1], h = b.s - a.s, t = (s - a.s) / h, t2 = t * t, t3 = t2 * t, A = 2 * t3 - 3 * t2 + 1, B = (t3 - 2 * t2 + t) * h, C = 3 * t2 - 2 * t3, D = (t3 - t2) * h;
  for (let j = 0; j < 10; j++) out[j] = j >= 7 ? a.v[j] + (b.v[j] - a.v[j]) * t : a.v[j] * A + M[i][j] * B + b.v[j] * C + M[i + 1][j] * D; return out;
}
// linger at each stop, move briskly between them
export const ease = (x) => { const i = Math.round(x), d = (x - i) * 2; return i + Math.sign(d) * Math.abs(d) ** 1.9 / 2; };
