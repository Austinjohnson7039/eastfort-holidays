// Procedural model of the resort. Runs at build time only (see bake.mjs); the browser never executes this.
// Units are metres. +z is the garden side of the house, y is up.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 7;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const rr = (a, b) => a + rnd() * (b - a);
const lin = (h) => new THREE.Color(h);
const srgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

// Seen from the garden, left to right: the pool, the party hall, the house. The pool lies lengthwise and faces the garden like the
// house does. It is modelled in its own frame, measured from the night photo: z runs along its length with the ladder on the short
// near end (+z) and the children's end at -z, the waterfall wall on the long side at -x. `at` and the quarter turn place it in the
// grounds: ladder end to the left, children's end by the hall, waterfall at the back.
export const POOL = { at: [-36.3, -1.45], x0: -3.05, x1: 3.05, z0: -5.7, z1: 5.7, depth: 1.35, y: -0.1, kids: -2.75, ladder: -.27, lamps: [-1.5, 1.3, 4.1] };
POOL.rect = [POOL.at[0] - POOL.z1, POOL.at[0] - POOL.z0, POOL.at[1] + POOL.x0, POOL.at[1] + POOL.x1]; // in the grounds: x0, x1, z0, z1
export const FALL = { x: -3.35, z: .3, w: 1.05, y: 1.31 };
export const FIRE = { x: 14.4, y: .2, z: 5.4 };
export const HALL = { x0: -27.4, x1: -11, z0: -8.2, z1: 4.2 }; // entrance faces the garden like the house, solid wall towards the pool, stage at the back
export const GATE = { x: -10.2, z: 45.9 }; // main gate; an open road runs from it to the walks of the house and the hall
export const GROUND = { x0: -52, x1: 34, z0: -24, z1: 50 };
export const SUN = V(-0.6, 0.47, 0.66).normalize();

// average linear albedo of textured materials, used for bounced light
const AVG = { plaster: [.86, .85, .82], wood: [.27, .16, .08], pavers: [.33, .11, .08], gravel: [.17, .17, .18], chef: [.75, .62, .42], mural: [.08, .17, .06], wings: [.16, .07, .10], dash: [.04, .04, .037], bark: [.17, .13, .09], tiles: [.12, .13, .13], pooltile: [.12, .42, .42], broadleaf: [.06, .2, .04] };

export function buildScene() {
  seed = 7;
  const bags = {}, lamps = [], inst = {}, veg = {}, masks = [];
  const bag = (m) => bags[m] ??= { pos: [], nor: [], uv: [], tint: [], idx: [] };
  const _n = new THREE.Matrix3(), _v = V(0, 0, 0);

  function add(mat, geo, m, o = {}) {
    const b = bag(mat), t = srgb(o.tint || '#ffffff'), p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, base = b.pos.length / 3;
    _n.getNormalMatrix(m);
    const s = 1 / (o.uv || 2), j = o.jitter ? 1 + (rnd() - .5) * o.jitter : 1, ou = o.uv0 ?? rnd(), ov = o.uv0 ?? rnd();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      _v.set(x, y, z).applyMatrix4(m); b.pos.push(_v.x, _v.y, _v.z);
      _v.set(nx, ny, nz).applyMatrix3(_n).normalize(); b.nor.push(_v.x, _v.y, _v.z);
      if (o.keepUV) b.uv.push(uv.getX(i), uv.getY(i));
      else {
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        let u, w; if (ay >= ax && ay >= az) { u = x; w = z; } else if (ax >= az) { u = z; w = y; } else { u = x; w = y; }
        if (o.grain === 'y' && ay < .7) [u, w] = [w, u]; if (o.grain === 'z' && ay >= .7) [u, w] = [w, u];
        b.uv.push(u * s + ou, w * s + ov);
      }
      b.tint.push(Math.min(1, t[0] * j), Math.min(1, t[1] * j), Math.min(1, t[2] * j));
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) b.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < p.count; i++) b.idx.push(base + i);
  }
  const T = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : s);
  // nested transforms so furniture can be authored around its own origin
  const stack = [new THREE.Matrix4()];
  const at = (m, fn) => { stack.push(stack.at(-1).clone().multiply(m)); fn(); stack.pop(); };
  const put = (mat, g, m, o) => add(mat, g, stack.at(-1).clone().multiply(m), o);
  const box = (mat, x, y, z, w, h, d, o = {}) => { const s = o.seg || .5, k = (v) => Math.max(1, Math.min(60, Math.round(v / s))); put(mat, new THREE.BoxGeometry(w, h, d, k(w), k(h), k(d)), T(x, y, z, o.ry, o.rx, o.rz), o); };
  const soft = (mat, x, y, z, w, h, d, r, o = {}) => {
    let g = new RoundedBoxGeometry(w, h, d, o.q || 3, r); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4);
    if (o.puff) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i) / w * 2, Z = p.getZ(i) / d * 2, Y = p.getY(i); p.setY(i, Y + Math.sign(Y) * o.puff * (1 - X * X) * (1 - Z * Z)); } g.computeVertexNormals(); }
    put(mat, g, T(x, y, z, o.ry, o.rx, o.rz), o);
  };
  const cyl = (mat, x, y, z, r0, r1, h, o = {}) => put(mat, new THREE.CylinderGeometry(r1, r0, h, o.n || 12, o.hs || 1, !!o.open), T(x, y, z, o.ry, o.rx, o.rz), o);
  const ball = (mat, x, y, z, r, o = {}) => put(mat, new THREE.SphereGeometry(r, o.n || 10, o.m || 7), T(x, y, z, 0, 0, 0, V(1, o.sy || 1, 1)), o);
  const rod = (mat, a, b, r, o = {}) => { const d = b.clone().sub(a), L = d.length(), g = new THREE.CylinderGeometry(r, r, L, o.n || 5, 1, true), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.divideScalar(L)); put(mat, g, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), q, V(1, 1, 1)), o); };
  const beam = (mat, a, b, w, h, o = {}) => { const d = b.clone().sub(a), L = d.length(), m = new THREE.Matrix4().lookAt(b, a, V(0, 1, 0)); m.setPosition(a.clone().add(b).multiplyScalar(.5)); put(mat, new THREE.BoxGeometry(w, h, L, 1, 1, Math.max(1, Math.round(L / 1))), m, { grain: 'z', ...o }); };
  const lathe = (mat, pts, x, y, z, o = {}) => put(mat, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), o.n || 16), T(x, y, z), o);
  const lamp = (x, y, z, i, c = '#ffb870', o = {}) => { _v.set(x, y, z).applyMatrix4(stack.at(-1)); const k = lin(c); lamps.push({ p: [_v.x, _v.y, _v.z], c: [k.r * i, k.g * i, k.b * i], r: o.r || .12, day: o.day ? 1 : 0, halo: o.halo ?? .5 }); };
  const mask = (x0, x1, z0, z1) => { const m = stack.at(-1), c = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => V(x, 0, z).applyMatrix4(m)); masks.push([Math.min(...c.map((p) => p.x)), Math.max(...c.map((p) => p.x)), Math.min(...c.map((p) => p.z)), Math.max(...c.map((p) => p.z))]); };
  const grow = (k, p) => { const m = stack.at(-1), q = V(p[0], p[1], p[2]).applyMatrix4(m); (inst[k] ??= []).push([q.x, q.y, q.z, p[3] + Math.atan2(-m.elements[2], m.elements[0]), ...p.slice(4)]); }; // a plant or block at the current origin

  // wall along x (axis 'x') or z (axis 'z') with rectangular openings [a0,a1,y0,y1]
  function wall(mat, axis, c, a0, a1, y0, y1, th, holes = [], o = {}) {
    const cuts = [...new Set([a0, a1, ...holes.flatMap((h) => [h[0], h[1]])])].sort((p, q) => p - q);
    for (let i = 0; i < cuts.length - 1; i++) {
      const l = cuts[i], r = cuts[i + 1], mid = (l + r) / 2; let y = y0;
      const hs = holes.filter((h) => h[0] <= mid && h[1] >= mid).sort((p, q) => p[2] - q[2]);
      const seg = (b, t) => { if (t - b > .01) axis === 'x' ? box(mat, mid, (b + t) / 2, c, r - l, t - b, th, { uv0: 0, ...o }) : box(mat, c, (b + t) / 2, mid, th, t - b, r - l, { uv0: 0, ...o }); };
      for (const h of hs) { seg(y, h[2]); y = h[3]; } seg(y, y1);
    }
  }
  function polyGeo(pts, max = 1) { // planar convex polygon, subdivided so baked light has somewhere to live
    let tris = []; for (let i = 1; i < pts.length - 1; i++) tris.push([pts[0], pts[i], pts[i + 1]]);
    for (let k = 0; k < 5; k++) { const nx = []; let any = false; for (const [a, b, c] of tris) { const l = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)], m = Math.max(...l); if (m <= max) { nx.push([a, b, c]); continue; } any = true; const i = l.indexOf(m), P = [[a, b, c], [b, c, a], [c, a, b]][i], q = P[0].clone().add(P[1]).multiplyScalar(.5); nx.push([P[0], q, P[2]], [q, P[1], P[2]]); } tris = nx; if (!any) break; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat().flatMap((p) => [p.x, p.y, p.z]), 3)); g.computeVertexNormals(); return g;
  }
  const flip = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) { const x = [p.getX(i), p.getY(i), p.getZ(i)]; p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)); p.setXYZ(i + 1, ...x); } g.computeVertexNormals(); return g; };
  const I4 = new THREE.Matrix4();
  // standing-seam metal roof plane; pts[0]->pts[1] is the eave, seen from outside counter-clockwise
  function roof(pts, o = {}) {
    const g = polyGeo(pts, 1.4), tint = o.tint || '#3f7f78'; put('metal', g, I4, { tint });
    const under = flip(polyGeo(pts.map((p) => p.clone().add(V(0, -.06, 0))), 1)); put(o.under || 'plaster', under, I4, { tint: o.underTint || '#f3efe6', uv: 2 });
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; if (i && o.trim === undefined) break; beam('metal', p.clone().add(V(0, -.015, 0)), q.clone().add(V(0, -.015, 0)), .06, .15, { tint }); }
    const e = pts[1].clone().sub(pts[0]).normalize(), n = e.clone().cross(pts[2].clone().sub(pts[1])).normalize(), up = n.clone().cross(e), P = pts.map((p) => { const d = p.clone().sub(pts[0]); return [d.dot(e), d.dot(up)]; });
    const L = Math.max(...P.map((p) => p[0])), L0 = Math.min(...P.map((p) => p[0])), st = o.rib || .42;
    for (let u = L0 + st / 2; u < L; u += st) { const ys = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[0] <= u) !== (b[0] <= u)) ys.push(a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0])); } if (ys.length < 2) continue; const lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo < .2) continue; const w = (v) => pts[0].clone().addScaledVector(e, u).addScaledVector(up, v).addScaledVector(n, .022); const m = new THREE.Matrix4().makeBasis(e, n, up.clone().negate()); m.setPosition(w((lo + hi) / 2)); put('metal', new THREE.BoxGeometry(.035, .045, hi - lo, 1, 1, Math.max(1, Math.round((hi - lo) / 1.6))), m, { tint }); }
  }
  function curtain(mat, x0, x1, y0, y1, z, o = {}) { // pleated cloth, local x/y plane
    const w = x1 - x0, folds = o.folds || Math.max(3, Math.round(Math.abs(w) * 7)), nx = folds * 5, ny = o.ny || 5, g = new THREE.PlaneGeometry(w, y1 - y0, nx, ny), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + .5, v = p.getY(i) / (y1 - y0) + .5, a = (o.amp || .055) * (.55 + .45 * (1 - v)); p.setZ(i, Math.sin(u * folds * 6.283 + Math.sin(v * 3 + u * 9) * .35) * a); if (o.tie) { const q = Math.exp(-((v - .38) ** 2) / .035), side = o.tie > 0 ? 1 : 0; p.setX(i, p.getX(i) + ((side - u) * w) * q * .62); } }
    g.computeVertexNormals(); put(mat, g, T((x0 + x1) / 2, (y0 + y1) / 2, z, o.ry || 0), { ...o });
  }

  /* ───────── furniture ───────── */
  const chair = (x, z, ry, o = {}) => at(T(x, o.y || 0, z, ry), () => {
    const c = o.tint || '#efe9dc', m = o.mat || 'paint';
    for (const [a, b] of [[-.19, .19], [.19, .19]]) rod(m, V(a, 0, b), V(a * .95, .44, b), .017, { tint: c });
    for (const a of [-.19, .19]) { rod(m, V(a, 0, -.21), V(a, .46, -.18), .017, { tint: c }); rod(m, V(a, .46, -.18), V(a * .92, .92, -.26), .017, { tint: c }); }
    soft(m, 0, .455, 0, .43, .035, .42, .015, { tint: c, q: 1 }); soft('fabric', 0, .49, .005, .4, .05, .38, .02, { tint: o.cushion || '#f7f3ea', q: 1 });
    rod(m, V(-.18, .9, -.255), V(.18, .9, -.255), .02, { tint: c }); rod(m, V(-.18, .52, -.19), V(.17, .88, -.25), .011, { tint: c }); rod(m, V(.18, .52, -.19), V(-.17, .88, -.25), .011, { tint: c });
  });
  const clothTable = (x, z, r, tint, o = {}) => at(T(x, o.y || 0, z, rnd() * 6), () => {
    const n = 48, g = new THREE.CylinderGeometry(r, r, .74, n, 5, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), v = .5 - p.getY(i) / .74, k = r * (1 + v * .1 + Math.sin(a * 11 + Math.sin(a * 3) * 1.4) * .055 * v); p.setX(i, Math.cos(a) * k); p.setZ(i, Math.sin(a) * k); }
    g.computeVertexNormals(); put('fabric', g, T(0, .38, 0), { tint }); put('fabric', new THREE.CircleGeometry(r, n), T(0, .75, 0, 0, -Math.PI / 2), { tint });
  });
  const pillow = (x, y, z, w, d, o = {}) => soft('fabric', x, y, z, w, .1, d, .05, { puff: .06, q: 3, ...o });
  const pot = (x, y, z, r, h, tint = '#e9e3d6', mat = 'paint') => lathe(mat, [[0, 0], [r * .72, 0], [r * .8, h * .1], [r, h * .8], [r * 1.02, h], [r * .9, h], [r * .88, h * .85], [0, h * .85]], x, y, z, { tint });
  const lantern = (x, y, z, o = {}) => at(T(x, y, z), () => { // brass hurricane lantern, as hung on the eaves
    const c = '#8a6a35'; cyl('metal', 0, -.02, 0, .035, .02, .05, { tint: c, n: 8 }); rod('metal', V(0, 0, 0), V(0, o.drop || .35, 0), .004, { tint: '#222222', n: 3 });
    cyl('metal', 0, -.07, 0, .075, .035, .06, { tint: c, n: 10 }); cyl('metal', 0, -.36, 0, .085, .075, .07, { tint: c, n: 10 }); for (let i = 0; i < 4; i++) { const a = i * 1.571 + .78; rod('metal', V(Math.cos(a) * .07, -.34, Math.sin(a) * .07), V(Math.cos(a) * .06, -.09, Math.sin(a) * .06), .004, { tint: c, n: 3 }); }
    ball('glow', 0, -.21, 0, .035, { tint: '#ffb45e', n: 8, m: 6 }); lathe('glass', [[.035, -.33], [.068, -.25], [.06, -.16], [.04, -.1]], 0, 0, 0, { n: 10 }); lamp(0, -.21, 0, o.i || 1.5, '#ff9f48', { r: .06, halo: .5 });
  });
  const bulb = (x, y, z, o = {}) => { ball('glow', x, y, z, o.s || .032, { tint: '#ffd08a', n: 6, m: 5, sy: 1.25 }); };
  function festoon(a, b, sag, n, o = {}) { // string of bulbs on a catenary
    let prev = null; const pts = []; const N = Math.max(8, n);
    for (let i = 0; i <= N; i++) { const t = i / N, p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t); if (prev) rod('paint', prev, p, .007, { tint: '#1b1b1a', n: 3 }); prev = p; if (i && i < N) pts.push(p); }
    pts.forEach((p, i) => { rod('paint', p, V(p.x, p.y - .06, p.z), .014, { tint: '#1b1b1a', n: 4 }); bulb(p.x, p.y - .095, p.z); festoonBulbs.push(V(p.x, p.y - .095, p.z).applyMatrix4(stack.at(-1)).toArray()); if (i % 2 === (o.odd || 0)) lamp(p.x, p.y - .12, p.z, o.i || .85, '#ffb161', { r: .1, halo: 0 }); });
  }
  const festoonBulbs = [];

  /* ───────── paths ───────── */
  const kerb = (x, z, w, d) => box('plaster', x, .03, z, w, .1, d, { tint: '#8f8b80', seg: .8 });
  const paver = (x0, x1, z0, z1) => { box('pavers', (x0 + x1) / 2, .02, (z0 + z1) / 2, x1 - x0, .06, z1 - z0, { uv: 1.6, uv0: 0, seg: .4 }); mask(x0 - .15, x1 + .15, z0 - .1, z1 + .1); };
  // two straight walks from a crossing path, one to the front steps of the house and one to the steps of the hall; right to the campfire
  const PW = 1.1, CZ0 = 13.2, CZ1 = 15.1, HX = (HALL.x0 + HALL.x1) / 2, HL = HX - PW, HR = HX + PW, run = (x0, x1, z) => kerb((x0 + x1) / 2, z, x1 - x0, .12), side = (x, z0, z1) => kerb(x, (z0 + z1) / 2, .12, z1 - z0);
  paver(-PW, PW, 3.2, CZ0); paver(HL, 10.6, CZ0, CZ1); for (const s of [-1, 1]) side(s * (PW + .06), 3.4, CZ0); run(HR, -PW, CZ0 - .06); run(PW, 10.6, CZ0 - .06); run(HL, 10.6, CZ1 + .06);
  paver(HL, HR, 7.7, CZ0); side(HL - .06, 7.7, CZ1); side(HR + .06, 7.7, CZ0);
  // along the front of the hall to the pool's own way in, and a walk between the pool and the wings
  const PX = POOL.at[0] + .1, WX = HALL.x0 - .45, DX = POOL.at[0] + 6.7; paver(PX, HX + 3.4, 5.9, 7.7); paver(HX - 3.4, HX + 3.4, 5, 5.9); paver(PX, PX + 2, 4.2, 5.9); paver(DX, WX, -8.6, 5.9);
  run(PX, HL, 7.76); run(HR, HX + 3.4, 7.76); side(HX + 3.46, 5.2, 7.7); run(WX, HX - 3.4, 5.84); side(PX - .06, 4.2, 7.7); side(PX + 2.06, 4.2, 5.9); run(PX + 2, DX, 5.84); side(DX - .06, 4.2, 5.9); side(DX - .06, -8.6, -6.4); run(DX, WX, -8.66);
  box('pavers', 0, .015, 2.6, 13.5, .06, 1.6, { uv: 1.6, uv0: 0, seg: .4 }); mask(-6.9, 6.9, 0, 3.4);
  const slabs = (pts) => pts.forEach(([x, z, w = 1.05, d = .8, ry = 0]) => { soft('plaster', x, .03, z, w, .07, d, .015, { tint: '#b9b3a4', q: 1, ry: ry + (rnd() - .5) * .08, jitter: .16, uv: 1.4 }); mask(x - w / 2, x + w / 2, z - d / 2, z + d / 2); });
  slabs(Array.from({ length: 9 }, (_, i) => [6.9 + i * .28, 24.6 + i * 1.22, 1.15, .8, -.2])); slabs(Array.from({ length: 4 }, (_, i) => [7.2 + i * .85, 12.4 - i * .72, .8, .9, .7]));

  /* ───────── the house (from the front photo) ───────── */
  {
    const W = '#fbf8f1';
    box('plaster', 0, .2, -4, 12.2, .5, 8.2, { tint: '#d9d2c4', seg: .6 });
    for (let i = 0; i < 3; i++) box('gloss', 0, .075 + i * .15, 2.5 - i * .32, 6.6 - i * .1, .15, .34 + (i === 2 ? .3 : 0), { tint: '#1d1f1e', seg: .5 });
    box('gloss', 0, .3, .9, 6.5, .3, 1.9, { tint: '#2a2c2b', seg: .5 });
    wall('plaster', 'x', 0, -6, 6, .45, 3.2, .2, [[-2, -1, .45, 2.65], [1, 2, .45, 2.65], [-2.72, -2.28, .75, 2.6], [2.28, 2.72, .75, 2.6], [-5.1, -4.3, .95, 2.6], [4.3, 5.1, .95, 2.6]], { tint: W });
    wall('plaster', 'x', 0, -6, 6, 3.2, 6.15, .2, [[-2.75, -.35, 3.4, 5.6], [.35, 2.75, 3.4, 5.6], [-5, -4.45, 3.7, 5.55], [4.45, 5, 3.7, 5.55]], { tint: W });
    wall('plaster', 'z', -6, -8, 0, .45, 6.15, .2, [[-5.4, -4.2, 4.1, 5.5]], { tint: W, seg: .2 }); wall('plaster', 'z', 6, -8, 0, .45, 6.15, .2, [], { tint: W }); wall('plaster', 'x', -8, -6, 6, .45, 6.15, .2, [], { tint: W });
    box('plaster', 0, 3.28, 0.14, 12.5, .13, .14, { tint: W, seg: .5 });
    // portico + balcony
    for (const x of [-2.98, 0, 2.98]) { box('plaster', x, 1.8, 1.65, .34, 2.75, .34, { tint: W, seg: .45 }); box('plaster', x, 4.75, 1.65, .34, 2.75, .34, { tint: W, seg: .45 }); }
    box('plaster', 0, 3.27, .95, 6.45, .26, 1.85, { tint: W, seg: .4 }); box('plaster', 0, 5.88, 1.65, 6.3, .52, .34, { tint: W, seg: .4 }); box('plaster', 0, 3.0, 1.65, 6.3, .32, .32, { tint: W, seg: .4 });
    for (const x of [-2.98, 2.98]) box('plaster', x, 5.88, .8, .32, .52, 1.6, { tint: W, seg: .4 });
    box('wood', 0, 3.41, .85, 5.9, .03, 1.5, { tint: '#c9a27a', seg: .5 });
    for (const y of [4.38, 3.55]) box('gloss', 0, y, 1.72, 5.7, .065, .065, { tint: '#1f7a48', seg: 1 });
    for (let x = -2.72; x < 2.75; x += .125) if (Math.abs(x) > .17) box('gloss', x, 3.96, 1.72, .022, .82, .022, { tint: '#1c5c3a', seg: 2 });
    // sliding doors with patterned curtains drawn behind them
    const frame = (x0, x1, y0, y1, z, t = '#efe6cd') => { box('paint', (x0 + x1) / 2, y1 - .04, z, x1 - x0, .08, .14, { tint: t, seg: 1 }); for (const x of [x0 + .04, x1 - .04]) box('paint', x, (y0 + y1) / 2, z, .08, y1 - y0, .14, { tint: t, seg: .8 }); };
    for (const s of [-1, 1]) { frame(s * 1.55 - 1.2, s * 1.55 + 1.2, 3.4, 5.6, 0, '#efe6cd'); for (const q of [-.4, .4]) box('paint', s * 1.55 + q, 4.5, 0, .07, 2.2, .1, { tint: '#efe6cd' }); box('glass', s * 1.55, 4.5, .02, 2.3, 2.1, .01, { seg: 2 }); }
    curtain('win', .42, 2.68, 3.42, 5.55, -.12, { tint: '#8a6647', amp: .05 }); curtain('win', -2.68, -.42, 3.42, 5.55, -.12, { tint: '#8a6647', amp: .05 });
    // ground floor doors and louvred windows
    for (const s of [-1, 1]) {
      const x = s * 1.5; frame(x - .5, x + .5, .45, 2.65, .02, '#f2eee4'); at(T(x - .42, 0, .03), () => { box('paint', .42, 1.52, 0, .84, 2.1, .05, { tint: '#f6f2e8', seg: .5 }); for (const [yy, hh] of [[.98, .7], [1.98, .9]]) for (const xx of [.22, .62]) soft('paint', xx, yy, .03, .27, hh, .03, .012, { tint: '#ece6d8', q: 1 }); ball('metal', .78, 1.4, .05, .03, { tint: '#c9a85c', n: 8 }); });
      for (const [a, b, y0, y1] of [[s * 2.5 - .22, s * 2.5 + .22, .75, 2.6], [s * 4.7 - .4, s * 4.7 + .4, .95, 2.6], [s * 4.725 - .275, s * 4.725 + .275, 3.7, 5.55]]) { frame(a, b, y0, y1, .02, '#f2eee4'); put('win', new THREE.PlaneGeometry(b - a - .1, y1 - y0 - .06), T((a + b) / 2, (y0 + y1) / 2, -.03), { tint: '#8a7455' }); for (let y = y0 + .12; y < y1 - .1; y += .14) box('paint', (a + b) / 2, y, .03, b - a - .12, .012, .05, { tint: '#ffffff', seg: 3 }); }
      lamp(s * 2.5, 1.7, .25, .9, '#ffb870', { r: .3, halo: 0 }); lamp(s * 4.7, 1.7, .3, 1.2, '#ffb870', { r: .3, halo: 0 }); lamp(s * 4.72, 4.6, .3, .9, '#ffb870', { r: .3, halo: 0 });
      cyl('metal', s * .72, 2.35, .16, .05, .05, .22, { tint: '#8a6a35' }); ball('glow', s * .72, 2.35, .2, .04, { tint: '#ffcf8c' }); lamp(s * .72, 2.3, .34, 2.2, '#ffb870', { r: .06, halo: .55 });
      cyl('glow', s * 1.5, 5.6, .85, .09, .09, .02, { tint: '#ffe0b0' }); lamp(s * 1.5, 5.5, .85, 3, '#ffc27e', { halo: .35 });
    }
    for (const s of [-1, 1]) lamp(s * 1.55, 4.5, .35, 1.9, '#ffb067', { r: .5, halo: 0 }); cyl('glow', 0, 2.8, .85, .1, .1, .02, { tint: '#ffe0b0' }); lamp(0, 2.7, .85, 3.4, '#ffc27e', { halo: .3 });
    // roofs: main hip and the gabled porch roof with its white fretwork
    const e = 6.12, y1 = 8.35, a = V(-7, e, .9), b = V(7, e, .9), c = V(7, e, -8.9), d = V(-7, e, -8.9), r0 = V(-2.4, y1, -4), r1 = V(2.4, y1, -4);
    const HR = { tint: '#a9d0c5' }; roof([a, b, r1, r0], HR); roof([b, c, r1], HR); roof([c, d, r0, r1], HR); roof([d, a, r0], HR);
    const p0 = V(-3.9, 6.14, 2.75), p1 = V(3.9, 6.14, 2.75), g0 = V(-.95, 7.92, 1.05), g1 = V(.95, 7.92, 1.05), t = V(0, 8.62, 1.05), k = V(0, 8.62, -3.9);
    roof([p0, p1, g1, g0], HR); roof([p1, V(3.9, 6.14, -1.5), k, t, g1], HR); roof([V(-3.9, 6.14, -1.5), p0, g0, t, k], HR);
    put('paint', polyGeo([g0.clone().add(V(.08, 0, -.05)), g1.clone().add(V(-.08, 0, -.05)), t.clone().add(V(0, -.06, -.05))], .5), I4, { tint: '#fdfcf8' });
    for (let i = -5; i <= 5; i++) { const x = i * .16, h = .7 * (1 - Math.abs(x) / .95); if (h > .08) box('paint', x, 7.92 + h / 2, 1.09, .05, h, .04, { tint: '#ffffff', seg: 1 }); }
    beam('paint', g0.clone().add(V(-.1, -.02, .06)), t.clone().add(V(0, .05, .06)), .06, .12, { tint: '#ffffff' }); beam('paint', g1.clone().add(V(.1, -.02, .06)), t.clone().add(V(0, .05, .06)), .06, .12, { tint: '#ffffff' }); lathe('paint', [[.0, .42], [.02, .3], [.05, .2], [.02, .12], [.06, 0]], 0, 8.6, 1.08, { tint: '#ffffff', n: 8 });
    for (const [q, w] of [[a, b], [b, c], [d, a], [p0, p1], [p1, V(3.9, 6.14, .9)], [V(-3.9, 6.14, .9), p0]]) beam('paint', q.clone().add(V(0, -.09, 0)), w.clone().add(V(0, -.09, 0)), .05, .2, { tint: '#fbf9f3' });
  }

  /* ───────── lawn: gazebo, swings, tree bed and painted wall. Positions are read off the resort's own photos. ───────── */
  const bench = (x, z, ry, w, o = {}) => at(T(x, o.y || 0, z, ry), () => { // slatted metal bench, back at -z
    const c = o.tint || '#1d2b23', m = o.mat || 'paint'; for (let i = 0; i < 5; i++) box(m, 0, .45, -.18 + i * .1, w, .025, .06, { tint: c, seg: .8 }); for (let i = 0; i < 6; i++) box(m, 0, .54 + i * .085, -.25 - i * .018, w, .05, .022, { tint: c, seg: .8 });
    for (const s of [-1, 1]) { const X = s * (w / 2 - .03); if (!o.hung) { rod(m, V(X, .02, .24), V(X, .62, .22), .018, { tint: c, n: 4 }); rod(m, V(X, .02, -.3), V(X, .45, -.22), .018, { tint: c, n: 4 }); rod(m, V(X, .02, -.3), V(X, .02, .24), .018, { tint: c, n: 4 }); } rod(m, V(X, .45, -.22), V(X, 1.0, -.35), .018, { tint: c, n: 4 }); rod(m, V(X, .64, .22), V(X, .66, -.28), .02, { tint: c, n: 4 }); if (o.hung) { rod(m, V(X, .45, .22), V(X, .64, .22), .018, { tint: c, n: 4 }); rod(m, V(X, .44, .24), V(X, .44, -.24), .022, { tint: c, n: 4 }); } }
  });
  const chain = (a, b) => { const d = b.clone().sub(a), n = Math.max(2, Math.round(d.length() / .062)); for (let i = 0; i < n; i++) { const p = a.clone().addScaledVector(d, (i + .5) / n), g = new THREE.TorusGeometry(.021, .0052, 4, 7); g.scale(1, 1.9, 1); put('metal', g, T(p.x, p.y, p.z, i % 2 ? .6 : 2.17), { tint: '#b9bdb8' }); } };
  const aframe = (L, H, c = '#1f7a48') => { // green box-section swing frame, beam along x
    beam('gloss', V(-L / 2 - .08, H, 0), V(L / 2 + .08, H, 0), .1, .11, { tint: c }); for (const s of [-1, 1]) { for (const q of [-1, 1]) { beam('gloss', V(s * L / 2, 0, q * .78), V(s * L / 2, H - .03, q * .03), .085, .1, { tint: c }); soft('plaster', s * L / 2, .02, q * .79, .34, .1, .3, .04, { tint: '#b7ac97', q: 1 }); } beam('gloss', V(s * L / 2, H * .77, -.2), V(s * L / 2, H * .77, .2), .06, .07, { tint: c }); }
  };
  {
    const gx = 2.1, gz = 18.3; mask(gx - 2.15, gx + 2.15, gz - 2, gz + 2);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) box('plaster', gx - 1.8 + i * .6, .05, gz - 1.5 + j * .6, .588, .12, .588, { tint: '#c3bcae', jitter: .12, seg: .3, uv: 1.2 }); box('plaster', gx, .03, gz, 4.3, .08, 3.7, { tint: '#8f887a', seg: .8 });
    at(T(gx, .1, gz), () => {
      box('paint', 0, 1.55, 0, .13, 3.1, .13, { tint: '#141715', seg: .4 }); const e = 2.24, r = 2.45, A = [V(-r, e, r), V(r, e, r), V(r, e, -r), V(-r, e, -r)], P = V(0, 3.24, 0);
      for (let i = 0; i < 4; i++) { roof([A[i], A[(i + 1) % 4], P], { tint: '#938d82', under: 'paint', underTint: '#34362f', rib: .2 }); beam('metal', A[i].clone().add(V(0, .04, 0)), P.clone().add(V(0, .05, 0)), .16, .04, { tint: '#7d786d' }); beam('paint', V(0, 2.0, 0), A[i].clone().multiplyScalar(.93).setY(e + .05), .05, .06, { tint: '#1a1d1b' }); const m = A[i].clone().add(A[(i + 1) % 4]).multiplyScalar(.5); beam('paint', V(0, 2.0, 0), m.setY(e + .02).multiply(V(.93, 1, .93)), .045, .055, { tint: '#1a1d1b' }); beam('paint', A[i].clone().multiply(V(.62, 1, .62)).setY(e + .32), A[(i + 1) % 4].clone().multiply(V(.62, 1, .62)).setY(e + .32), .04, .05, { tint: '#1a1d1b' }); }
      soft('metal', 0, 3.27, 0, .4, .07, .4, .03, { tint: '#524f48', q: 1 });
      box('gloss', 0, .73, 0, 1.7, .04, .9, { tint: '#7d3328', seg: .3 }); for (const x of [-.7, .7]) for (const z of [-.36, .36]) rod('paint', V(x, 0, z), V(x, .72, z), .02, { tint: '#1d2b23' });
      for (const x of [-.62, .62]) { bench(x, 1.02, Math.PI, 1.18); bench(x, -1.02, 0, 1.18); } bench(-1.42, 0, Math.PI / 2, .56); bench(1.42, 0, -Math.PI / 2, .56);
      for (const s of [-1, 1]) { cyl('glow', s * .55, 2.46, 0, .075, .075, .05, { tint: '#ffd9a0', n: 12 }); lamp(s * .55, 2.3, 0, 3.1, '#ffbd78', { r: .12, halo: .42 }); }
    });
    // bench swing and round swing, facing the gazebo
    at(T(-1.75, 0, 21.2, -.88), () => { aframe(2.5, 2.42); mask(-1.3, 1.3, -.8, .8); bench(0, 0, 0, 1.5, { hung: 1, y: .06, tint: '#1f7a48', mat: 'gloss' }); for (const s of [-1, 1]) { chain(V(s * .62, 2.36, 0), V(s * .72, .72, .2)); chain(V(s * .62, 2.36, 0), V(s * .72, .74, -.24)); } });
    at(T(1.5, 0, 24.9, -.37), () => {
      aframe(2.5, 2.46); mask(-1.3, 1.3, -.8, .8); chain(V(0, 2.4, 0), V(0, 2.12, 0)); const R = .93, y = 1.17, c = '#1f7a48';
      for (const z of [-.34, .34]) put('gloss', new THREE.TorusGeometry(R, .024, 7, 44), T(0, y, z), { tint: c }); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.2832; rod('gloss', V(Math.cos(a) * R, y + Math.sin(a) * R, -.34), V(Math.cos(a) * R, y + Math.sin(a) * R, .34), i % 3 ? .007 : .017, { tint: c, n: 4 }); }
      for (const z of [-.17, 0, .17]) put('gloss', new THREE.TorusGeometry(R, .006, 4, 36), T(0, y, z), { tint: c });
      for (let i = 0; i < 5; i++) { const a = -2.0 + i * .46; soft('fabric', Math.cos(a) * (R - .075), y + Math.sin(a) * (R - .075), 0, .43, .09, .6, .035, { tint: '#3c4145', rz: a + Math.PI / 2, q: 2 }); }
    });
    // leaning tree in its low concrete ring
    const ring = (x, z, r) => { lathe('plaster', [[r + .13, 0], [r + .13, .4], [r, .4], [r, 0]], x, 0, z, { tint: '#b5ab98', n: 40 }); put('terra', new THREE.CircleGeometry(r, 28), T(x, .22, z, 0, -Math.PI / 2), { tint: '#6b4028' }); mask(x - r, x + r, z - r, z + r); }; ring(5, 22.2, 1.35); ring(3.45, 23.15, .72);
    const limb = (p) => { for (let i = 0; i < p.length - 1; i++) { const [a, ra] = p[i], [b, rb] = p[i + 1], d = b.clone().sub(a), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()); put('bark', new THREE.CylinderGeometry(rb, ra, d.length() * 1.04, 11, 3, true), new THREE.Matrix4().compose(a.clone().addScaledVector(d, .5), q, V(1, 1, 1)), { uv: 1.1, uv0: 0 }); } };
    limb([[V(5.05, .1, 22.3), .27], [V(4.95, .9, 22.2), .22], [V(4.6, 2, 21.95), .195], [V(4.0, 3.2, 21.6), .17], [V(3.75, 4.6, 21.5), .13], [V(3.9, 6.4, 21.4), .08]]); limb([[V(4.05, 3.1, 21.62), .13], [V(3, 3.75, 21.5), .1], [V(1.9, 3.95, 21.6), .075], [V(.9, 4.4, 21.9), .05]]); limb([[V(4.65, 1.95, 21.98), .13], [V(5.4, 3.4, 22.4), .1], [V(6.3, 4.6, 22.9), .07], [V(6.9, 5.8, 23), .05]]);
    for (const [x, y, z, s] of [[.7, 4.2, 21.9, 1.5], [1.6, 4.5, 21.2, 1.7], [2.4, 4.3, 22.5, 1.5], [3.1, 5.2, 20.9, 1.9], [3.7, 6.2, 21.7, 2.2], [4.6, 5.4, 20.7, 1.8], [4.7, 6.9, 21.9, 2.2], [5.6, 5.0, 23.3, 1.8], [6.4, 4.9, 22.3, 1.7], [6.9, 5.9, 23.2, 2.1], [5.7, 6.3, 22.7, 2.2], [2.6, 5.9, 22.2, 1.9], [7.4, 5.1, 23.9, 1.5], [3.5, 4.3, 23, 1.2]]) grow('bush', [x, y, z, rnd() * 6, s]);
    lamp(4.2, .55, 21.4, 2.4, '#ffd09a', { halo: 0, r: .12 }); cyl('metal', 4.2, .3, 21.35, .05, .06, .2, { tint: '#23352b', n: 8 });
    // painted wall along the right-hand boundary, on its dark rubble plinth
    const wx = 10.2, a = 15.8, b = 28.6, zc = (a + b) / 2, L = b - a; mask(wx - .5, wx + .6, a - .4, b + .4);
    box('gravel', wx + .16, .38, zc, .5, .78, L, { tint: '#5d6663', uv: 4.4, seg: .4 }); box('plaster', wx + .2, 1.56, zc, .26, 1.64, L, { tint: '#2f5f3c', seg: .5 }); box('plaster', wx + .19, 2.4, zc, .32, .07, L, { tint: '#8fb56a', seg: .5 }); put('mural', new THREE.PlaneGeometry(L, 1.55, 44, 6), T(wx + .06, 1.57, zc, -Math.PI / 2), { keepUV: true });
    for (const z of [a - .1, b + .1]) { box('plaster', wx + .14, .5, z, .46, 1, .46, { tint: '#20302a', seg: .4 }); box('plaster', wx + .14, 1.78, z, .44, 1.56, .44, { tint: '#3f7d48', seg: .4 }); }
    for (let z = a + 1; z < b; z += 2.2) { cyl('metal', wx - .42, .1, z, .045, .06, .18, { tint: '#23352b', n: 8 }); cyl('glow', wx - .42, .2, z, .04, .04, .02, { tint: '#ffe0b0', n: 8 }); lamp(wx - .5, .3, z, 2.3, '#ffd6a0', { r: .14, halo: .12 }); }
    rod('metal', V(9.55, 0, 20.9), V(9.55, .82, 20.9), .028, { tint: '#8d948f' }); lathe('gloss', [[0, .8], [.1, .8], [.24, .9], [.27, .97], [.25, .97], [.2, .9], [0, .86]], 9.55, 0, 20.9, { tint: '#f7f6f1', n: 20 }); rod('metal', V(9.78, .95, 20.9), V(9.7, 1.12, 20.9), .012, { tint: '#c9cfcb' });
  }

  /* ───────── pool with the waterfall wall, to the left of the hall ───────── */
  at(T(POOL.at[0], 0, POOL.at[1], -Math.PI / 2), () => {
    const { x0, x1, z0, z1, depth: D } = POOL, st = '#cfc5b1', cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, FX = FALL.x, WZ = FALL.z, KZ = POOL.kids, SX = x0 - 1.9; mask(SX - .4, x1 + 2.7, z0 - 1.1, z1 + 2.8);
    const deck = (a, b, c, d) => { for (let x = a; x < b - .01; x += 1) for (let z = c; z < d - .01; z += 1) { const w = Math.min(1, b - x), h = Math.min(1, d - z); box('plaster', x + w / 2, .035, z + h / 2, w - .014, .07, h - .014, { tint: st, jitter: .1, seg: .5, uv: 1.6 }); } box('plaster', (a + b) / 2, 0, (c + d) / 2, b - a, .06, d - c, { tint: '#7f796b', seg: 1 }); };
    deck(SX, x1 + 2.6, z1 + .3, z1 + 2.7); deck(x1 + .3, x1 + 2.6, z0 - 1, z1 + .3); deck(SX, x1 + .3, z0 - 1, z0 - .3); deck(SX, x0 - .3, z0 - .3, z1 + .3);
    for (const [x, z, w, d] of [[cx, z0 - .14, x1 - x0 + .62, .34], [cx, z1 + .14, x1 - x0 + .62, .34], [x0 - .14, cz, .34, z1 - z0], [x1 + .14, cz, .34, z1 - z0]]) soft('plaster', x, .06, z, w, .08, d, .03, { tint: '#ece4d3', q: 2, seg: .5 });
    const face = (w, h, m) => put('pooltile', new THREE.PlaneGeometry(w, h, Math.ceil(w / .5), Math.ceil(h / .35)), m, { uv: 1.6, uv0: 0 });
    face(x1 - x0, z1 - z0, T(cx, -D, cz, 0, -Math.PI / 2)); face(x1 - x0, D + .05, T(cx, -D / 2 + .02, z0)); face(x1 - x0, D + .05, T(cx, -D / 2 + .02, z1, Math.PI)); face(z1 - z0, D + .05, T(x0, -D / 2 + .02, cz, Math.PI / 2)); face(z1 - z0, D + .05, T(x1, -D / 2 + .02, cz, -Math.PI / 2));
    for (const z of POOL.lamps) for (const [x, s] of [[x0 + .03, 1], [x1 - .03, -1]]) lamp(x + s * .25, -.62, z, 2.9, '#6df5cc', { r: .2, halo: 0 }); for (const s of [-1, 1]) lamp(cx + s * 1.4, -.3, KZ - 1.2, 2.6, '#cfeaff', { r: .2, halo: 0 });
    // rail between the main pool and the children's end
    const CH = '#dfe5e3'; for (const y of [.3, -.02]) rod('metal', V(x0 + .05, y, KZ), V(x1 - .05, y, KZ), .021, { tint: CH, n: 8 }); for (let x = x0 + .3; x < x1; x += .3) rod('metal', V(x, -.3, KZ), V(x, .3, KZ), .013, { tint: CH, n: 6 });
    // ladder handles: foot 11 cm behind the edge, leaning back over the deck, round the top and straight down into the water
    for (const x of [POOL.ladder, POOL.ladder + .55]) { const p = (d, y) => V(x, y, z1 + d), c = new THREE.CatmullRomCurve3([p(.12, .09), p(.13, .2), p(.29, .4), p(.4, .56), p(.33, .71), p(.17, .77), p(.01, .69), p(-.12, .5), p(-.16, .36), p(-.16, .1), p(-.16, -.35), p(-.16, -.95)], false, 'centripetal'); put('metal', new THREE.TubeGeometry(c, 60, .024, 12), I4, { tint: '#b4d3e8' }); lathe('metal', [[.0, .035], [.045, .035], [.07, .012], [.075, 0]], x, .1, z1 + .12, { tint: '#b4d3e8', n: 20 }); }
    for (const y of [-.16, -.42, -.68]) { box('metal', POOL.ladder + .275, y, z1 - .17, .53, .03, .1, { tint: '#5d6765', seg: .3 }); }
    // stepped waterfall wall: tiled stone, warm light under the coping, green light behind the water
    at(T(FX, 0, WZ, Math.PI / 2, 0, 0, V(.5, .64, .5)), () => {
      const hAt = (x) => { const q = Math.abs(x); return q > 2.95 ? 1.1 : 1.1 + 1.13 * Math.sqrt(Math.max(0, 1 - ((q - 1.77) / 1.18) ** 2)); };
      const front = (xs, hs, z = 0) => { const M = 9, pos = [], id = []; xs.forEach((x, i) => { for (let j = 0; j <= M; j++) pos.push(x, hs[i] * j / M, z); }); for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < M; j++) { const k = i * (M + 1) + j; id.push(k, k + M + 1, k + 1, k + M + 1, k + M + 2, k + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(id); g.computeVertexNormals(); put('dash', g, I4, { uv: 2.9, uv0: 0 }); };
      const arc = Array.from({ length: 11 }, (_, i) => 1.77 + 1.18 * Math.cos(i / 10 * Math.PI / 2)), seq = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
      front(seq(-3.8, -2.95, 3), Array(4).fill(1.1)); front(arc.map((x) => -x), arc.map(hAt)); front(seq(-1.77, 1.77, 12), Array(13).fill(2.55)); front([...arc].reverse(), [...arc].reverse().map(hAt)); front(seq(2.95, 3.8, 3), Array(4).fill(1.1));
      for (const s of [-1, 1]) { box('dash', s * 3.79, .55, -.28, .02, 1.1, .56, { uv: 2.9 }); box('dash', s * 1.76, 2.39, -.28, .02, .32, .56, { uv: 2.9 }); }
      box('plaster', 0, .55, -.58, 7.6, 1.1, .04, { tint: '#3a3833', seg: 1 }); box('plaster', 0, 1.7, -.58, 3.6, 1.7, .04, { tint: '#3a3833', seg: 1 });
      const C = '#d8ccb4', G = '#ffab45', top = (p, q) => { beam('plaster', p.clone().setZ(-.24), q.clone().setZ(-.24), .7, .085, { tint: C }); const d = q.clone().sub(p).normalize(), n = V(d.y, -d.x, 0).multiplyScalar(.062); beam('glow', p.clone().add(n).setZ(.03), q.clone().add(n).setZ(.03), .02, .022, { tint: G }); };
      top(V(-3.86, 1.14, 0), V(-2.93, 1.14, 0)); top(V(2.93, 1.14, 0), V(3.86, 1.14, 0)); top(V(-1.83, 2.59, 0), V(1.83, 2.59, 0));
      for (let i = 0; i < 10; i++) { const p = V(-arc[i], hAt(arc[i]) + .04, 0), q = V(-arc[i + 1], hAt(arc[i + 1]) + .04, 0); top(p, q); top(V(-q.x, q.y, 0), V(-p.x, p.y, 0)); }
      for (const [x, y] of [[-3.4, .95], [3.4, .95], [-2.66, 1.6], [2.66, 1.6], [-2.05, 2.02], [2.05, 2.02], [-1.3, 2.38], [1.3, 2.38], [-.45, 2.4], [.45, 2.4]]) lamp(x, y, .3, .24, '#ff9a3c', { r: .06, halo: .06 });
      box('metal', 0, 2.07, .05, FALL.w * 2 + .16, .05, .16, { tint: '#8b928f' }); box('glow', 0, 2.03, .1, FALL.w * 2, .035, .12, { tint: '#8bff1f' });
      for (const x of [-.7, 0, .7]) { lamp(x, 1.86, .5, .8, '#6cff2e', { r: .08, halo: .13 }); lamp(x, .16, 1.3, .55, '#8dffb8', { r: .15, halo: 0 }); }
    });
    // slatted screen behind it, carrying the sign
    for (let z = z0 - 1; z < z1 + 2.7; z += .19) { const h = Math.abs(z - WZ) < 2.8 ? 3.75 : 2.3; box('terra', SX, h / 2, z, .05, h, .1, { tint: '#2a221a', seg: 1.05 }); } box('terra', SX - .09, 1.15, cz + .75, .03, 2.3, z1 - z0 + 3.9, { tint: '#15110d', seg: .8 }); box('terra', SX - .09, 3, WZ, .03, 1.5, 5.6, { tint: '#15110d', seg: .6 });
    for (const [z, y, c, i] of [[WZ - 1, 2.8, '#ff9a35', 1.3], [WZ, 2.9, '#ff9a35', 1.5], [WZ + 1, 2.8, '#ff9a35', 1.3], [WZ - 1.6, 2.4, '#4dff55', .7], [WZ + 1.6, 2.4, '#4dff55', .7]]) lamp(SX + .5, y, z, i, c, { r: .3, halo: 0 });
    // retaining steps beside the wall
    const sz = (WZ - 2.05 + z0 - 1) / 2, sl = WZ - 2.05 - z0 + 1; box('plaster', x0 - .75, .28, sz, .8, .56, sl, { tint: '#aea58f', seg: .5 }); box('plaster', x0 - 1.2, .46, sz, .6, .92, sl, { tint: '#b7ae98', seg: .5 });
    for (const [z, k, q] of [[z1 + 1.7, 'areca', 1.05], [z1 + .7, 'fern', .8], [z1 - .4, 'heliconia', 1], [z1 - 1.4, 'areca', .85], [z1 - 2.5, 'fern', .75]]) grow(k, [x0 - 1.25, .05, z, rnd() * 6, q]); for (const z of [z1 + 1.2, z1 - 1]) { lamp(x0 - .8, .3, z, 1.2, '#ffb45e', { r: .08, halo: .16 }); cyl('glow', x0 - .8, .2, z, .035, .035, .03, { tint: '#ffd49a', n: 8 }); }
    for (const [x, z, q, h, t] of [[x1 + 2.1, z1 + 2.1, .32, .55, '#5b5c57'], [x1 + 2.1, z1 - 5.25, .3, .5, '#5b5c57'], [x1 + 2.1, z1 - 8.35, .3, .5, '#5b5c57'], [x0 - .9, z0 - .55, .28, .46, '#8d6a45']]) { pot(x, .07, z, q, h, t); grow('areca', [x, h, z, rnd() * 6, q * 1.9]); }
    for (const [x, z] of [[x0 - .35, z1 + .75], [x1 + .75, z1 + 2.2], [x1 + 2.1, z0 + .4]]) { box('wood', x, .15, z, .22, .3, .22, { tint: '#8f6038' }); lantern(x, .62, z, { drop: .02, i: 1.2 }); }
    // two loungers on the long side
    for (const z of [z1 - 1.6, z1 - 3.9]) at(T(x1 + 1.45, .07, z, -Math.PI / 2), () => { for (const s of [-.3, .3]) { box('wood', s, .27, 0, .05, .06, 1.9, { grain: 'z', tint: '#c79c6c' }); for (const q of [-.8, .75]) box('wood', s, .13, q, .05, .26, .05, { tint: '#c79c6c' }); } soft('fabric', 0, .35, .28, .62, .09, 1.3, .04, { tint: '#f4efe2', q: 2 }); soft('fabric', 0, .57, -.62, .62, .09, .72, .04, { tint: '#f4efe2', q: 2, rx: .72 }); });
  });

  /* ───────── painted wings on the hall's left wall, facing the pool, lit from above ───────── */
  {
    const F = HALL.x0 - .345, X = F - .02, z = .4, y = 1.95, w = 4, h = w * 879 / 1400; put('wings', new THREE.PlaneGeometry(w, h, 24, 16), T(X - .03, y, z, -Math.PI / 2), { keepUV: true });
    for (const s of [-1, 1]) { box('paint', X - .02, y + s * (h / 2 + .03), z, .07, .06, w + .12, { tint: '#15161a', seg: .5 }); box('paint', X - .02, y, z + s * (w / 2 + .03), .07, h, .06, { tint: '#15161a', seg: .5 }); }
    for (const q of [-1.3, 0, 1.3]) { rod('metal', V(X, y + h / 2 + .13, z + q), V(X - .6, y + h / 2 + .19, z + q), .014, { tint: '#23352b' }); cyl('metal', X - .6, y + h / 2 + .16, z + q, .075, .03, .1, { tint: '#23352b', n: 12 }); cyl('glow', X - .6, y + h / 2 + .105, z + q, .055, .055, .012, { tint: '#fff0d8', n: 12 }); lamp(X - .7, y + h / 2 + .03, z + q, 1.15, '#fff0dc', { r: .1, halo: .16 }); }
    lamp(X - 1.5, .3, z, 1.5, '#ffe9d0', { r: .2, halo: 0 }); for (const s of [-1, 1]) { pot(X - .46, .05, z + s * 2.6, .26, .48, '#e7dfcd'); grow('areca', [X - .46, .45, z + s * 2.6, rnd() * 6, .5]); }
    for (const q of [-3.4, -6.4]) { rod('metal', V(F, 2.72, q), V(F - .3, 2.72, q), .014, { tint: '#23352b' }); lantern(F - .28, 2.7, q, { drop: .04, i: 2.2 }); }
  }

  /* ───────── campfire on the terrace beside the house ───────── */
  at(T(FIRE.x, 0, FIRE.z), () => {
    const S = '#b98a5e'; put('plaster', new THREE.RingGeometry(.01, 4.7, 56, 12), T(0, .035, 0, 0, -Math.PI / 2), { tint: S, uv: 1 }); mask(-4.6, 4.6, -4.6, 4.6);
    for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283; soft('gravel', Math.cos(a) * 4.72, .05, Math.sin(a) * 4.72, .34, .16, .26, .06, { tint: '#b8b2a4', ry: -a + Math.PI / 2 + rr(-.2, .2), q: 2, jitter: .2 }); }
    // stone ring, ash, crossed logs and embers
    put('terra', new THREE.CircleGeometry(.72, 28), T(0, .06, 0, 0, -Math.PI / 2), { tint: '#2a2320' }); for (let i = 0; i < 15; i++) { const a = i / 15 * 6.283, q = rr(.9, 1.15); soft('gravel', Math.cos(a) * .82, .13, Math.sin(a) * .82, .33 * q, .26 * q, .27, .09, { tint: '#a39d92', ry: -a + Math.PI / 2, rx: rr(-.12, .12), q: 3, jitter: .25 }); }
    for (let i = 0; i < 8; i++) { const a = i * .785 + rr(-.15, .15), R = rr(.42, .52); rod('bark', V(Math.cos(a) * R, .08, Math.sin(a) * R), V(-Math.cos(a) * .06, rr(.56, .72), -Math.sin(a) * .06), rr(.045, .062), { tint: i % 3 ? '#8a7360' : '#4b3d34', n: 8 }); } for (const [a, q] of [[.4, .1], [1.9, .13], [2.9, .11]]) rod('bark', V(Math.cos(a) * .5, q, Math.sin(a) * .5), V(-Math.cos(a) * .5, q, -Math.sin(a) * .5), .06, { tint: '#5a493e', n: 8 });
    for (let i = 0; i < 34; i++) { const a = rnd() * 6.283, q = Math.sqrt(rnd()) * .45; ball('glow', Math.cos(a) * q, .09 + rnd() * .05, Math.sin(a) * q, rr(.018, .042), { tint: ['#ff5a1e', '#ff7a28', '#e23a10'][i % 3], n: 5, m: 4, sy: .6 }); }
    lamp(0, .95, 0, 21, '#ff8b3a', { r: .32, halo: .7 }); lamp(0, .32, 0, 3.4, '#ff6a24', { r: .2, halo: 0 });
    // split-log seats all round, with an opening towards the path
    for (const a of [-2.0, -1.15, -.3, .55, 1.4]) at(T(Math.cos(a) * 2.75, 0, Math.sin(a) * 2.75, -a + Math.PI / 2), () => { cyl('bark', 0, .27, 0, .21, .2, 1.75, { rz: 1.571, n: 14, hs: 5, uv: 1.1 }); for (const s of [-1, 1]) { put('wood', new THREE.CircleGeometry(.205, 16), T(s * .877, .27, 0, s * Math.PI / 2), { tint: '#d8b48a', uv: .8 }); cyl('bark', s * .55, .06, 0, .13, .12, .3, { rx: 1.571, n: 10 }); } soft('fabric', a > 0 ? .3 : -.25, .49, 0, .5, .05, .34, .02, { tint: a > .5 ? '#2f6b4c' : '#e9dcc0', q: 2 }); });
    for (const [a, R] of [[2.35, 3.0], [-2.75, 3.1]]) { cyl('bark', Math.cos(a) * R, .22, Math.sin(a) * R, .21, .2, .42, { n: 14 }); put('wood', new THREE.CircleGeometry(.2, 18), T(Math.cos(a) * R, .432, Math.sin(a) * R, 0, -Math.PI / 2), { tint: '#d8b48a', uv: .8 }); }
    // stacked firewood
    at(T(2.5, 0, -3.5, -.55), () => { for (let j = 0; j < 4; j++) for (let i = 0; i < 7 - j; i++) { const x = (i - (6 - j) / 2) * .2, y = .13 + j * .17; cyl('bark', x, y, 0, .095, .095, .8, { rx: 1.571, n: 9 }); for (const s of [-1, 1]) put('wood', new THREE.CircleGeometry(.09, 9), T(x, y, s * .402, s > 0 ? 0 : Math.PI), { tint: '#d8b48a', uv: .5 }); } });
    const P = [[-3.6, -4.1], [4.3, -3.6], [4.4, 3.9]]; for (const [x, z] of P) { box('paint', x, 1.35, z, .07, 2.7, .07, { tint: '#23352b' }); lantern(x, 2.62, z, { drop: .05, i: 1.6 }); } festoon(V(P[0][0], 2.75, P[0][1]), V(P[1][0], 2.75, P[1][1]), .45, 18, { i: .45 }); festoon(V(P[1][0], 2.75, P[1][1]), V(P[2][0], 2.75, P[2][1]), .45, 16, { i: .45 });
  });
  // green shade net round the terrace beside the house
  for (const [x, z, w, d] of [[14.6, -1.9, 12.6, .02], [20.9, 5, .02, 13.8]]) box('fabric', x, .85, z, w, 1.6, d, { tint: '#1c5b47', seg: .7 }); for (let i = 0; i < 6; i++) rod('metal', V(8.4 + i * 2.5, 0, -1.93), V(8.4 + i * 2.5, 1.8, -1.93), .025, { tint: '#8f9894' }); for (let i = 0; i < 6; i++) rod('metal', V(20.93, 0, -1.5 + i * 2.6), V(20.93, 1.8, -1.5 + i * 2.6), .025, { tint: '#8f9894' });

  /* ───────── open kitchen (from the jali and chef-mural photos) ───────── */
  at(T(0, 0, 5), () => {
    const x0 = 15, x1 = 23.2, z0 = 26.4, z1 = 36.6, fl = .16, K = '#1c1f1e'; mask(9.6, x1 + .6, z0 - 1.6, z1 + 1);
    box('gravel', 12.3, .0, 31.5, 5.6, .05, 12.4, { uv: 2.2, seg: .4, uv0: 0 }); box('plaster', 9.5, .05, 31.5, .14, .16, 12.5, { tint: '#8f8b80' }); slabs([[10.4, 31.5, .8, 1.3], [11.4, 31.7, .8, 1.3], [12.4, 31.4, .8, 1.3], [13.4, 31.6, .8, 1.3]]);
    box('plaster', (x0 + x1) / 2, .06, (z0 + z1) / 2, x1 - x0 + .3, .2, z1 - z0 + .3, { tint: '#a39c8c', seg: .4, uv: 1.4 });
    // back wall with the resort's chef mural above its patterned tiles
    wall('plaster', 'z', x1, z0, z1, fl, 4.35, .18, [], { tint: '#f0e4c8' }); const mh = 2.62, mw = mh * 1024 / 552; put('chef', new THREE.PlaneGeometry(mw, mh, 16, 10), T(x1 - .1, 2.72, 31.5, -Math.PI / 2), { keepUV: true }); for (const s of [-1, 1]) { box('wood', x1 - .12, 2.72 + s * (mh / 2 + .04), 31.5, .07, .09, mw + .17, { grain: 'z', tint: '#8f6038' }); box('wood', x1 - .12, 2.72, 31.5 + s * (mw / 2 + .04), .07, mh, .09, { grain: 'y', tint: '#8f6038' }); }
    { const g = new THREE.PlaneGeometry(z1 - z0 - .2, .5, 24, 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (z1 - z0 - .2) / 2.98); put('tiles', g, T(x1 - .1, 1.15, 31.5, -Math.PI / 2), { keepUV: true }); }
    for (const z of [z0, z1]) { box('paint', (x0 + x1) / 2, .55, z, x1 - x0, .8, .1, { tint: K, seg: .5 }); for (let i = 0; i < 20; i++) for (let j = 0; j < 6; j++) grow('jali', [x0 + .2 + i * .41, 1.15 + j * .4, z, 0, 1]); box('paint', (x0 + x1) / 2, 3.35, z, x1 - x0, .08, .12, { tint: K }); }
    for (const [a, n] of [[26.4, 8], [33.5, 7]]) { const w = n * .41 + .1; box('paint', x0, .55, a + w / 2, .1, .8, w, { tint: K }); for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) grow('jali', [x0, 1.15 + j * .4, a + .22 + i * .41, Math.PI / 2, 1]); }
    for (const [x, z, h] of [[x0, z0, 3.3], [x0, 29.82, 3.3], [x0, 33.44, 3.3], [x0, z1, 3.3], [19, z0, 3.9], [19, z1, 3.9]]) box('paint', x, h / 2 + fl, z, .11, h, .11, { tint: K, seg: .6 });
    roof([V(13.6, 3.28, 25.7), V(13.6, 3.28, 37.3), V(23.9, 4.55, 37.3), V(23.9, 4.55, 25.7)], { tint: '#262b2a', under: 'paint', underTint: '#2a2d2c', trim: 1 }); for (let z = 26.4; z < 37; z += 1.7) beam('paint', V(13.75, 3.1, z), V(23.1, 4.25, z), .07, .12, { tint: K }); for (const x of [15, 18, 21]) beam('paint', V(x, 3.28 + (x - 13.6) * .1233 - .3, 25.9), V(x, 3.28 + (x - 13.6) * .1233 - .3, 37.1), .06, .1, { tint: K });
    // back counter: range, pans, plates, plants
    box('paint', 22.65, .6, 31.5, .8, .86, 9.2, { tint: '#23352b', seg: .5 }); for (let z = 27.4; z < 36; z += .9) box('paint', 22.235, .62, z, .02, .72, .8, { tint: '#2d4638' }); box('gloss', 22.62, 1.05, 31.5, .88, .05, 9.3, { tint: '#2a2d2c', seg: .4 });
    box('metal', 22.6, 1.1, 32.7, .62, .06, 1.5, { tint: '#3a3d3d' }); for (const z of [32.3, 33.1]) { cyl('metal', 22.6, 1.15, z, .13, .13, .03, { tint: '#151515', n: 14 }); } lathe('metal', [[0, 0], [.2, 0], [.23, .05], [.23, .26], [.25, .27], [.21, .28], [0, .28]], 22.6, 1.17, 33.1, { tint: '#b0744a', n: 22 }); lathe('metal', [[0, 0], [.14, 0], [.24, .1], [.22, .1], [0, .03]], 22.6, 1.17, 32.3, { tint: '#2a2a2a', n: 20 }); beam('metal', V(22.4, 1.26, 32.2), V(22.05, 1.34, 31.95), .03, .03, { tint: '#2a2a2a' });
    for (let i = 0; i < 9; i++) cyl('gloss', 22.6, 1.09 + i * .018, 30.6, .13, .13, .014, { tint: '#f4f0e6', n: 20 }); for (const [z, r] of [[27.6, .12], [28.2, .1], [28.75, .13], [35.4, .13]]) { pot(22.6, 1.08, z, r, r * 1.6, '#f3efe6'); grow('fern', [22.6, 1.08 + r * 1.4, z, rnd() * 6, .26]); } for (const z of [29.5, 29.75, 30]) lathe('gloss', [[0, 0], [.05, 0], [.055, .16], [.02, .22], [.02, .28], [0, .28]], 22.65, 1.08, z, { tint: ['#7a8f3a', '#b5792c', '#8c3a2a'][Math.round((z - 29.5) * 4)], n: 10 });
    // island
    box('wood', 19, .6, 31.6, 1.05, .86, 3.6, { grain: 'y', tint: '#8f6038', seg: .5 }); box('wood', 19, 1.06, 31.6, 1.3, .08, 3.9, { grain: 'z', tint: '#d8b48a', seg: .4 });
    soft('wood', 18.8, 1.125, 32.7, .42, .04, .7, .02, { tint: '#8f6038', q: 1 }); for (let i = 0; i < 9; i++) ball('gloss', 18.7 + rnd() * .26, 1.18, 32.45 + rnd() * .5, .038 + rnd() * .014, { tint: ['#c8402c', '#e2a53a', '#5c8f3a'][i % 3], n: 8 }); lathe('gloss', [[0, 0], [.09, 0], [.2, .1], [.21, .12], [.19, .12], [0, .03]], 19.1, 1.1, 31.5, { tint: '#efe9dc', n: 22 }); for (let i = 0; i < 7; i++) ball('gloss', 19.1 + (rnd() - .5) * .2, 1.22 + rnd() * .04, 31.5 + (rnd() - .5) * .2, .05, { tint: ['#e8a33a', '#d86f3a', '#a8b94a'][i % 3], n: 8 }); for (let i = 0; i < 3; i++) lathe('gloss', [[0, 0], [.12, 0], [.15, .03], [.13, .03], [0, .012]], 18.7, 1.1 + i * .02, 30.5, { tint: '#f4f0e6', n: 20 });
    // rope-and-bamboo light with six filament bulbs, straight from the photo
    at(T(19, 3.0, 31.6, Math.PI / 2), () => { cyl('wood', 0, 0, 0, .04, .04, 1.9, { rz: 1.571, tint: '#8e2f1f', n: 10 }); for (const s of [-1, 1]) { rod('fabric', V(s * .9, 0, 0), V(s * .35, .95, 0), .014, { tint: '#b89058' }); cyl('fabric', s * .9, 0, 0, .055, .055, .14, { rz: 1.571, tint: '#b89058' }); } for (let i = 0; i < 6; i++) { const x = -.75 + i * .3, l = .34 + (i % 2) * .15; cyl('fabric', x, 0, 0, .055, .055, .05, { rz: 1.571, tint: '#b89058' }); rod('fabric', V(x, 0, 0), V(x, -l, 0), .02, { tint: '#c9a064' }); cyl('fabric', x, -l - .03, 0, .06, .02, .11, { tint: '#d3a862', open: true, n: 9 }); lathe('glass', [[.02, -.07], [.05, -.14], [.052, -.19], [.03, -.235], [0, -.25]], x, -l, 0, { n: 10 }); cyl('glow', x, -l - .15, 0, .014, .014, .1, { tint: '#ffb04a', n: 6 }); lamp(x, -l - .18, 0, 2.6, '#ffa94f', { r: .06, halo: .6, day: 1 }); } });
    for (const z of [28.2, 34.6]) { lamp(20.4, 3.45, z, 7.5, '#ffbf80', { halo: 0, day: 1, r: .3 }); cyl('glow', 20.4, 3.72, z, .1, .1, .03, { tint: '#ffe0b0' }); }
    for (const z of [26.6, 29.4, 33, 36.4]) lantern(13.95, 2.78, z, { drop: .4, i: 3.6 });
    // heliconia bed with red laterite
    for (const [a, b] of [[25.6, 29.7], [33.6, 37.3]]) { box('terra', 14.35, .12, (a + b) / 2, .95, .14, b - a, { tint: '#8c3a2c', seg: .3 }); for (const [x, w, z, d] of [[13.8, .14, (a + b) / 2, b - a + .2], [14.35, 1.1, a - .05, .14], [14.35, 1.1, b + .05, .14]]) box('plaster', x, .13, z, w, .28, d, { tint: '#9b968a', seg: .5 }); for (let i = 0; i < 80; i++) { const s = .03 + rnd() * .04; box('terra', 14.35 + (rnd() - .5) * .8, .2, a + rnd() * (b - a), s * 1.4, s, s * 1.2, { tint: ['#9c4232', '#7f3226', '#b05541'][i % 3], ry: rnd() * 3, rx: rnd() }); } for (let z = a + .3; z < b; z += .5) grow('heliconia', [14.35 + (rnd() - .5) * .3, .16, z, rnd() * 6, .8 + rnd() * .3]); }
    for (let z = 37.3; z < 40; z += .8) grow('heliconia', [14 + rnd(), 0, z, rnd() * 6, 1 + rnd() * .3]);
  });

  /* ───────── party hall ───────── */
  at(T(HALL.x0 - 3.8, 0, HALL.z1 + 14, Math.PI / 2), () => at(I4, () => { // modelled with its entrance at x0, looking along -x
    const x0 = 14, x1 = 26.4, z0 = 3.8, z1 = 20.2, zc = 12, fl = .36, ey = 3.7, ry = 7.3, WD = '#9a6a3e'; mask(13.4, x1 + 1, z0 - .8, z1 + .8); mask(12.4, 13.6, 8.5, 15.5);
    box('plaster', (x0 + x1) / 2, .15, zc, x1 - x0 + .8, .34, z1 - z0 + .8, { tint: '#cbc2ae', seg: .7 }); for (let i = 0; i < 2; i++) box('plaster', x0 - .55 - i * .36, .13 - i * .1, zc, .5, .2, 6.6, { tint: '#d9d0bd', seg: .5 }); box('floor', (x0 + x1) / 2, fl, zc, x1 - x0 + .5, .05, z1 - z0 + .5, { seg: .4, uv: 1.8, tint: '#ffffff', grain: 'x' });
    const trussZ = (x, big) => { for (const z of [z0, z1]) { box('wood', x, (ey + fl) / 2, z, .24, ey - fl, .24, { grain: 'y', tint: WD, seg: .6 }); box('plaster', x, fl + .25, z, .4, .5, .4, { tint: '#e7dfcd' }); } const P = V(x, ry - .2, zc), a = V(x, ey - .06, z0 - .1), b = V(x, ey - .06, z1 + .1); beam('wood', a, P, .16, .24, { tint: WD }); beam('wood', b, P, .16, .24, { tint: WD }); beam('wood', V(x, ey + .08, z0 + .3), V(x, ey + .08, z1 - .3), .16, .24, { tint: WD }); beam('wood', V(x, ey + .15, zc - .001), P, .14, .14, { tint: WD }); for (const s of [-1, 1]) { beam('wood', V(x, ey + .15, zc), V(x, (ey + ry) / 2 - .08, zc + s * 4.05), .1, .12, { tint: WD }); beam('wood', V(x, ey + .15, zc + s * 4.1), V(x, (ey + ry) / 2 - .06, zc + s * 4.1), .1, .1, { tint: WD }); } };
    for (const x of [14.1, 18.1, 22.1, 26.2]) trussZ(x); for (const z of [8.1, 15.9]) { box('wood', 14.1, (ey + fl) / 2, z, .24, ey - fl, .24, { grain: 'y', tint: WD, seg: .6 }); box('plaster', 14.1, fl + .25, z, .4, .5, .4, { tint: '#e7dfcd' }); }
    const o = { under: 'wood', underTint: '#c99b68', tint: '#35706a' }, ex = .9; roof([V(x1 + ex, ey - .28, z0 - 1), V(x0 - ex, ey - .28, z0 - 1), V(x0 - ex, ry, zc), V(x1 + ex, ry, zc)], o); roof([V(x0 - ex, ey - .28, z1 + 1), V(x1 + ex, ey - .28, z1 + 1), V(x1 + ex, ry, zc), V(x0 - ex, ry, zc)], o);
    for (const s of [[z0 - 1, zc], [z1 + 1, zc]]) beam('paint', V(x0 - ex, ey - .3, s[0]), V(x0 - ex, ry + .02, s[1]), .05, .26, { tint: '#fbf9f3' }); for (let i = 1; i < 6; i++) for (const s of [-1, 1]) { const t = i / 6, z = zc + s * (z1 - zc) * (1 - t), y = ey + (ry - ey) * t - .16; beam('wood', V(x0 - .7, y, z), V(x1 + .7, y, z), .08, .1, { tint: '#b98a5a' }); }
    // green wall + round flower arch on the stage
    box('wood', 24.9, fl + .15, zc, 2.8, .3, 7.6, { tint: '#d8b48a', seg: .4 }); wall('plaster', 'z', x1 - .1, z0 + .1, z1 - .1, fl, ey + .05, .16, [], { tint: '#28483a' }); put('metal', new THREE.TorusGeometry(1.55, .045, 8, 56), T(25.1, fl + 1.85, zc, Math.PI / 2), { tint: '#d9b566' });
    for (let i = 0; i < 95; i++) { const a = rr(-.6, 2.5) + (rnd() < .3 ? 2.9 : 0), r = 1.55 + rr(-.16, .16), c = ['#f3a9b6', '#e58393', '#fff4ec', '#f7cfd4', '#ffffff'][i % 5]; const s = rr(.06, .13); ball('fabric', 25.05 + rr(-.13, .13), fl + 1.85 + Math.sin(a) * r, zc + Math.cos(a) * r, s, { tint: c, n: 7, m: 5, sy: .8 }); } for (let i = 0; i < 26; i++) { const a = rr(-.7, 2.6) + (rnd() < .3 ? 2.9 : 0); grow('sprig', [25.2, fl + 1.85 + Math.sin(a) * 1.55, zc + Math.cos(a) * 1.55, 0, rr(.2, .34)]); }
    for (let i = 0; i < 150; i++) grow('sprig', [x1 - .3, rr(fl + .2, ey), rr(z0 + .3, z1 - .3), 0, rr(.45, .75)]); for (const z of [9.2, 14.8]) lamp(25.2, fl + .5, z, 4.2, '#ffc58a', { r: .2, halo: 0 }); lamp(24.6, 3.3, zc, 4.5, '#ffd2a0', { halo: 0, r: .3 });
    for (const s of [-1, 1]) { pot(24, fl + .3, zc + s * 2.4, .22, .7, '#f3efe6'); for (let i = 0; i < 16; i++) ball('fabric', 24 + rr(-.2, .2), fl + 1.12 + rr(0, .3), zc + s * 2.4 + rr(-.2, .2), rr(.06, .1), { tint: ['#f3a9b6', '#fff4ec', '#e58393'][i % 3], n: 7, m: 5 }); }
    soft('fabric', 25, fl + .75, zc, .8, .4, 1.7, .12, { tint: '#f3ead6' }); soft('fabric', 25.35, fl + 1.1, zc, .16, .75, 1.7, .08, { tint: '#f3ead6' }); box('fabric', 19, fl + .03, zc, 9.4, .012, 1.5, { tint: '#2f5b45', seg: .4 });
    // tables
    for (const x of [16.6, 20.4]) for (const s of [-1, 1]) for (const dz of [2.75, 6]) {
      const z = zc + s * dz, r = .82; clothTable(x, z, r, '#fbf7ee', { y: fl + .03 }); at(T(x, fl + .78, z, rnd() * 3), () => {
        pot(0, 0, 0, .07, .16, '#d9b566', 'metal'); for (let i = 0; i < 14; i++) ball('fabric', rr(-.13, .13), .22 + rr(-.03, .12), rr(-.13, .13), rr(.035, .065), { tint: ['#f3a9b6', '#fff4ec', '#e58393', '#6f9072'][i % 4], n: 6, m: 5 });
        for (let i = 0; i < 6; i++) { const a = i * 1.0472; lathe('gloss', [[0, 0], [.1, 0], [.135, .015], [.12, .016], [0, .008]], Math.cos(a) * .58, .003, Math.sin(a) * .58, { tint: '#fffdf8', n: 16 }); soft('fabric', Math.cos(a) * .58, .03, Math.sin(a) * .58, .1, .025, .1, .01, { tint: '#3d6b50', q: 1, ry: -a }); lathe('glass', [[.022, 0], [.004, .01], [.004, .08], [.034, .12], [.03, .19]], Math.cos(a + .35) * .5, 0, Math.sin(a + .35) * .5, { n: 9 }); }
        for (let i = 0; i < 3; i++) { const a = i * 2.09 + .5; cyl('glass', Math.cos(a) * .24, .04, Math.sin(a) * .24, .035, .038, .08, { open: true, n: 9 }); cyl('glow', Math.cos(a) * .24, .045, Math.sin(a) * .24, .012, .006, .035, { tint: '#ffc36e', n: 5 }); } lamp(0, .34, 0, .75, '#ffb161', { r: .15, halo: .28 }); });
      for (let i = 0; i < 6; i++) { const a = i * 1.0472 + .52; chair(x + Math.cos(a) * 1.22, z + Math.sin(a) * 1.22, -a - Math.PI / 2, { y: fl + .025, tint: '#c79c6c', cushion: '#fbf7ee', mat: 'wood' }); }
    }
    // solid wall towards the pool; the wings hang on its outer face
    wall('plaster', 'x', z0 - .2, x0 - .1, x1 + .1, fl, ey, .2, [], { tint: '#f4efe3' }); box('plaster', (x0 + x1) / 2, 2.03, z0 - .32, x1 - x0 + .24, 3.34, .05, { tint: '#f4efe3', seg: .2 });
    // drapes, festoons and woven pendants
    for (const [z, s] of [[z0 + .15, 1], [8.0, -1], [8.2, 1], [15.8, -1], [16, 1], [z1 - .15, -1]]) at(T(14.1, 0, z, -Math.PI / 2), () => curtain('fabric', s > 0 ? 0 : -1.05, s > 0 ? 1.05 : 0, fl + .05, ey - .05, 0, { tint: '#fffaf0', amp: .05, folds: 7, ny: 12, tie: -s }));
    for (let i = 0; i < 4; i++) { const x = 15.6 + i * 2.7; festoon(V(x, ey + .35, z0 + .3), V(x, ry - .55, zc), .5, 13, { odd: i % 2, i: .95 }); festoon(V(x, ey + .35, z1 - .3), V(x, ry - .55, zc), .5, 13, { odd: i % 2, i: .95 }); }
    for (const [x, z] of [[16.6, 9.2], [16.6, 14.8], [20.4, 9.2], [20.4, 14.8], [18.5, 12]]) { const y = z === 12 ? 4.6 : 3.75, s = z === 12 ? 1.5 : 1; lathe('fabric', [[.05, .34], [.2, .3], [.36, .16], [.4, 0]].map((p) => [p[0] * s, p[1] * s]), x, y, z, { tint: '#d2ab6c', n: 22 }); ball('glow', x, y + .1, z, .08 * s, { tint: '#ffe0b0' }); rod('paint', V(x, y + .34 * s, z), V(x, 5.6, z), .008, { tint: '#222222' }); lamp(x, y - .05, z, 5.5 * s, '#ffbd78', { r: .2, halo: .6 }); }
    for (const z of [8.1, 15.9]) { pot(12.95, 0, z + (z < 12 ? .1 : -.1), .34, .62, '#e7dfcd'); grow('areca', [12.95, .5, z + (z < 12 ? .1 : -.1), rnd() * 6, .62]); rod('metal', V(13.98, 2.92, z), V(13.6, 2.92, z), .014, { tint: '#23352b' }); lantern(13.62, 2.9, z, { drop: .04, i: 2 }); }
  }));

  /* lawn tables from the front photo */
  for (const [x, z] of [[-4, 8.4], [-6.9, 10.6], [-7.2, 6.4], [4.1, 8.6], [6.6, 10.4]]) { clothTable(x, z, .85, '#ecc75f'); mask(x - .9, x + .9, z - .9, z + .9); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + .4 + x; chair(x + Math.cos(a) * 1.3, z + Math.sin(a) * 1.3, -a - Math.PI / 2 + (rnd() - .5) * .25, { tint: '#fbfaf5', cushion: '#f3ead3' }); } at(T(x, .755, z), () => { pot(0, 0, 0, .07, .14, '#f3efe6'); lamp(0, .3, 0, .8, '#ffb161', { r: .12, halo: .3 }); cyl('glow', .18, .05, .1, .02, .012, .06, { tint: '#ffc36e', n: 6 }); }); grow('fern', [x, .86, z, rnd() * 6, .24]); }
  // path lights
  const post = (x, z) => { cyl('metal', x, .22, z, .04, .04, .44, { tint: '#23352b', n: 8 }); cyl('glow', x, .4, z, .043, .043, .06, { tint: '#ffd49a', n: 8 }); lamp(x, .46, z, .95, '#ffb870', { r: .08, halo: .22 }); };
  for (const z of [5, 8.6, 12.2]) for (const s of [-1, 1]) post(s * 1.5, z); for (const x of [-8, -5, -2, 5.4, 8.4]) post(x, x % 2 ? 12.8 : 15.5); for (const x of [-18, -15, -12, -9.5, -6.5, -3.5, 6.9]) post(x, 15.5); for (const x of [-11, -14]) post(x, 12.8); for (const z of [9.4, 12.2]) for (const s of [-1, 1]) post(HX + s * 1.5, z); for (const x of [-23, -26.4, -30, -33.4]) post(x, 8.1); post(DX - .3, -7.8);
  /* ───────── main gate and the open road up to the entrances ───────── */
  {
    const { x: RX, z: GZ } = GATE, RW = 2.2, C = '#a8a297'; const slab = (x0, x1, z0, z1) => { mask(x0 - .15, x1 + .15, z0 - .1, z1 + .1); const nx = Math.max(1, Math.round((x1 - x0) / 2.3)), nz = Math.max(1, Math.round((z1 - z0) / 3)), w = (x1 - x0) / nx, d = (z1 - z0) / nz; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) box('plaster', x0 + w * (i + .5), .015, z0 + d * (j + .5), w - .03, .06, d - .03, { tint: C, jitter: .07, seg: .55, uv: 1.9 }); box('plaster', (x0 + x1) / 2, -.005, (z0 + z1) / 2, x1 - x0, .05, z1 - z0, { tint: '#6f6a60', seg: 1.2 }); };
    const AX = RX + 5.4, AZ = 18.8; slab(HL, AX, CZ1 + .12, AZ); slab(RX - RW, RX + RW, AZ, 63); // the road, opening out in front of the two walks
    run(HL, RX - RW, AZ + .06); run(RX + RW, AX, AZ + .06); side(HL - .06, CZ1, AZ + .1); side(AX + .06, CZ1 + .1, AZ + .1); for (const s of [-1, 1]) side(RX + s * (RW + .06), AZ, 62);
    for (const z of [22.4, 27.6, 32.8, 38, 43]) for (const s of [-1, 1]) post(RX + s * (RW + .42), z); post(HL - .4, AZ + .3); post(AX + .4, AZ + .3);
    // stone pillars with lanterns, a low wall to each side, and the resort's own painted sign
    at(T(RX, 0, GZ), () => {
      mask(-6.7, 6.7, -.6, .6); for (const s of [-1, 1]) {
        const px = s * 2.72; box('dash', px, 1.2, 0, .76, 2.4, .76, { uv: 2.9, uv0: 0, seg: .3 }); soft('plaster', px, 2.45, 0, .98, .12, .98, .03, { tint: '#d8ccb4', q: 2, seg: .3 }); box('plaster', px, 2.55, 0, .62, .1, .62, { tint: '#d8ccb4' });
        for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) box('metal', px + a * .15, 2.8, b * .15, .025, .4, .025, { tint: '#23352b' }); box('glow', px, 2.78, 0, .2, .32, .2, { tint: '#ffd49a' }); box('metal', px, 3.01, 0, .4, .04, .4, { tint: '#23352b' }); lathe('metal', [[.2, 0], [.05, .12], [0, .16]], px, 3.03, 0, { tint: '#23352b', n: 4 }); lamp(px, 2.78, 0, 5.5, '#ffbd78', { r: .2, halo: .5 });
        box('plaster', s * 4.75, .75, 0, 3.3, 1.5, .28, { tint: '#f4efe3', seg: .25 }); box('plaster', s * 4.75, 1.54, 0, 3.36, .09, .42, { tint: '#d8ccb4', seg: .5 }); box('dash', s * 4.75, .16, 0, 3.34, .32, .34, { uv: 2.9, uv0: 0 }); box('plaster', s * 6.5, .82, 0, .4, 1.64, .4, { tint: '#d8ccb4' });
        for (const q of [3.7, 5.8]) { cyl('metal', s * q, .1, .75, .045, .06, .18, { tint: '#23352b', n: 8 }); cyl('glow', s * q, .2, .75, .04, .04, .02, { tint: '#ffe0b0', n: 8 }); lamp(s * q, .3, .85, 2.6, '#ffd6a0', { r: .12, halo: .14 }); } lamp(s * 1.7, 1.9, -1.2, 1.6, '#ffc890', { r: .2, halo: 0 });
        // iron leaf, standing open along the road
        at(T(s * 2.3, 0, -.3, s * (Math.PI / 2 + .12)), () => { const W = 2.15, G = '#1f4a35', top = (q) => 1.72 + .34 * (q / W) ** 2, m = -s; for (const y of [.14, .5, 1.6]) box('gloss', m * W / 2, y, 0, W, .05, .04, { tint: G }); for (const q of [.03, W - .03]) box('gloss', m * q, (top(q) + .06) / 2, 0, .06, top(q) - .06, .06, { tint: G }); for (let q = .17; q < W - .08; q += .14) rod('gloss', V(m * q, .14, 0), V(m * q, top(q), 0), .012, { tint: G, n: 5 }); for (let i = 0; i < 6; i++) { const a = W * i / 6, b = W * (i + 1) / 6; beam('gloss', V(m * a, top(a), 0), V(m * b, top(b), 0), .045, .05, { tint: G }); } });
      }
      const sw = 2.6, sh = sw / 2.29, g = new THREE.PlaneGeometry(sw, sh, 10, 5), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (20 + 375 * uv.getX(i)) / 1585, (20 + 164 * uv.getY(i)) / 192); put('mural', g, T(4.75, .84, .19), { keepUV: true }); box('paint', 4.75, .84, .155, sw + .1, sh + .1, .05, { tint: '#15261c', seg: .5 });
    });
  }
  // strings of bulbs between the palms
  festoon(V(-4.5, 4.4, 5.6), V(-3.5, 4.6, 15.7), .8, 20, { i: .7 }); festoon(V(4.4, 4.4, 6.2), V(8.9, 4.6, 19.5), .9, 24, { i: .7 }); festoon(V(-3.3, 4.6, 16), V(8.6, 4.7, 21.8), .75, 24, { i: .7 }); festoon(V(-7.4, 4.5, 26.6), V(-3.5, 4.6, 16.1), .8, 22, { i: .6 });

  festoon(V(-44.9, 4.3, 4.6), V(-28.2, 3.42, 4.9), .7, 36, { i: .6 }); box('paint', -44.9, 2.17, 4.6, .07, 4.34, .07, { tint: '#23352b' });

  /* ───────── planting ───────── */
  const palms = [[-4.6, 5.4, 8.6], [4.5, 6, 9], [3.6, 10.8, 9.3], [-3.5, 15.9, 9.2], [9, 19.7, 10.4], [8.6, 21.9, 10], [8.9, 26.9, 10.6], [-14.7, 40.4, 9.4], [8.4, .4, 9.8], [22.3, 11.6, 10.4], [-7.5, 26.7, 8.8], [3.4, 31.4, 9.4], [-14.9, 30.6, 10], [5.4, 34.6, 10], [26.4, 17.4, 10.8], [26.2, 27.6, 10.2], [-27.6, 15.8, 9.8], [-45.4, 9.6, 10.2], [-45.8, .4, 9.6], [-41.4, -9.4, 10.6], [-32.4, -9.6, 10], [-9.4, -12.2, 9.8], [3.2, -12.4, 10.2], [15.6, 19.4, 10.2], [18.8, 24.8, 9.6], [-5.8, 38.6, 9.2]];
  inst.palm = palms.map(([x, z, h], i) => { mask(x - .3, x + .3, z - .3, z + .3); lamp(x + .6, .15, z + .6, 1.5, '#ffd09a', { halo: 0, r: .1 }); return [x, 0, z, rnd() * 6.28, h, rr(-.06, .06), rr(-.06, .06), i % 2]; });
  const free = (x, z, p = 0) => !masks.some((m) => x > m[0] - p && x < m[1] + p && z > m[2] - p && z < m[3] + p);
  // how far a point lies outside the grounds: the front garden plus the hall and pool garden to the left of the house
  const onRoad = (x, z, p) => Math.abs(x - GATE.x) < p && z > 40; // nothing grows across the gate or the road beyond it
  const outside = (x, z) => Math.min(Math.max(-28.5 - x, x - 31, -13 - z, z - 47.5), Math.max(-47.4 - x, x + 7, -16.6 - z, z - 15.4));
  inst.tree = []; for (let i = 0; i < 2600 && inst.tree.length < 176; i++) { const x = rr(-80, 66), z = rr(-50, 84), d = outside(x, z); if (d < .4 || rnd() < d / 42 || onRoad(x, z, 9.5)) continue; if (inst.tree.some((t) => Math.hypot(t[0] - x, t[2] - z) < 3.4)) continue; inst.tree.push([x, 0, z, rnd() * 6.28, rr(.8, 1.35)]); }
  for (const [x, z, q] of [[14.2, 21.6, .74], [20.6, 20.4, .86], [17, 27, .78], [22.8, 26.4, .9], [-26.2, 24.4, .8]]) inst.tree.push([x, 0, z, rnd() * 6.28, q]);
  inst.thicket = []; for (let i = 0; i < 9000 && inst.thicket.length < 390; i++) { const x = rr(-66, 52), z = rr(-34, 68), d = outside(x, z); if (d < .3 || d > 17 || onRoad(x, z, 11)) continue; if (inst.thicket.some((t) => Math.hypot(t[0] - x, t[2] - z) < 1.9)) continue; inst.thicket.push([x, 0, z, rnd() * 6.28, rr(2.2, 3.5) + d * .16]); }
  const bush = (x, z, s) => grow('bush', [x, 0, z, rnd() * 6.28, s]), areca = (x, z, s) => (inst.areca ??= []).push([x, 0, z, rnd() * 6.28, s]), heli = (x, z, s) => (inst.heliconia ??= []).push([x, 0, z, rnd() * 6.28, s]), fern = (x, z, s) => (inst.fern ??= []).push([x, 0, z, rnd() * 6.28, s]);
  for (let x = -46.5; x < 31; x += 1.5) { if (x > -10) bush(x + rr(-.5, .5), rr(-11.8, -10.4), rr(1.1, 1.9)); else bush(x + rr(-.5, .5), rr(-16.4, -15), rr(1.1, 1.8)); if (x > -28) { if (!onRoad(x, 45, 8.4)) bush(x + rr(-.5, .5), rr(45.4, 47), rr(1, 1.7)); } else bush(x + rr(-.5, .5), rr(14.2, 15.4), rr(1, 1.6)); } for (let z = -15; z < 14; z += 1.5) bush(rr(-47.2, -46.3), z, rr(1.1, 1.8)); for (let z = -10; z < 46; z += 1.5) { if (z > 15) bush(rr(-27.6, -26), z, rr(1.1, 1.8)); bush(rr(29, 30.4), z, rr(1.1, 1.8)); }
  for (const s of [-1, 1]) { areca(s * 4.0, 1.1, 1.05); areca(s * 5.2, .9, 1.2); fern(s * 3.4, 1.9, .55); fern(s * 4.6, 1.9, .6); if (s < 0) continue; heli(s * 6.6, 1, 1); bush(s * 7.7, -.6, 1.1); bush(s * 8.6, -2.5, 1.5); areca(s * 7.6, 1.2, 1.1); }
  for (const [x, z, s] of [[-25.2, 19.4, 1.5], [13.2, 18, 1.5], [15.2, 24.4, 1.8], [19.6, 17.6, 1.7], [21.6, 23.2, 1.9], [13, 27.6, 1.4], [24.6, 21, 2]]) bush(x, z, s);
  for (const [x, z] of [[-25.4, 30.4], [-25.2, 34], [-25.6, 38], [-24.6, 41.6], [-25, 26.4], [-25.2, 21], [-44.8, 11.4], [-45.4, 5.8]]) { areca(x, z, rr(.9, 1.3)); fern(x + .9, z + .5, rr(.5, .7)); bush(x + rr(-.8, .8), z - .8, rr(.6, .9)); }
  for (const [x, z] of [[8.6, -1], [11.2, -1.2], [14, -1.1], [17, -1.2], [20, -.6], [20.2, 3], [20.1, 7], [20.3, 10.4], [18, 12.2], [15.4, 12.3]]) { areca(x, z, rr(.8, 1.15)); fern(x + .6, z + .5, rr(.5, .7)); }
  for (const [x, z] of [[16, 44], [19, 44.4], [22, 44], [13, 45.6], [10.8, 29.6], [8.6, 41.5], [8, 44]]) { areca(x, z, rr(.9, 1.3)); heli(x + .9, z + .4, rr(.8, 1.1)); fern(x - .7, z + .6, rr(.5, .7)); }
  for (const [x, z] of [[-1.2, 42.6], [1.4, 38.4], [2.4, 41.4], [-21.4, 43], [-18.4, 43.4], [5, 38]]) { areca(x, z, rr(1, 1.4)); bush(x + 1.2, z + .8, rr(1.1, 1.8)); bush(x - 1.1, z + 1.4, rr(1, 1.6)); fern(x + .3, z - .9, rr(.6, .8)); }
  for (const [x, z, q] of [[-7.3, -.9, .8], [-7.3, -5, .85], [-7.4, -8.4, .9], [-13.4, -14.2, 1.1], [-18, -14.3, 1.1], [-22.6, -14.2, 1.1], [-26.4, -13.3, 1.1], [-45.6, -2.6, .9], [-29.4, -11.4, 1], [-34.6, -8.4, 1.25], [-37.4, -8.6, 1.3], [-39.6, -8.2, 1.2], [-44, -8.3, 1.25], [-13, -10.6, 1.1], [-19.5, -10.8, 1.1], [-25.4, -10.7, 1.1], [-7.4, -10.2, .9], [-4.4, -10.4, 1], [-1, -10.2, 1.1], [2.4, -10.6, 1], [12.4, 19.6, 1.2], [17.2, 21.2, 1.3], [20.4, 28.4, 1.2], [16.4, 16.6, 1.1]]) { areca(x, z, q); fern(x + .5, z - .8, rr(.5, .7)); if (rnd() < .6) heli(x - .4, z + .9, rr(.7, .95)); }
  for (const q of [4.6, 6.1, 7.6]) for (const s of [-1, 1]) fern(HX + s * q, 5.25 + rr(-.08, .08), rr(.42, .56)); // low, so the lit hall stays open to the garden
  heli(-4.4, 24.2, 1.25); heli(-4.9, 23.2, 1.05); fern(-4.2, 25, .6);

  veg.jali = jaliGeo(); veg.palm0 = crown(24, 58, 11); veg.palm1 = crown(20, 58, 23); veg.trunk = trunk(); veg.areca = areca_(); veg.fern = fernGeo(); veg.heliconia = heliconia(); veg.tree0 = tree(31); veg.tree1 = tree(57); veg.bush = bushGeo(); veg.sprig = sprig(); veg.tuft = tuft();
  const tufts = [], spots = [[0, 10, 8, 4300], [-2.2, 21.5, 6.2, 5600], [6, 19.4, 4.4, 2500], [-6.5, 8.5, 5, 1700], [6, 27, 4.6, 2000], [-9, 18.5, 4.5, 1500], [7.6, 10.4, 3, 900], [3.6, 25.4, 3.6, 1700], [9.6, 9.4, 2.6, 900], [-13.6, 10.4, 3.6, 1700], [-19, 10.4, 3, 1200], [-24, 9.6, 2.6, 800], [-7.5, -1.4, 1.5, 500], [-7.5, -5, 1.5, 500], [-34, 7.8, 3.4, 1700], [-40, 7.8, 3.4, 1500], [-29, 11, 3.4, 900]], groups = [];
  for (const [cx, cz, R, n] of spots) { const from = tufts.length; for (let i = 0; i < n * 3 && tufts.length < from + n; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * R, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (free(x, z, .02)) tufts.push([x, 0, z, rnd() * 6.283, rr(.7, 1.3) * (r > R * .7 ? 1 - (r / R - .7) * 2 : 1)]); } groups.push([cx, cz, R, from, tufts.length - from]); }
  inst.tuft = tufts;
  for (const k in inst) if (!['palm', 'tree', 'jali', 'tuft', 'sprig', 'thicket'].includes(k)) inst[k] = inst[k].filter((p) => p[1] > .01 || free(p[0], p[2], -.2));
  return { bags, lamps, inst, veg, festoonBulbs, masks, AVG, groups };
}

/* ───────── plant geometry: {pos,nor,uv,tint,wind,idx} ───────── */
const G = () => ({ pos: [], nor: [], uv: [], tint: [], wind: [], idx: [] });
const vtx = (g, p, n, u, v, c, w) => { g.pos.push(p.x, p.y, p.z); g.nor.push(n.x, n.y, n.z); g.uv.push(u, v); g.tint.push(...c); g.wind.push(w); return g.pos.length / 3 - 1; };
function rng(s) { return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

function pinnate(g, o, dir, len, droop, leaflets, lw, ll, r, cA, cB, flat = .25) { // one feather frond
  const side = V(-dir.z, 0, dir.x).normalize(), up = V(0, 1, 0), pt = (t) => o.clone().addScaledVector(V(dir.x, 0, dir.z), len * t * (1 - .18 * t * droop)).add(V(0, dir.y * len * t - droop * len * .62 * t * t, 0)), ph = r();
  let last = null; for (let i = 0; i <= 9; i++) { const t = i / 9, p = pt(t), w = .028 * (1 - t * .85) * len / 3.6 + .003, a = vtx(g, p.clone().addScaledVector(side, -w), up, 2.1, 0, [.42, .5, .2], t * t), b = vtx(g, p.clone().addScaledVector(side, w), up, 2.1, 0, [.36, .44, .17], t * t); if (last) g.idx.push(last[0], last[1], a, last[1], b, a); last = [a, b]; }
  for (let i = 0; i < leaflets; i++) for (const s of [-1, 1]) {
    const t = .12 + .87 * (i + r() * .5) / leaflets, p = pt(t), q = pt(Math.min(1, t + .02)), f = q.sub(p).normalize(), k = Math.sin(Math.PI * Math.min(1, .16 + t * .8)) ** .7, L = ll * k * (.9 + r() * .2), sweep = .45 + t * .9;
    const d = side.clone().multiplyScalar(s).addScaledVector(f, sweep).add(V(0, flat * (1 - t) - .1, 0)).normalize(), m = p.clone().addScaledVector(d, L * .5).add(V(0, -L * .05, 0)), e = p.clone().addScaledVector(d, L * .95).add(V(0, -L * (.3 + r() * .25), 0)), wv = f.clone().multiplyScalar(lw * (.8 + .4 * k)), n = d.clone().cross(f).multiplyScalar(-s).normalize(); if (n.y < 0) n.negate(); n.lerp(up, .35).normalize();
    const c = cA.map((v, j) => v + (cB[j] - v) * (r() * .7 + t * .3)), w0 = t * t, w1 = t * t + .12 * ll;
    const a = vtx(g, p, n, 2.1, 0, c.map((v) => v * .72), w0), b = vtx(g, m.clone().sub(wv), n, 2.1, 0, c, w1), h = vtx(g, m.clone().add(wv), n, 2.1, 0, c.map((v) => v * .9), w1), z = vtx(g, e, n, 2.1, 0, c.map((v) => Math.min(1, v * 1.08)), w1 * 1.2); g.idx.push(a, b, h, b, z, h);
  }
  return ph;
}
function crown(n, leaflets, s) { const g = G(), r = rng(s * 991); for (let i = 0; i < n; i++) { const a = i * 2.39996 + r() * .3, k = i / n, el = 1.05 - k * 1.45, d = V(Math.cos(a) * Math.cos(el * .8), Math.sin(el), Math.sin(a) * Math.cos(el * .8)); const old = k > .86; pinnate(g, V(Math.cos(a) * .1, -.1 + (1 - k) * .25, Math.sin(a) * .1), d, 3.5 + r() * .7 - k * .3, .75 + k * .55 + r() * .15, leaflets, .024, .92, r, old ? [.55, .52, .22] : [.25, .38, .12], old ? [.66, .58, .3] : [.45, .58, .2]); } for (let i = 0; i < 8; i++) { const a = i * .9, c = V(Math.cos(a) * .24, -.3 - r() * .18, Math.sin(a) * .24), sg = new THREE.SphereGeometry(.13, 7, 5); blob(g, sg, c, [.55, .5, .2]); } return g; }
function blob(g, sg, c, col) { const p = sg.attributes.position, n = sg.attributes.normal, b = g.pos.length / 3; for (let i = 0; i < p.count; i++) vtx(g, V(p.getX(i) + c.x, p.getY(i) * 1.2 + c.y, p.getZ(i) + c.z), V(n.getX(i), n.getY(i), n.getZ(i)), 2.1, 0, col, 0); for (let i = 0; i < sg.index.count; i++) g.idx.push(b + sg.index.getX(i)); }
function trunk() { const g = G(), n = 12, m = 22; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const t = j / m, a = i / n * 6.2832, r = (.15 - .045 * t + .13 * Math.exp(-t * 16)) * (1 + .03 * Math.sin(j * 2.6)); vtx(g, V(Math.cos(a) * r, t, Math.sin(a) * r), V(Math.cos(a), .02, Math.sin(a)), i / n * 1, t * 5, [1, 1, 1], t); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; g.idx.push(a, b, a + 1, b, b + 1, a + 1); } return g; }
function areca_() { const g = G(), r = rng(4242); for (let i = 0; i < 13; i++) { const a = i * 2.4 + r() * .4, el = .85 + r() * .5, L = 1.35 + r() * .7; pinnate(g, V(Math.cos(a) * .1 * r(), .02, Math.sin(a) * .1 * r()), V(Math.cos(a) * Math.cos(el) * 1.15, Math.sin(el) * 1.25, Math.sin(a) * Math.cos(el) * 1.15), L, .55 + r() * .35, 17, .017, .46, r, [.18, .36, .1], [.42, .62, .2], .4); } return g; }
function fernGeo() { const g = G(), r = rng(777); for (let i = 0; i < 16; i++) { const a = i * 2.4, el = .5 + r() * .7; pinnate(g, V(0, .02, 0), V(Math.cos(a) * Math.cos(el), Math.sin(el) * 1.1, Math.sin(a) * Math.cos(el)), .85 + r() * .35, .85 + r() * .3, 15, .02, .2, r, [.2, .42, .1], [.5, .7, .24], .05); } return g; }
function blade(g, o, a, el, stem, L, W, bend, c, r) { // banana-like leaf on a stalk
  const d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), pt = (t) => { const h = Math.cos(el) * t + bend * t * t * .4, y = Math.sin(el) * t - bend * t * t * .55; return o.clone().addScaledVector(d, h).add(V(0, y, 0)); };
  let l = null; for (let i = 0; i <= 4; i++) { const p = pt(stem * i / 4), A = vtx(g, p.clone().addScaledVector(s, -.014), d, 2.1, 0, [.35, .52, .2], (i / 4) * .3), B = vtx(g, p.clone().addScaledVector(s, .014), d, 2.1, 0, [.3, .46, .18], (i / 4) * .3); if (l) g.idx.push(l[0], l[1], A, l[1], B, A); l = [A, B]; }
  l = null; const N = 9; for (let i = 0; i <= N; i++) { const t = i / N, p = pt(stem + L * t), q = pt(stem + L * t + .01).sub(p).normalize(), n = s.clone().cross(q).normalize(); if (n.y < 0) n.negate(); const w = W * Math.sin(Math.PI * Math.min(1, t ** .72 * .97 + .03)) ** .75, up = w * .28; const wv = .3 + t * .7, sh = .7 + .3 * t, C = c.map((v) => v * sh);
    const A = vtx(g, p.clone().addScaledVector(s, -w).addScaledVector(n, up), n.clone().addScaledVector(s, .35).normalize(), 0, t, C, wv), M = vtx(g, p, n, .5, t, C, wv), B = vtx(g, p.clone().addScaledVector(s, w).addScaledVector(n, up), n.clone().addScaledVector(s, -.35).normalize(), 1, t, C, wv); if (l) g.idx.push(l[0], l[1], A, l[1], M, A, l[1], l[2], M, l[2], B, M); l = [A, M, B]; }
}
function heliconia() { const g = G(), r = rng(99); for (let i = 0; i < 9; i++) blade(g, V((r() - .5) * .3, 0, (r() - .5) * .3), i * 2.4 + r(), 1.1 + r() * .35, .55 + r() * .45, .75 + r() * .35, .13 + r() * .05, .35 + r() * .5, [.92, 1, .85], r);
  for (let f = 0; f < 3; f++) { const o = V((r() - .5) * .35, 0, (r() - .5) * .35), h = .85 + r() * .4, a0 = r() * 6; let l = null; for (let i = 0; i <= 3; i++) { const A = vtx(g, V(o.x - .01, h * i / 3, o.z), V(0, 0, 1), 2.1, 0, [.4, .5, .2], .2 * i / 3), B = vtx(g, V(o.x + .01, h * i / 3, o.z), V(0, 0, 1), 2.1, 0, [.4, .5, .2], .2 * i / 3); if (l) g.idx.push(l[0], l[1], A, l[1], B, A); l = [A, B]; } for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, L = .24 - i * .025, b = V(o.x, h + i * .035 - .05, o.z), d = V(Math.cos(a0) * s, .75, Math.sin(a0) * s).normalize(), e = b.clone().addScaledVector(d, L), m = b.clone().addScaledVector(d, L * .35), nn = V(-Math.sin(a0), .2, Math.cos(a0)); const A = vtx(g, b, nn, 2.1, 0, [.8, .2, .12], .3), B = vtx(g, m.clone().add(V(0, .035, 0)), nn, 2.1, 0, [.95, .33, .14], .3), C = vtx(g, m.clone().add(V(0, -.035, 0)), nn, 2.1, 0, [.85, .22, .12], .3), D = vtx(g, e, nn, 2.1, 0, [.98, .68, .2], .3); g.idx.push(A, C, B, C, D, B); } } return g; }
function card(g, c, dir, size, r, col, w) { const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir.clone().add(V((r() - .5) * 1.1, (r() - .5) * 1.1, (r() - .5) * 1.1)).normalize()), a = r() * 6.28, u = V(Math.cos(a), Math.sin(a), 0).applyQuaternion(q).multiplyScalar(size / 2), v = V(-Math.sin(a), Math.cos(a), 0).applyQuaternion(q).multiplyScalar(size / 2), n = dir.clone().add(V(0, .45, 0)).normalize(); const i = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].map(([x, y, s, t]) => vtx(g, c.clone().addScaledVector(u, x).addScaledVector(v, y), n, s, t, col, w)); g.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]); }
function tree(s) { const g = G(), r = rng(s * 7919), H = 11 + r() * 2; let l = null; for (let j = 0; j <= 6; j++) { const t = j / 6, R = .2 * (1 - t * .6), y = t * H * .85, ring = []; for (let i = 0; i <= 6; i++) { const a = i / 6 * 6.283; ring.push(vtx(g, V(Math.cos(a) * R + Math.sin(t * 3) * .25, y, Math.sin(a) * R), V(Math.cos(a), 0, Math.sin(a)), 2.1, 0, [.34 - .1 * t, .29 - .08 * t, .22 - .06 * t], 0)); } if (l) for (let i = 0; i < 6; i++) g.idx.push(l[i], ring[i], l[i + 1], ring[i], ring[i + 1], l[i + 1]); l = ring; }
  const lumps = []; for (let i = 0; i < 17; i++) { const a = i * 2.4 + r() * .9, t = i / 17, R = (.5 + 2.1 * Math.sin(Math.PI * (.18 + t * .72))) * (.55 + r() * .6), y = H * (.42 + .62 * t) + (r() - .5) * 1.3; lumps.push([V(Math.cos(a) * R, y, Math.sin(a) * R), .75 + r() * .85, .55 + r() * .35]); } lumps.push([V(0, H * 1.08, 0), 1, .9]); const hue = r();
  for (const [c, R, sq] of lumps) { const n = 13 + Math.round(R * 4), sh = .82 + r() * .3; for (let k = 0; k < n; k++) { const z = 1 - 2 * (k + .5) / n, a = k * 2.4 + r() * 1.4, q = Math.sqrt(1 - z * z), d = V(q * Math.cos(a), z, q * Math.sin(a)), f = .45 + r() * .75, p = c.clone().add(V(d.x * R * f * 1.25, d.y * R * f * sq, d.z * R * f * 1.25)), rad = Math.hypot(p.x, p.z) / 2.6, ao = (.42 + .3 * Math.min(1, rad) + .22 * (d.y * .5 + .5) + .3 * Math.max(0, p.y / H - .55)) * sh; const nrm = d.clone().multiplyScalar(.5).add(V(p.x, (p.y - H * .72) * .8, p.z).multiplyScalar(.28)).normalize(); card(g, p, nrm, 1.25 + r() * .95, r, [(.78 + hue * .3) * ao * 1.3, ao * 1.3, .62 * ao * 1.3].map((v) => Math.min(1, v)), .15 + .35 * c.y / H); } } return g; }
function bushGeo() { const g = G(), r = rng(313); for (let k = 0; k < 64; k++) { const a = k * 2.4, z = r(), R = .62, d = V(Math.sqrt(1 - z * z) * Math.cos(a), z, Math.sqrt(1 - z * z) * Math.sin(a)), f = .55 + r() * .5, ao = .32 + .66 * z * f + .15 * f; card(g, d.clone().multiplyScalar(R * f).add(V(0, .3, 0)), d, .62 + r() * .25, r, [ao * .95, ao, ao * .72].map((v) => Math.min(1, v)), .12 * z); } return g; }
function sprig() { const g = G(), r = rng(515); for (let k = 0; k < 6; k++) { const a = k * 2.4, d = V(-.7, .5 * Math.sin(a), .6 * Math.cos(a)).normalize(), ao = .5 + r() * .5; card(g, d.clone().multiplyScalar(.25), d, .95, r, [ao * .95, ao, ao * .75], .05); } return g; }
function tuft() { const g = G(), r = rng(616); for (let k = 0; k < 17; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * .15, b = V(Math.cos(a) * q, 0, Math.sin(a) * q), h = .045 + r() * .055, l = r() * 6.28, lean = V(Math.cos(l), 0, Math.sin(l)).multiplyScalar(.015 + r() * .05), s = V(-lean.z, 0, lean.x).normalize().multiplyScalar(.0048 + r() * .003), c = [.40 + r() * .2, .56 + r() * .15, .16 + r() * .08], up = V(0, 1, 0), A = vtx(g, b.clone().sub(s), up, 2.1, 0, c.map((v) => v * .62), 0), B = vtx(g, b.clone().add(s), up, 2.1, 0, c.map((v) => v * .62), 0), E = vtx(g, b.clone().add(lean).add(V(0, h, 0)), up, 2.1, 0, c.map((v) => Math.min(1, v * 1.15)), 1); g.idx.push(A, B, E); } return g; }
function jaliGeo() { // terracotta breeze block, 0.4 m
  const h = .2, sh = new THREE.Shape([[-h, -h], [h, -h], [h, h], [-h, h]].map((p) => new THREE.Vector2(...p))), petal = (a, r0, r1, w) => { const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [u * c - v * s, u * s + v * c], p = new THREE.Path(), m = (r0 + r1) / 2; p.moveTo(...P(r0, 0)); p.quadraticCurveTo(...P(m, w), ...P(r1, 0)); p.quadraticCurveTo(...P(m, -w), ...P(r0, 0)); return p; };
  for (let i = 0; i < 4; i++) { sh.holes.push(petal(i * Math.PI / 2 + Math.PI / 4, .035, .245, .085)); for (const s of [-1, 1]) { const a = i * Math.PI / 2, c = Math.cos(a), q = Math.sin(a), P = (u, v) => new THREE.Vector2(u * c - v * q, u * q + v * c), p = new THREE.Path(), pts = [P(.075, s * .012), P(.178, s * .012), P(.178, s * .115)]; (s > 0 ? pts : pts.reverse()); p.setFromPoints(pts); p.closePath(); sh.holes.push(p); } }
  const e = new THREE.ExtrudeGeometry(sh, { depth: .09, bevelEnabled: false, curveSegments: 5 }); e.translate(0, 0, -.045); const g = G(), p = e.attributes.position, n = e.attributes.normal; for (let i = 0; i < p.count; i++) { vtx(g, V(p.getX(i), p.getY(i), p.getZ(i)), V(n.getX(i), n.getY(i), n.getZ(i)), 2.1, 0, [.70, .43, .31], 0); g.idx.push(i); } return g; }
