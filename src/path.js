// The walk through the grounds. `s` is the stop number; whole numbers are where the camera rests.
export const STOPS = ['arrival', 'garden', 'rooms', 'campfire', 'kitchen', 'hall', 'wings', 'pool'];
const K = [
  // s, position, look-at, vertical fov, time of day (0 afternoon … 1 night), exposure, lamp level
  [0, [0, 1.62, 15.75], [-.1, 3.3, 0], 46, 0, 1.08, .13], [.5, [-4.3, 2.2, 20.9], [.8, 2.1, 6], 48, .05, 1.08, .15],
  [1, [-1.95, 1.72, 25.7], [3.3, 1.55, 17.6], 54, .1, 1.1, .18], [1.34, [-4.2, 2.1, 21.6], [.6, 2.3, 6], 50, .13, 1.08, .18], [1.62, [-1.9, 2.15, 16.1], [-.2, 3.2, 0], 47, .16, 1.08, .19],
  [2, [-3.3, 2.5, 11.3], [.5, 3.95, 0], 46, .2, 1.08, .22], [2.5, [2.2, 1.95, 13.7], [11.2, 1.6, 7], 50, .4, 1.12, .4],
  [3, [9.1, 1.6, 9.9], [14.4, 1.05, 5.3], 47, .64, 1.22, .85], [3.5, [7, 1.8, 19.4], [10.8, 1.55, 25], 52, .7, 1.35, .95],
  [3.78, [7.2, 1.85, 28.6], [12.4, 1.7, 33.6], 51, .74, 1.4, 1],
  [4, [10.4, 1.78, 35.4], [19.4, 2.05, 36.9], 50, .78, 1.42, 1], [4.17, [8.2, 2.3, 32.4], [12.6, 2, 23.4], 50, .79, 1.4, 1], [4.31, [3.4, 3.8, 27.4], [-5, 2.2, 12], 51, .78, 1.42, 1],
  // up over the lawn: the pool, the hall and the house side by side
  [4.44, [-5.5, 6.2, 24.5], [-14, 2.3, 3], 55, .77, 1.46, 1], [4.57, [-14, 8, 23.5], [-19, 1.8, -2], 62, .77, 1.48, 1], [4.77, [-24.5, 4.2, 13], [-26.4, 1.9, -.5], 56, .95, 1.12, 1],
  // down past the corner of the pool, turning right to the hall entrance
  [4.89, [-29.6, 2.5, 5.2], [-21.5, 2.7, -2.5], 54, 1, 1, 1], [5, [-27.1, 2.1, -3.2], [-16.8, 3, -4.6], 54, 1, .98, 1], [5.5, [-29.8, 2.2, .6], [-21, 2, -1], 52, 1, 1.04, 1],
  // from over the water, looking straight at the wings beside the entrance
  [6, [-32.6, 2.1, 2.4], [-24.5, 1.7, 1.2], 50, 1, 1.08, 1], [6.5, [-38.6, 2, 2.6], [-32, 1.2, -2], 48, 1, 1.12, 1],
  [7, [-42.55, 1.5, -.05], [-34.7, .98, -4.45], 45, 1, 1.12, 1],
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
