// The walk through the grounds. `s` is the stop number; whole numbers are where the camera rests.
export const STOPS = ['arrival', 'garden', 'dorm', 'pool', 'play', 'kitchen', 'hall', 'night'];
const K = [
  // s, position, look-at, vertical fov, time of day (0 afternoon … 1 night), exposure, lamp level
  [0, [1.5, 1.6, 22.8], [-.15, 3.45, 0], 40, 0, 1.08, 0.13], [.34, [-.2, 3.1, 13.5], [-1.2, 4.3, 0], 42, .02, 1.08, 0.13], [.6, [-1.52, 4.86, 3.4], [-1.7, 4.62, -4], 48, .04, 1.2, 0.3], [.8, [-1.5, 4.88, -1.5], [-4.2, 4.3, -4.6], 54, .06, 1.75, 0.5],
  [1, [-1.0, 4.92, -6.05], [-2.75, 4.28, 0], 56, .08, 1.9, 0.6], [1.3, [-1.58, 4.85, -.9], [-2.3, 4.2, 5], 52, .1, 1.45, 0.45], [1.52, [-2.6, 4.7, 3.4], [-8, 2.4, 11], 48, .14, 1.1, 0.2],
  [2, [-10.2, 1.8, 12.9], [-19, 1.6, 12.4], 52, .2, 1.7, 0.62], [2.45, [-8.1, 2.3, 17.4], [-16, .9, 26], 48, .28, 1.1, 0.3],
  [3, [-6.3, 1.85, 23.2], [-17.2, .5, 30.6], 46, .36, 1.04, 0.2], [3.5, [-5, 2.05, 30], [-5.4, 1.5, 42], 46, .4, 1.05, 0.25],
  [4, [-3.6, 1.65, 38.2], [1.3, 1.3, 46.9], 48, .42, 1.25, 0.4], [4.5, [3.6, 2, 36.6], [12, 1.7, 38], 48, .6, 1.25, 0.7],
  [5, [10.4, 1.78, 30.4], [19.4, 2.05, 31.9], 50, .75, 1.42, 1], [5.5, [5, 2.2, 23], [12, 2.3, 14], 48, .92, 1.2, 1],
  [6, [11.7, 2.1, 13.1], [22, 3.0, 11.7], 54, 1, 0.98, 1], [6.5, [4.6, 3.2, 20], [3, 3.2, 4], 46, 1, 1.12, 1], [7, [-1.9, 2.1, 22.6], [.2, 3.7, 0], 42, 1, 1.42, 1],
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
