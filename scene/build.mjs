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

export const POOL = { x0: -20.5, x1: -10.5, z0: 27, z1: 33.5, depth: 1.35, y: -0.1 };
export const GROUND = { x0: -30, x1: 34, z0: -12, z1: 58 };
export const SUN = V(0.6, 0.47, 0.66).normalize();

// average linear albedo of textured materials, used for bounced light
const AVG = { plaster: [.86, .85, .82], wood: [.27, .16, .08], pavers: [.33, .11, .08], gravel: [.17, .17, .18], chef: [.75, .62, .42], flamingo: [.08, .16, .07], tiles: [.12, .13, .13], pooltile: [.12, .42, .42], broadleaf: [.06, .2, .04] };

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
  const mask = (x0, x1, z0, z1) => masks.push([x0, x1, z0, z1]);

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
    pts.forEach((p, i) => { rod('paint', p, V(p.x, p.y - .06, p.z), .014, { tint: '#1b1b1a', n: 4 }); bulb(p.x, p.y - .095, p.z); festoonBulbs.push([p.x, p.y - .095, p.z]); if (i % 2 === (o.odd || 0)) lamp(p.x, p.y - .12, p.z, o.i || .85, '#ffb161', { r: .1, halo: 0 }); });
  }
  const festoonBulbs = [];

  /* ───────── paths, decks, gravel ───────── */
  const paver = (x0, x1, z0, z1) => { box('pavers', (x0 + x1) / 2, .02, (z0 + z1) / 2, x1 - x0, .06, z1 - z0, { uv: 1.6, uv0: 0, seg: .4 }); const k = '#8f8b80'; for (const [cx, cz, w, d] of [[x0 - .06, (z0 + z1) / 2, .12, z1 - z0], [x1 + .06, (z0 + z1) / 2, .12, z1 - z0]]) box('plaster', cx, .03, cz, w, .1, d, { tint: k, seg: .8 }); mask(x0 - .15, x1 + .15, z0, z1); };
  paver(-1.3, 1.3, 3.2, 39); box('pavers', 0, .015, 2.6, 13.5, .06, 1.6, { uv: 1.6, uv0: 0, seg: .4 }); mask(-6.9, 6.9, 0, 3.4);
  const slabs = (pts) => pts.forEach(([x, z, w = 1.05, d = .8, ry = 0]) => { soft('plaster', x, .03, z, w, .07, d, .015, { tint: '#b9b3a4', q: 1, ry: ry + (rnd() - .5) * .08, jitter: .16, uv: 1.4 }); mask(x - w / 2, x + w / 2, z - d / 2, z + d / 2); });
  slabs(Array.from({ length: 8 }, (_, i) => [-2.2 - i * 1.22, 12.5, .9, 1.25])); slabs(Array.from({ length: 6 }, (_, i) => [-2.2 - i * 1.15, 24.2 + i * .42, .88, 1.2, -.3])); slabs(Array.from({ length: 6 }, (_, i) => [2.2 + i * 1.2, 31.5, .9, 1.25])); slabs(Array.from({ length: 9 }, (_, i) => [2.2 + i * 1.2, 12, .9, 1.35]));

  /* ───────── the house (from the front photo) ───────── */
  {
    const W = '#fbf8f1';
    box('plaster', 0, .2, -4, 12.2, .5, 8.2, { tint: '#d9d2c4', seg: .6 });
    for (let i = 0; i < 3; i++) box('gloss', 0, .075 + i * .15, 2.5 - i * .32, 6.6 - i * .1, .15, .34 + (i === 2 ? .3 : 0), { tint: '#1d1f1e', seg: .5 });
    box('gloss', 0, .3, .9, 6.5, .3, 1.9, { tint: '#2a2c2b', seg: .5 });
    wall('plaster', 'x', 0, -6, 6, .45, 3.2, .2, [[-2, -1, .45, 2.65], [1, 2, .45, 2.65], [-2.72, -2.28, .75, 2.6], [2.28, 2.72, .75, 2.6], [-5.1, -4.3, .95, 2.6], [4.3, 5.1, .95, 2.6]], { tint: W });
    wall('plaster', 'x', 0, -6, 6, 3.2, 6.15, .2, [[-2.75, -.35, 3.4, 5.6], [.35, 2.75, 3.4, 5.6], [-5, -4.45, 3.7, 5.55], [4.45, 5, 3.7, 5.55]], { tint: W });
    wall('plaster', 'z', -6, -8, 0, .45, 6.15, .2, [[-5.4, -4.2, 4.1, 5.5]], { tint: W }); wall('plaster', 'z', 6, -8, 0, .45, 6.15, .2, [], { tint: W }); wall('plaster', 'x', -8, -6, 6, .45, 6.15, .2, [], { tint: W });
    box('plaster', 0, 3.28, 0.14, 12.5, .13, .14, { tint: W, seg: .5 });
    // portico + balcony
    for (const x of [-2.98, 0, 2.98]) { box('plaster', x, 1.8, 1.65, .34, 2.75, .34, { tint: W, seg: .45 }); box('plaster', x, 4.75, 1.65, .34, 2.75, .34, { tint: W, seg: .45 }); }
    box('plaster', 0, 3.27, .95, 6.45, .26, 1.85, { tint: W, seg: .4 }); box('plaster', 0, 5.88, 1.65, 6.3, .52, .34, { tint: W, seg: .4 }); box('plaster', 0, 3.0, 1.65, 6.3, .32, .32, { tint: W, seg: .4 });
    for (const x of [-2.98, 2.98]) box('plaster', x, 5.88, .8, .32, .52, 1.6, { tint: W, seg: .4 });
    box('wood', 0, 3.41, .85, 5.9, .03, 1.5, { tint: '#c9a27a', seg: .5 });
    for (const y of [4.38, 3.55]) box('paint', 0, y, 1.72, 5.7, .06, .06, { tint: '#ffffff', seg: 1 });
    for (let x = -2.72; x < 2.75; x += .125) if (Math.abs(x) > .17) box('paint', x, 3.96, 1.72, .022, .82, .022, { tint: '#fdfdfb', seg: 2 });
    // sliding doors: left room open to the garden, right room glowing behind curtains
    const frame = (x0, x1, y0, y1, z, t = '#6a4526') => { box('wood', (x0 + x1) / 2, y1 - .04, z, x1 - x0, .08, .14, { tint: t, seg: 1 }); for (const x of [x0 + .04, x1 - .04]) box('wood', x, (y0 + y1) / 2, z, .08, y1 - y0, .14, { tint: t, grain: 'y', seg: .8 }); };
    frame(-2.75, -.35, 3.4, 5.6, 0); frame(.35, 2.75, 3.4, 5.6, 0); box('wood', 1.55, 4.5, 0, .07, 2.2, .1, { tint: '#6a4526', grain: 'y' }); box('glass', 1.55, 4.5, .02, 2.3, 2.1, .01, { seg: 2 });
    curtain('win', .42, 2.68, 3.42, 5.55, -.12, { tint: '#b8854e', amp: .05 });
    curtain('fabric', -2.98, -2.42, 3.42, 5.62, -.2, { tint: '#efe6d2', amp: .05, folds: 5 }); curtain('fabric', -.68, -.16, 3.42, 5.62, -.2, { tint: '#efe6d2', amp: .05, folds: 5 });
    // ground floor doors and louvred windows
    for (const s of [-1, 1]) {
      const x = s * 1.5; frame(x - .5, x + .5, .45, 2.65, .02, '#f2eee4'); at(T(x - .42, 0, .03), () => { box('paint', .42, 1.52, 0, .84, 2.1, .05, { tint: '#f6f2e8', seg: .5 }); for (const [yy, hh] of [[.98, .7], [1.98, .9]]) for (const xx of [.22, .62]) soft('paint', xx, yy, .03, .27, hh, .03, .012, { tint: '#ece6d8', q: 1 }); ball('metal', .78, 1.4, .05, .03, { tint: '#c9a85c', n: 8 }); });
      for (const [a, b, y0, y1] of [[s * 2.5 - .22, s * 2.5 + .22, .75, 2.6], [s * 4.7 - .4, s * 4.7 + .4, .95, 2.6], [s * 4.725 - .275, s * 4.725 + .275, 3.7, 5.55]]) { frame(a, b, y0, y1, .02, '#f2eee4'); put('win', new THREE.PlaneGeometry(b - a - .1, y1 - y0 - .06), T((a + b) / 2, (y0 + y1) / 2, -.03), { tint: '#c79055' }); for (let y = y0 + .12; y < y1 - .1; y += .14) box('paint', (a + b) / 2, y, .03, b - a - .12, .012, .05, { tint: '#ffffff', seg: 3 }); }
      lamp(s * 2.5, 1.7, .25, .9, '#ffb870', { r: .3, halo: 0 }); lamp(s * 4.7, 1.7, .3, 1.2, '#ffb870', { r: .3, halo: 0 }); lamp(s * 4.72, 4.6, .3, .9, '#ffb870', { r: .3, halo: 0 });
      cyl('metal', s * .72, 2.35, .16, .05, .05, .22, { tint: '#8a6a35' }); ball('glow', s * .72, 2.35, .2, .04, { tint: '#ffcf8c' }); lamp(s * .72, 2.3, .34, 2.2, '#ffb870', { r: .06, halo: .55 });
      cyl('glow', s * 1.5, 5.6, .85, .09, .09, .02, { tint: '#ffe0b0' }); lamp(s * 1.5, 5.5, .85, 3, '#ffc27e', { halo: .35 });
    }
    lamp(1.55, 4.5, .35, 2.4, '#ffb067', { r: .5, halo: 0 }); cyl('glow', 0, 2.8, .85, .1, .1, .02, { tint: '#ffe0b0' }); lamp(0, 2.7, .85, 3.4, '#ffc27e', { halo: .3 });
    // roofs: main hip and the gabled porch roof with its white fretwork
    const e = 6.12, y1 = 8.35, a = V(-7, e, .9), b = V(7, e, .9), c = V(7, e, -8.9), d = V(-7, e, -8.9), r0 = V(-2.4, y1, -4), r1 = V(2.4, y1, -4);
    roof([a, b, r1, r0]); roof([b, c, r1]); roof([c, d, r0, r1]); roof([d, a, r0]);
    const p0 = V(-3.9, 6.14, 2.75), p1 = V(3.9, 6.14, 2.75), g0 = V(-.95, 7.92, 1.05), g1 = V(.95, 7.92, 1.05), t = V(0, 8.62, 1.05), k = V(0, 8.62, -3.9);
    roof([p0, p1, g1, g0]); roof([p1, V(3.9, 6.14, -1.5), k, t, g1]); roof([V(-3.9, 6.14, -1.5), p0, g0, t, k]);
    put('paint', polyGeo([g0.clone().add(V(.08, 0, -.05)), g1.clone().add(V(-.08, 0, -.05)), t.clone().add(V(0, -.06, -.05))], .5), I4, { tint: '#fdfcf8' });
    for (let i = -5; i <= 5; i++) { const x = i * .16, h = .7 * (1 - Math.abs(x) / .95); if (h > .08) box('paint', x, 7.92 + h / 2, 1.09, .05, h, .04, { tint: '#ffffff', seg: 1 }); }
    beam('paint', g0.clone().add(V(-.1, -.02, .06)), t.clone().add(V(0, .05, .06)), .06, .12, { tint: '#ffffff' }); beam('paint', g1.clone().add(V(.1, -.02, .06)), t.clone().add(V(0, .05, .06)), .06, .12, { tint: '#ffffff' }); lathe('paint', [[.0, .42], [.02, .3], [.05, .2], [.02, .12], [.06, 0]], 0, 8.6, 1.08, { tint: '#ffffff', n: 8 });
    for (const [q, w] of [[a, b], [b, c], [d, a], [p0, p1], [p1, V(3.9, 6.14, .9)], [V(-3.9, 6.14, .9), p0]]) beam('paint', q.clone().add(V(0, -.09, 0)), w.clone().add(V(0, -.09, 0)), .05, .2, { tint: '#fbf9f3' });

    /* upstairs garden-view room */
    box('wood', -3, 3.38, -3.45, 5.8, .04, 6.7, { uv: 1.5, seg: .35, tint: '#e3c39c' }); box('plaster', -3, 6.08, -3.45, 5.8, .06, 6.7, { tint: '#fffdf8', seg: .45 }); wall('plaster', 'z', -.05, -6.9, -.1, 3.4, 6.1, .1, [], { tint: '#f2ecdf' }); wall('plaster', 'x', -6.85, -5.9, 0, 3.4, 6.1, .1, [], { tint: '#2f5643' });
    for (let z = -5.3; z < -1.5; z += .16) box('wood', -5.86, 4.72, z, .05, 2.64, .09, { grain: 'y', tint: '#b98a5a', seg: .7 });
    at(T(-4.75, 3.4, -3.4), () => {
      box('wood', 0, .17, 0, 2.2, .2, 2.12, { tint: '#8f6038' }); for (const z of [-.72, 0, .72]) soft('fabric', -1.02, .82, z, .12, .95, .7, .05, { tint: '#3d6b50' });
      soft('fabric', .02, .4, 0, 2.06, .3, 1.94, .08, { tint: '#fbfaf6' }); soft('fabric', .22, .56, 0, 1.7, .14, 2.12, .065, { tint: '#ffffff', puff: .03, q: 5 }); soft('fabric', .68, .6, 0, .62, .12, 2.16, .055, { tint: '#35634a', q: 4 });
      for (const z of [-.48, .48]) { pillow(-.72, .68, z, .42, .72, { tint: '#ffffff', rz: .45 }); pillow(-.52, .68, z, .36, .62, { tint: '#f1e7d2', rz: .5 }); } pillow(-.34, .68, 0, .28, .5, { tint: '#e58fa0', rz: .55 });
      for (const z of [-1.42, 1.42]) { box('wood', -.82, .27, z, .42, .5, .48, { tint: '#8f6038' }); cyl('gloss', -.82, .62, z, .07, .04, .2, { tint: '#e9e2d0' }); cyl('glow', -.82, .84, z, .15, .11, .22, { tint: '#ffdcae', open: true, n: 18 }); lamp(-.8, .86, z, 1.9, '#ffb56b', { day: 1, r: .14, halo: .35 }); }
    });
    soft('fabric', -3.2, 3.415, -3.2, 2.9, .02, 3.4, .01, { tint: '#ddd2bb', q: 1 }); at(T(-3.55, 3.4, -1.05, 2.5), () => { soft('fabric', 0, .4, 0, .68, .16, .66, .06, { tint: '#6f9072' }); soft('fabric', 0, .72, -.3, .68, .62, .13, .06, { tint: '#6f9072', rx: -.18 }); for (const s of [-1, 1]) { soft('fabric', s * .36, .52, 0, .1, .28, .64, .045, { tint: '#6f9072' }); for (const z of [-.24, .26]) rod('wood', V(s * .28, 0, z), V(s * .26, .34, z), .02, { tint: '#8f6038' }); } pillow(0, .56, -.12, .4, .3, { tint: '#efe3c8', rx: -1.1 }); });
    cyl('wood', -4.35, 3.72, -.72, .02, .02, .62, { tint: '#8f6038' }); cyl('wood', -4.35, 4.03, -.72, .24, .24, .03, { tint: '#a97b4a', n: 20 }); pot(-5.4, 3.4, -.62, .2, .38, '#cfc6b2');
    (inst.areca ??= []).push([-5.4, 3.72, -.62, 1.1, .42]); cyl('fabric', -2.7, 5.55, -3.5, .3, .22, .24, { tint: '#d9bd8b', open: true, n: 18 }); ball('glow', -2.7, 5.52, -3.5, .07, { tint: '#ffe2b8' }); lamp(-2.7, 5.4, -3.5, 3.2, '#ffc07c', { day: 1, halo: .3 }); rod('paint', V(-2.7, 5.65, -3.5), V(-2.7, 6.08, -3.5), .008, { tint: '#222222' });
    box('wood', -.2, 4.7, -3.4, .05, 1, 1.5, { tint: '#8f6038' }); box('flamingo', -.235, 4.7, -3.4, .02, .9, 1.4, { keepUV: true, seg: 3 });
  }

  /* ───────── nine-bed dorm ───────── */
  {
    const x0 = -21.2, x1 = -14.6, z0 = 6.9, z1 = 18.1, W = '#f4efe3', fl = .32;
    box('plaster', (x0 + x1) / 2 + .9, .14, 12.5, x1 - x0 + 2.2, .34, z1 - z0 + .3, { tint: '#c9c0ae', seg: .6 }); mask(x0 - .4, x1 + 2.4, z0 - .4, z1 + .4);
    box('wood', (x0 + x1) / 2 + .95, fl, 12.5, x1 - x0 + 1.9, .05, z1 - z0, { uv: 1.5, seg: .35, grain: 'z', tint: '#d8b48a' }); box('gloss', x1 + 2.15, .1, 12.5, .4, .2, 4.4, { tint: '#8f8878' });
    wall('plaster', 'z', x0, z0, z1, fl, 4.16, .2, [], { tint: W }); wall('plaster', 'x', z0, x0, x1, fl, 3.28, .2, [], { tint: W }); wall('plaster', 'x', z1, x0, x1, fl, 3.28, .2, [], { tint: '#35604a' });
    for (const [z, t, i] of [[z0, W, 1], [z1, '#35604a', -1]]) for (const s of [-1, 1]) { const g = polyGeo([V(x0, 3.28, z + s * .1), V(x1, 3.28, z + s * .1), V(x1, 3.3, z + s * .1), V(x0, 4.18, z + s * .1)], .6); put('plaster', s > 0 ? g : flip(g), I4, { tint: s === i ? t : W, uv0: 0 }); } box('plaster', x1, 3.2, (z0 + z1) / 2, .2, .24, z1 - z0, { tint: W, uv0: 0 }); wall('plaster', 'z', x1, z0, z1, fl, 3.1, .2, [[8.7, 16.3, fl, 2.85]], { tint: W });
    // folded glass doors
    for (const [z, s] of [[8.75, 1], [16.25, -1]]) for (let i = 0; i < 3; i++) at(T(x1 + .1 + (i % 2) * .02, 0, z + s * (.05 + i * .11), s * (1.35 - i * .08)), () => { box('glass', .42, 1.58, 0, .76, 2.36, .012, { seg: 3 }); for (const [a, b, w, h] of [[.42, .38, .84, .07], [.42, 2.8, .84, .07], [.03, 1.58, .06, 2.45], [.81, 1.58, .06, 2.45]]) box('paint', a, b, 0, w, h, .045, { tint: '#23352b', seg: 2 }); });
    // timber bunk wall: four bunks = eight beds
    const bx = -20.45, L = 2.2, linen = ['#ffffff', '#fbf7ee'];
    for (let i = 0; i < 4; i++) for (let l = 0; l < 2; l++) {
      const z = 8.15 + 1.1 + i * L, y = fl + (l ? 1.68 : .3);
      box('wood', bx, y, z, 1.16, .16, L, { tint: '#c79c6c', seg: .5 }); soft('fabric', bx + .02, y + .17, z, 1.0, .2, L - .16, .06, { tint: '#fdfcf8' });
      soft('fabric', bx + .04, y + .285, z + .28, 1.06, .1, L * .62, .045, { tint: linen[(i + l) % 2], puff: .025, q: 4 }); soft('fabric', bx + .05, y + .325, z + .72, 1.09, .07, .5, .03, { tint: ['#3d6b50', '#6f9072', '#e39aa6', '#d8b25a'][(i + l * 2) % 4], q: 3 });
      pillow(bx - .02, y + .36, z - .72, .72, .44, { tint: '#ffffff', rx: -.25 });
      box('wood', bx - .56, y + .72, z, .04, 1.2, L, { tint: '#b58a5b', grain: 'z', seg: .5 }); box('glow', bx - .52, y + 1.02, z - .7, .03, .07, .26, { tint: '#ffd49a' }); lamp(bx - .3, y + 1.0, z - .7, 1.15, '#ffb870', { day: 1, r: .1, halo: .16 });
      box('wood', bx + .58, y + .12, z - .1, .035, .13, L - .5, { tint: '#c79c6c', seg: .6 }); at(T(bx + .5, y + .2, z + L / 2 - .3, Math.PI / 2), () => curtain('fabric', -.2, .2, 0, 1.22, 0, { tint: '#547a63', amp: .035, folds: 5 }));
    }
    for (let i = 0; i <= 4; i++) box('wood', bx + .55, fl + 1.65, 8.15 + i * L, .1, 3.3, .09, { grain: 'y', tint: '#b58a5b', seg: .5 }); box('wood', bx + .55, fl + 3.26, 12.55, .1, .12, 8.9, { grain: 'z', tint: '#b58a5b' });
    for (const i of [1, 3]) { const z = 8.15 + i * L; for (const d of [-.2, .2]) rod('wood', V(bx + .95, fl, z + d), V(bx + .63, fl + 2.1, z + d), .025, { tint: '#8f6038', n: 6 }); for (let k = 1; k < 7; k++) { const t = k / 7; rod('wood', V(bx + .95 - .32 * t, fl + 2.1 * t, z - .2), V(bx + .95 - .32 * t, fl + 2.1 * t, z + .2), .018, { tint: '#8f6038', n: 5 }); } }
    // ninth bed
    at(T(-17.3, fl, 7.72), () => { box('wood', 0, .2, 0, 2.1, .2, 1.1, { tint: '#c79c6c' }); soft('fabric', 0, .38, 0, 2, .2, 1.0, .06, { tint: '#fdfcf8' }); soft('fabric', .2, .5, .02, 1.5, .1, 1.08, .045, { tint: '#ffffff', puff: .02, q: 4 }); soft('fabric', .68, .54, .03, .5, .07, 1.11, .03, { tint: '#3d6b50' }); pillow(-.72, .57, 0, .44, .7, { rz: .25 }); box('wood', -1.06, .55, 0, .06, .9, 1.1, { tint: '#b58a5b' }); cyl('metal', -.7, 1.45, -.62, .05, .05, .1, { tint: '#8a6a35' }); ball('glow', -.7, 1.38, -.56, .045, { tint: '#ffd49a' }); lamp(-.7, 1.36, -.45, 1.4, '#ffb870', { day: 1, halo: .3 }); });
    soft('fabric', -17.2, fl + .035, 12.5, 2.5, .02, 4, .01, { tint: '#d9cdb2', q: 1 }); soft('fabric', -17.2, fl + .04, 12.5, 1.9, .02, 3.4, .01, { tint: '#7f9d83', q: 1 }); cyl('wood', -17.2, fl + .3, 12.5, .5, .5, .06, { n: 28, tint: '#a97b4a' }); cyl('wood', -17.2, fl + .15, 12.5, .1, .16, .3, { tint: '#8f6038' }); pot(-17.25, fl + .33, 12.45, .1, .16, '#dfe6da');
    for (const [x, z, t] of [[-16.2, 11.3, '#d8b25a'], [-16.1, 13.7, '#e39aa6'], [-18.3, 13.9, '#547a63']]) soft('fabric', x, fl + .2, z, .6, .34, .6, .14, { tint: t, puff: .03, q: 4 });
    for (let i = 0; i < 9; i++) { const y = fl + .35 + Math.floor(i / 3) * .72, x = -19.2 + (i % 3) * .72; box('wood', x, y, z1 - .36, .68, .68, .5, { tint: ['#c79c6c', '#cfa878', '#bd925f'][i % 3], seg: 1 }); cyl('metal', x + .24, y, z1 - .63, .018, .018, .03, { rx: 1.57, tint: '#c9a85c', n: 8 }); }
    for (const z of [9.9, 12.5, 15.1]) { lathe('fabric', [[.06, .26], [.2, .2], [.3, .06], [.32, 0]], -17.4, fl + 2.15, z, { tint: '#c9a86c', n: 20 }); ball('glow', -17.4, fl + 2.2, z, .06, { tint: '#ffe0b0' }); rod('paint', V(-17.4, fl + 2.4, z), V(-17.4, 3.75, z), .008, { tint: '#222222' }); lamp(-17.4, fl + 2.02, z, 3.4, '#ffbd78', { day: 1, r: .15, halo: .42 }); }
    // mono-pitch roof with a veranda on timber posts
    roof([V(-11.9, 2.98, 18.7), V(-11.9, 2.98, 6.3), V(-21.8, 4.3, 6.3), V(-21.8, 4.3, 18.7)], { under: 'wood', underTint: '#e0b98c' });
    for (const z of [6.9, 9, 16, 18.1]) box('wood', -12.6, 1.5, z, .14, 2.6, .14, { grain: 'y', tint: '#8f6038' }); for (const z of [6.9, 9, 11.3, 13.7, 16, 18.1]) beam('wood', V(-12.05, 2.83, z), V(-20.95, 4.02, z), .1, .15, { tint: '#a97b4a' }); beam('wood', V(-12.6, 2.79, 6.5), V(-12.6, 2.79, 18.5), .12, .16, { tint: '#8f6038' }); beam('paint', V(-11.88, 2.94, 6.3), V(-11.88, 2.94, 18.7), .04, .18, { tint: '#fbf9f3' });
    lantern(-12.6, 2.55, 8.8, { drop: .3, i: 1.6 }); lantern(-12.6, 2.55, 16.2, { drop: .3, i: 1.6 });
    for (const z of [7.6, 17.4]) { pot(-13.6, .34, z, .28, .5, '#4c5a50'); (inst.areca ??= []).push([-13.6, .78, z, rnd() * 6, .55]); }
  }

  /* ───────── pool with the flamingo mural ───────── */
  {
    const { x0, x1, z0, z1, depth: D } = POOL, st = '#d9d0bd', cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; mask(x0 - 2.9, x1 + 1.6, z0 - 1.6, z1 + 2.7);
    const deck = (a, b, c, d) => { for (let x = a; x < b - .01; x += 1) for (let z = c; z < d - .01; z += 1) { const w = Math.min(1, b - x), h = Math.min(1, d - z); box('plaster', x + w / 2, .035, z + h / 2, w - .014, .07, h - .014, { tint: st, jitter: .1, seg: .5, uv: 1.6 }); } box('plaster', (a + b) / 2, 0, (c + d) / 2, b - a, .06, d - c, { tint: '#7f796b', seg: 1 }); };
    deck(x0 - 2.5, x0 - .3, z0 - 1.3, z1 + 2.7); deck(x1 + .3, x1 + 1.5, z0 - 1.3, z1 + 2.7); deck(x0 - .3, x1 + .3, z0 - 1.3, z0 - .3); deck(x0 - .3, x1 + .3, z1 + .3, z1 + 2.7);
    for (const [x, z, w, d] of [[cx, z0 - .14, x1 - x0 + .62, .34], [cx, z1 + .14, x1 - x0 + .62, .34], [x0 - .14, cz, .34, z1 - z0], [x1 + .14, cz, .34, z1 - z0]]) soft('plaster', x, .06, z, w, .08, d, .03, { tint: '#efe8d8', q: 2, seg: .5 });
    const face = (w, h, m) => put('pooltile', new THREE.PlaneGeometry(w, h, Math.ceil(w / .5), Math.ceil(h / .35)), m, { uv: 1.6, uv0: 0 });
    face(x1 - x0, z1 - z0, T(cx, -D, cz, 0, -Math.PI / 2)); face(x1 - x0, D + .05, T(cx, -D / 2 + .02, z0)); face(x1 - x0, D + .05, T(cx, -D / 2 + .02, z1, Math.PI)); face(z1 - z0, D + .05, T(x0, -D / 2 + .02, cz, Math.PI / 2)); face(z1 - z0, D + .05, T(x1, -D / 2 + .02, cz, -Math.PI / 2));
    for (let i = 0; i < 4; i++) box('pooltile', x1 - .35 - i * .35, -.28 - i * .29, z0 + 1.1, .7 + i * 0, .3, 2.2, { uv: 1.6, uv0: 0 });
    for (const x of [-18.8, -15.5, -12.2]) for (const [z, s] of [[z0 + .03, 1], [z1 - .03, -1]]) { cyl('glow', x, -.62, z, .11, .11, .03, { rx: 1.571, tint: '#c8fff2', n: 14 }); lamp(x, -.62, z + s * .25, 2.6, '#7ff0e0', { r: .2, halo: 0 }); }
    // mural wall: texture is cropped from the resort's own photo
    const mz = 30.2, mw = 10.8, mh = mw * 449 / 1280; box('plaster', -23.35, mh / 2 + .05, mz, .3, mh + .1, mw + .5, { tint: '#2b4436', seg: .6 }); box('plaster', -23.3, mh + .16, mz, .5, .12, mw + .8, { tint: '#cfc7b5' });
    put('flamingo', new THREE.PlaneGeometry(mw, mh, 24, 9), T(-23.19, mh / 2 + .06, mz, Math.PI / 2), { keepUV: true });
    for (let i = 0; i < 5; i++) { const z = mz - 4.4 + i * 2.2; lamp(-22.7, .2, z, 1.7, '#ffc88c', { r: .15, halo: 0 }); }
    festoon(V(-23, 4.3, 24.4), V(-23, 4.3, 36), .5, 16, { i: .6 }); for (const z of [24.4, 36]) box('paint', -23.05, 2.2, z, .08, 4.4, .08, { tint: '#23352b' });
    for (const [z, r, h, t] of [[25.4, .3, .5, '#8d6a45'], [26.7, .24, .4, '#5b5c57'], [33.6, .26, .42, '#8d6a45'], [34.9, .32, .52, '#5b5c57']]) { pot(-22.7, .07, z, r, h, t); (inst[z % 2 > 1 ? 'fern' : 'areca'] ??= []).push([-22.7, h, z, rnd() * 6, r * 1.9]); }
    // loungers and parasols
    for (const [i, x] of [-18.9, -17.4, -13.9, -12.4].entries()) at(T(x, .07, 35.05, Math.PI + (i % 2 ? .06 : -.06)), () => { box('wood', 0, .26, .1, .66, .05, 1.9, { grain: 'z', tint: '#c79c6c' }); for (const a of [-.28, .28]) for (const b of [-.7, .9]) box('wood', a, .12, b, .05, .26, .05, { tint: '#a97b4a' }); soft('fabric', 0, .33, .42, .62, .1, 1.22, .045, { tint: '#fbf8ef', q: 3 }); soft('fabric', 0, .52, -.48, .62, .1, .82, .045, { tint: '#fbf8ef', rx: .55, q: 3 }); pillow(0, .74, -.72, .42, .22, { tint: i % 2 ? '#e39aa6' : '#3d6b50', rx: .55 }); });
    for (const x of [-18.15, -13.15]) { cyl('wood', x, 1.35, 35.6, .03, .025, 2.6, { tint: '#8f6038', n: 8 }); cyl('plaster', x, .1, 35.6, .28, .26, .12, { tint: '#a59f90', n: 18 }); const g = new THREE.ConeGeometry(1.55, .55, 8, 5, true), p = g.attributes.position; put('fabric', g, T(x, 2.55, 35.6, .39), { tint: '#f3ead3' }); put('fabric', flip(g.toNonIndexed()), T(x, 2.545, 35.6, .39), { tint: '#e9dec4' }); cyl('wood', x, .42, 34.7, .22, .22, .04, { n: 16 }); cyl('wood', x, .22, 34.7, .04, .04, .4, {}); cyl('gloss', x + .06, .5, 34.68, .03, .035, .12, { tint: '#f6c069', n: 8 }); }
    for (const [x, z] of [[-9.4, 26.1], [-9.4, 34.6], [-22.4, 24.2]]) lantern(x, .62, z, { drop: .02, i: 1.3 }), box('wood', x, .15, z, .22, .3, .22, { tint: '#8f6038' });
  }

  /* ───────── play area ───────── */
  {
    const S = '#d8bf8e'; cyl('plaster', 1.2, .02, 46.6, 5.4, 5.4, .05, { tint: S, n: 48, hs: 1, uv: 1 }); put('plaster', new THREE.RingGeometry(0.01, 5.4, 48, 10), T(1.2, .05, 46.6, 0, -Math.PI / 2), { tint: S, uv: 1 }); mask(-4.2, 6.6, 41.2, 52); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; cyl('wood', 1.2 + Math.cos(a) * 5.45, .08, 46.6 + Math.sin(a) * 5.45, .16, .15, .26 + rnd() * .08, { tint: '#a97b4a', n: 8 }); }
    // tower + slide
    at(T(-.9, .05, 47.4, .32), () => {
      for (const x of [-.75, .75]) for (const z of [-.75, .75]) { box('wood', x, 1.55, z, .11, 3.1, .11, { grain: 'y', tint: '#c79c6c' }); }
      box('wood', 0, 1.35, 0, 1.62, .08, 1.62, { tint: '#d8b48a' }); for (const [x, z, w, d] of [[-.75, 0, .05, 1.5], [.75, 0, .05, 1.5], [0, .75, 1.5, .05]]) for (const y of [1.65, 1.95]) box('wood', x, y, z, w, .14, d, { tint: '#8fbf6a' });
      for (let i = 0; i < 4; i++) at(T(0, 0, 0, i * 1.5708), () => put('paint', polyGeo([V(-1.1, 2.75, 1.1), V(1.1, 2.75, 1.1), V(0, 3.8, 0)], .8), I4, { tint: i % 2 ? '#2f7a55' : '#3a8c63' }) || put('wood', flip(polyGeo([V(-1.1, 2.74, 1.1), V(1.1, 2.74, 1.1), V(0, 3.78, 0)], .8)), I4, { tint: '#c79c6c' }));
      const n = 16; for (let i = 0; i < n; i++) { const f = (t) => V(0, 1.38 * (1 - t) ** 1.25 + .16 + .0 * t, -.8 - t * 2.9), p = f(i / n), q = f((i + 1) / n); beam('gloss', p, q, .56, .035, { tint: '#f2b632' }); for (const s of [-.3, .3]) beam('gloss', p.clone().add(V(s, .1, 0)), q.clone().add(V(s, .1, 0)), .04, .2, { tint: '#f2b632' }); }
      for (const s of [-.35, .35]) rod('wood', V(s, 0, 1.7), V(s, 1.4, .85), .03, { tint: '#8f6038' }); for (let k = 1; k < 6; k++) rod('wood', V(-.35, k * .235, 1.7 - k * .143), V(.35, k * .235, 1.7 - k * .143), .025, { tint: '#d9798b' });
    });
    // swings
    at(T(3.6, .05, 47.2, -.5), () => { for (const x of [-1.7, 1.7]) for (const s of [-1, 1]) beam('wood', V(x + Math.sign(x) * .18, 0, s * .95), V(x, 2.45, 0), .1, .1, { tint: '#c79c6c' }); beam('wood', V(-1.95, 2.48, 0), V(1.95, 2.48, 0), .12, .12, { tint: '#c79c6c' }); for (const [x, c, a] of [[-.75, '#2f7a55', .14], [.75, '#d9798b', -.1]]) at(T(x, 2.44, 0, 0, a), () => { for (const s of [-.2, .2]) rod('fabric', V(s, 0, 0), V(s, -1.95, 0), .012, { tint: '#cdb98c' }); box('gloss', 0, -1.96, 0, .46, .035, .2, { tint: c }); }); });
    // see-saw and stepping stumps
    at(T(1.3, .05, 43.7, 1.25), () => { cyl('wood', 0, .24, 0, .13, .13, .42, { rz: 1.571, tint: '#8f6038' }); at(T(0, .42, 0, 0, .13), () => { box('wood', 0, 0, 0, .24, .06, 2.8, { grain: 'z', tint: '#c79c6c' }); for (const s of [-1, 1]) { rod('metal', V(-.16, .2, s * .95), V(.16, .2, s * .95), .015, { tint: '#d9798b' }); rod('metal', V(0, 0, s * .95), V(0, .2, s * .95), .015, { tint: '#d9798b' }); soft('gloss', 0, .06, s * 1.22, .26, .05, .26, .02, { tint: '#2f7a55', q: 2 }); } }); });
    for (const [x, z, h] of [[-3.2, 44.6, .22], [-2.7, 44, .34], [-2, 43.6, .26], [-1.3, 43.3, .4], [-.5, 43.1, .3]]) { cyl('wood', x, h / 2 + .04, z, .21, .2, h, { tint: '#a97b4a', n: 14 }); }
    for (const [x, z] of [[-3.9, 42.4], [5.8, 42.6], [6.6, 49]]) { box('paint', x, 1.35, z, .07, 2.7, .07, { tint: '#23352b' }); lantern(x, 2.62, z, { drop: .05, i: 2.6 }); } festoon(V(-3.9, 2.75, 42.4), V(5.8, 2.75, 42.6), .45, 18, { i: .5 });
  }

  /* ───────── open kitchen (from the jali and chef-mural photos) ───────── */
  {
    const x0 = 15, x1 = 23.2, z0 = 26.4, z1 = 36.6, fl = .16, K = '#1c1f1e'; mask(9.6, x1 + .6, z0 - 1.6, z1 + 1);
    box('gravel', 12.3, .0, 31.5, 5.6, .05, 12.4, { uv: 2.2, seg: .4, uv0: 0 }); box('plaster', 9.5, .05, 31.5, .14, .16, 12.5, { tint: '#8f8b80' }); slabs([[10.4, 31.5, .8, 1.3], [11.4, 31.7, .8, 1.3], [12.4, 31.4, .8, 1.3], [13.4, 31.6, .8, 1.3]]);
    box('plaster', (x0 + x1) / 2, .06, (z0 + z1) / 2, x1 - x0 + .3, .2, z1 - z0 + .3, { tint: '#a39c8c', seg: .4, uv: 1.4 });
    // back wall with the resort's chef mural above its patterned tiles
    wall('plaster', 'z', x1, z0, z1, fl, 4.35, .18, [], { tint: '#f0e4c8' }); const mh = 2.62, mw = mh * 1024 / 552; put('chef', new THREE.PlaneGeometry(mw, mh, 16, 10), T(x1 - .1, 2.72, 31.5, -Math.PI / 2), { keepUV: true }); for (const s of [-1, 1]) { box('wood', x1 - .12, 2.72 + s * (mh / 2 + .04), 31.5, .07, .09, mw + .17, { grain: 'z', tint: '#8f6038' }); box('wood', x1 - .12, 2.72, 31.5 + s * (mw / 2 + .04), .07, mh, .09, { grain: 'y', tint: '#8f6038' }); }
    { const g = new THREE.PlaneGeometry(z1 - z0 - .2, .5, 24, 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (z1 - z0 - .2) / 2.98); put('tiles', g, T(x1 - .1, 1.15, 31.5, -Math.PI / 2), { keepUV: true }); }
    for (const z of [z0, z1]) { box('paint', (x0 + x1) / 2, .55, z, x1 - x0, .8, .1, { tint: K, seg: .5 }); for (let i = 0; i < 20; i++) for (let j = 0; j < 6; j++) (inst.jali ??= []).push([x0 + .2 + i * .41, 1.15 + j * .4, z, 0, 1]); box('paint', (x0 + x1) / 2, 3.35, z, x1 - x0, .08, .12, { tint: K }); }
    box('paint', x0, .55, 27.95, .1, .8, 3.1, { tint: K }); for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) (inst.jali ??= []).push([x0, 1.15 + j * .4, 26.62 + i * .41, Math.PI / 2, 1]);
    for (const [x, z, h] of [[x0, z0, 3.3], [x0, 29.5, 3.3], [x0, z1, 3.3], [19, z0, 3.9], [19, z1, 3.9]]) box('paint', x, h / 2 + fl, z, .11, h, .11, { tint: K, seg: .6 });
    roof([V(13.6, 3.28, 25.7), V(13.6, 3.28, 37.3), V(23.9, 4.55, 37.3), V(23.9, 4.55, 25.7)], { tint: '#262b2a', under: 'paint', underTint: '#2a2d2c', trim: 1 }); for (let z = 26.4; z < 37; z += 1.7) beam('paint', V(13.75, 3.1, z), V(23.1, 4.25, z), .07, .12, { tint: K }); for (const x of [15, 18, 21]) beam('paint', V(x, 3.28 + (x - 13.6) * .1233 - .3, 25.9), V(x, 3.28 + (x - 13.6) * .1233 - .3, 37.1), .06, .1, { tint: K });
    // bar at the open front
    box('wood', 15.35, .62, 33.3, .08, .95, 5.0, { grain: 'y', tint: '#8f6038' }); box('wood', 15.45, 1.13, 33.3, .62, .07, 5.3, { grain: 'z', tint: '#c79c6c' });
    for (const z of [31.4, 32.5, 33.6, 34.7]) { cyl('wood', 14.55, .84, z, .19, .19, .06, { n: 18, tint: '#a97b4a' }); for (let i = 0; i < 4; i++) { const a = i * 1.571 + .78; rod('metal', V(14.55 + Math.cos(a) * .2, .03, z + Math.sin(a) * .2), V(14.55 + Math.cos(a) * .11, .82, z + Math.sin(a) * .11), .012, { tint: K }); } put('metal', new THREE.TorusGeometry(.165, .01, 5, 18), T(14.55, .34, z, 0, 1.571), { tint: K }); }
    // back counter: range, pans, plates, plants
    box('paint', 22.65, .6, 31.5, .8, .86, 9.2, { tint: '#23352b', seg: .5 }); for (let z = 27.4; z < 36; z += .9) box('paint', 22.235, .62, z, .02, .72, .8, { tint: '#2d4638' }); box('gloss', 22.62, 1.05, 31.5, .88, .05, 9.3, { tint: '#2a2d2c', seg: .4 });
    box('metal', 22.6, 1.1, 32.7, .62, .06, 1.5, { tint: '#3a3d3d' }); for (const z of [32.3, 33.1]) { cyl('metal', 22.6, 1.15, z, .13, .13, .03, { tint: '#151515', n: 14 }); } lathe('metal', [[0, 0], [.2, 0], [.23, .05], [.23, .26], [.25, .27], [.21, .28], [0, .28]], 22.6, 1.17, 33.1, { tint: '#b0744a', n: 22 }); lathe('metal', [[0, 0], [.14, 0], [.24, .1], [.22, .1], [0, .03]], 22.6, 1.17, 32.3, { tint: '#2a2a2a', n: 20 }); beam('metal', V(22.4, 1.26, 32.2), V(22.05, 1.34, 31.95), .03, .03, { tint: '#2a2a2a' });
    for (let i = 0; i < 9; i++) cyl('gloss', 22.6, 1.09 + i * .018, 30.6, .13, .13, .014, { tint: '#f4f0e6', n: 20 }); for (const [z, r] of [[27.6, .12], [28.2, .1], [28.75, .13], [35.4, .13]]) { pot(22.6, 1.08, z, r, r * 1.6, '#f3efe6'); (inst.fern ??= []).push([22.6, 1.08 + r * 1.4, z, rnd() * 6, .26]); } for (const z of [29.5, 29.75, 30]) lathe('gloss', [[0, 0], [.05, 0], [.055, .16], [.02, .22], [.02, .28], [0, .28]], 22.65, 1.08, z, { tint: ['#7a8f3a', '#b5792c', '#8c3a2a'][Math.round((z - 29.5) * 4)], n: 10 });
    // island
    box('wood', 19, .6, 31.6, 1.05, .86, 3.6, { grain: 'y', tint: '#8f6038', seg: .5 }); box('wood', 19, 1.06, 31.6, 1.3, .08, 3.9, { grain: 'z', tint: '#d8b48a', seg: .4 });
    soft('wood', 18.8, 1.125, 32.7, .42, .04, .7, .02, { tint: '#8f6038', q: 1 }); for (let i = 0; i < 9; i++) ball('gloss', 18.7 + rnd() * .26, 1.18, 32.45 + rnd() * .5, .038 + rnd() * .014, { tint: ['#c8402c', '#e2a53a', '#5c8f3a'][i % 3], n: 8 }); lathe('gloss', [[0, 0], [.09, 0], [.2, .1], [.21, .12], [.19, .12], [0, .03]], 19.1, 1.1, 31.5, { tint: '#efe9dc', n: 22 }); for (let i = 0; i < 7; i++) ball('gloss', 19.1 + (rnd() - .5) * .2, 1.22 + rnd() * .04, 31.5 + (rnd() - .5) * .2, .05, { tint: ['#e8a33a', '#d86f3a', '#a8b94a'][i % 3], n: 8 }); for (let i = 0; i < 3; i++) lathe('gloss', [[0, 0], [.12, 0], [.15, .03], [.13, .03], [0, .012]], 18.7, 1.1 + i * .02, 30.5, { tint: '#f4f0e6', n: 20 });
    // rope-and-bamboo light with six filament bulbs, straight from the photo
    at(T(19, 3.0, 31.6, Math.PI / 2), () => { cyl('wood', 0, 0, 0, .04, .04, 1.9, { rz: 1.571, tint: '#8e2f1f', n: 10 }); for (const s of [-1, 1]) { rod('fabric', V(s * .9, 0, 0), V(s * .35, .95, 0), .014, { tint: '#b89058' }); cyl('fabric', s * .9, 0, 0, .055, .055, .14, { rz: 1.571, tint: '#b89058' }); } for (let i = 0; i < 6; i++) { const x = -.75 + i * .3, l = .34 + (i % 2) * .15; cyl('fabric', x, 0, 0, .055, .055, .05, { rz: 1.571, tint: '#b89058' }); rod('fabric', V(x, 0, 0), V(x, -l, 0), .02, { tint: '#c9a064' }); cyl('fabric', x, -l - .03, 0, .06, .02, .11, { tint: '#d3a862', open: true, n: 9 }); lathe('glass', [[.02, -.07], [.05, -.14], [.052, -.19], [.03, -.235], [0, -.25]], x, -l, 0, { n: 10 }); cyl('glow', x, -l - .15, 0, .014, .014, .1, { tint: '#ffb04a', n: 6 }); lamp(x, -l - .18, 0, 2.6, '#ffa94f', { r: .06, halo: .6, day: 1 }); } });
    for (const z of [28.2, 34.6]) { lamp(20.4, 3.45, z, 7.5, '#ffbf80', { halo: 0, day: 1, r: .3 }); cyl('glow', 20.4, 3.72, z, .1, .1, .03, { tint: '#ffe0b0' }); }
    for (const z of [26.6, 29.4, 33, 36.4]) lantern(13.95, 2.78, z, { drop: .4, i: 3.6 }); for (const z of [30.4, 32.4, 34.4]) { lathe('fabric', [[.03, .26], [.12, .22], [.2, .08], [.21, 0]], 15.5, 2.3, z, { tint: '#d2ab6c', n: 18 }); ball('glow', 15.5, 2.36, z, .045, { tint: '#ffe0b0' }); rod('paint', V(15.5, 2.5, z), V(15.5, 3.4, z), .007, { tint: '#222222' }); lamp(15.5, 2.26, z, 2.8, '#ffbd78', { r: .12, halo: .35 }); }
    // heliconia bed with red laterite
    for (const [a, b] of [[25.6, 29.6]]) { box('terra', 14.35, .12, (a + b) / 2, .95, .14, b - a, { tint: '#8c3a2c', seg: .3 }); for (const [x, w, z, d] of [[13.8, .14, (a + b) / 2, b - a + .2], [14.35, 1.1, a - .05, .14], [14.35, 1.1, b + .05, .14]]) box('plaster', x, .13, z, w, .28, d, { tint: '#9b968a', seg: .5 }); for (let i = 0; i < 90; i++) { const s = .03 + rnd() * .04; box('terra', 14.35 + (rnd() - .5) * .8, .2, a + rnd() * (b - a), s * 1.4, s, s * 1.2, { tint: ['#9c4232', '#7f3226', '#b05541'][i % 3], ry: rnd() * 3, rx: rnd() }); } for (let z = a + .3; z < b; z += .5) (inst.heliconia ??= []).push([14.35 + (rnd() - .5) * .3, .16, z, rnd() * 6, .8 + rnd() * .3]); }
    for (let z = 37.3; z < 40; z += .8) (inst.heliconia ??= []).push([14 + rnd(), 0, z, rnd() * 6, 1 + rnd() * .3]);
  }

  /* ───────── party hall ───────── */
  {
    const x0 = 14, x1 = 26.4, z0 = 3.8, z1 = 20.2, zc = 12, fl = .36, ey = 3.7, ry = 7.3, WD = '#9a6a3e'; mask(12.4, x1 + 1, z0 - .8, z1 + .8);
    box('plaster', (x0 + x1) / 2, .15, zc, x1 - x0 + .8, .34, z1 - z0 + .8, { tint: '#cbc2ae', seg: .7 }); for (let i = 0; i < 2; i++) box('plaster', x0 - .55 - i * .36, .13 - i * .1, zc, .5, .2, 6.6, { tint: '#d9d0bd', seg: .5 }); box('floor', (x0 + x1) / 2, fl, zc, x1 - x0 + .5, .05, z1 - z0 + .5, { seg: .4, uv: 1.8, tint: '#ffffff', grain: 'x' });
    const trussZ = (x, big) => { for (const z of [z0, z1]) { box('wood', x, (ey + fl) / 2, z, .24, ey - fl, .24, { grain: 'y', tint: WD, seg: .6 }); box('plaster', x, fl + .25, z, .4, .5, .4, { tint: '#e7dfcd' }); } const P = V(x, ry - .12, zc), a = V(x, ey, z0 - .1), b = V(x, ey, z1 + .1); beam('wood', a, P, .16, .24, { tint: WD }); beam('wood', b, P, .16, .24, { tint: WD }); beam('wood', V(x, ey + .1, z0), V(x, ey + .1, z1), .16, .24, { tint: WD }); beam('wood', V(x, ey + .15, zc - .001), P, .14, .14, { tint: WD }); for (const s of [-1, 1]) { beam('wood', V(x, ey + .15, zc), V(x, (ey + ry) / 2 + .05, zc + s * 4.1), .1, .12, { tint: WD }); beam('wood', V(x, ey + .15, zc + s * 4.1), V(x, (ey + ry) / 2 + .02, zc + s * 4.1), .1, .1, { tint: WD }); } };
    for (const x of [14.1, 18.1, 22.1, 26.2]) trussZ(x); for (const z of [8.1, 15.9]) { box('wood', 14.1, (ey + fl) / 2, z, .24, ey - fl, .24, { grain: 'y', tint: WD, seg: .6 }); box('plaster', 14.1, fl + .25, z, .4, .5, .4, { tint: '#e7dfcd' }); }
    const o = { under: 'wood', underTint: '#c99b68', tint: '#35706a' }, ex = .9; roof([V(x1 + ex, ey - .28, z0 - 1), V(x0 - ex, ey - .28, z0 - 1), V(x0 - ex, ry, zc), V(x1 + ex, ry, zc)], o); roof([V(x0 - ex, ey - .28, z1 + 1), V(x1 + ex, ey - .28, z1 + 1), V(x1 + ex, ry, zc), V(x0 - ex, ry, zc)], o);
    for (const s of [[z0 - 1, zc], [z1 + 1, zc]]) beam('paint', V(x0 - ex, ey - .3, s[0]), V(x0 - ex, ry + .02, s[1]), .05, .26, { tint: '#fbf9f3' }); for (let i = 1; i < 6; i++) for (const s of [-1, 1]) { const t = i / 6, z = zc + s * (z1 - zc) * (1 - t), y = ey + (ry - ey) * t - .16; beam('wood', V(x0 - .7, y, z), V(x1 + .7, y, z), .08, .1, { tint: '#b98a5a' }); }
    // green wall + round flower arch on the stage
    box('wood', 24.9, fl + .15, zc, 2.8, .3, 7.6, { tint: '#d8b48a', seg: .4 }); wall('plaster', 'z', x1 - .1, z0 + .1, z1 - .1, fl, ey + .05, .16, [], { tint: '#28483a' }); put('metal', new THREE.TorusGeometry(1.55, .045, 8, 56), T(25.1, fl + 1.85, zc, Math.PI / 2), { tint: '#d9b566' });
    for (let i = 0; i < 95; i++) { const a = rr(-.6, 2.5) + (rnd() < .3 ? 2.9 : 0), r = 1.55 + rr(-.16, .16), c = ['#f3a9b6', '#e58393', '#fff4ec', '#f7cfd4', '#ffffff'][i % 5]; const s = rr(.06, .13); ball('fabric', 25.05 + rr(-.13, .13), fl + 1.85 + Math.sin(a) * r, zc + Math.cos(a) * r, s, { tint: c, n: 7, m: 5, sy: .8 }); } for (let i = 0; i < 26; i++) { const a = rr(-.7, 2.6) + (rnd() < .3 ? 2.9 : 0); (inst.sprig ??= []).push([25.2, fl + 1.85 + Math.sin(a) * 1.55, zc + Math.cos(a) * 1.55, rnd() * 6, rr(.2, .34)]); }
    for (let i = 0; i < 150; i++) (inst.sprig ??= []).push([x1 - .3, rr(fl + .2, ey), rr(z0 + .3, z1 - .3), rnd() * 6, rr(.45, .75)]); for (const z of [9.2, 14.8]) lamp(25.2, fl + .5, z, 4.2, '#ffc58a', { r: .2, halo: 0 }); lamp(24.6, 3.3, zc, 4.5, '#ffd2a0', { halo: 0, r: .3 });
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
    // drapes, festoons and woven pendants
    for (const [z, s] of [[z0 + .15, 1], [8.0, -1], [8.2, 1], [15.8, -1], [16, 1], [z1 - .15, -1]]) at(T(14.1, 0, z, -Math.PI / 2), () => curtain('fabric', s > 0 ? 0 : -1.05, s > 0 ? 1.05 : 0, fl + .05, ey - .05, 0, { tint: '#fffaf0', amp: .05, folds: 7, ny: 12, tie: -s }));
    for (let i = 0; i < 4; i++) { const x = 15.6 + i * 2.7; festoon(V(x, ey + .35, z0 + .3), V(x, ry - .55, zc), .5, 13, { odd: i % 2, i: .95 }); festoon(V(x, ey + .35, z1 - .3), V(x, ry - .55, zc), .5, 13, { odd: i % 2, i: .95 }); }
    for (const [x, z] of [[16.6, 9.2], [16.6, 14.8], [20.4, 9.2], [20.4, 14.8], [18.5, 12]]) { const y = z === 12 ? 4.6 : 3.75, s = z === 12 ? 1.5 : 1; lathe('fabric', [[.05, .34], [.2, .3], [.36, .16], [.4, 0]].map((p) => [p[0] * s, p[1] * s]), x, y, z, { tint: '#d2ab6c', n: 22 }); ball('glow', x, y + .1, z, .08 * s, { tint: '#ffe0b0' }); rod('paint', V(x, y + .34 * s, z), V(x, 5.6, z), .008, { tint: '#222222' }); lamp(x, y - .05, z, 5.5 * s, '#ffbd78', { r: .2, halo: .6 }); }
    for (const z of [7.4, 16.6]) { pot(12.9, 0, z, .34, .62, '#e7dfcd'); (inst.areca ??= []).push([12.9, .5, z, rnd() * 6, .8]); lantern(13.4, 3.1, z + (z < 12 ? -1.6 : 1.6), { drop: .3, i: 2 }); }
  }

  /* lawn tables from the front photo */
  for (const [x, z] of [[-5.6, 8.6], [5.6, 8.6], [-6.4, 16.4], [6.4, 16.2]]) { clothTable(x, z, .85, '#ecc75f'); mask(x - .9, x + .9, z - .9, z + .9); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + .4 + x; chair(x + Math.cos(a) * 1.3, z + Math.sin(a) * 1.3, -a - Math.PI / 2 + (rnd() - .5) * .25, { tint: '#fbfaf5', cushion: '#f3ead3' }); } at(T(x, .755, z), () => { pot(0, 0, 0, .07, .14, '#f3efe6'); lamp(0, .3, 0, .8, '#ffb161', { r: .12, halo: .3 }); cyl('glow', .18, .05, .1, .02, .012, .06, { tint: '#ffc36e', n: 6 }); }); (inst.fern ??= []).push([x, .86, z, rnd() * 6, .24]); }
  // garden bollards along the red path
  for (const z of [6, 11, 16, 21, 26, 31, 36]) for (const s of [-1, 1]) { const x = s * 1.75; cyl('metal', x, .22, z, .04, .04, .44, { tint: '#23352b', n: 8 }); cyl('glow', x, .4, z, .043, .043, .06, { tint: '#ffd49a', n: 8 }); lamp(x, .46, z, .95, '#ffb870', { r: .08, halo: .22 }); }
  // festoon canopy over the front lawn, hung between palms
  festoon(V(-4.4, 4.5, 5.6), V(-9.8, 4.6, 21.8), .9, 24, { i: .7 }); festoon(V(4.6, 4.5, 6.4), V(7.9, 4.6, 22.8), .9, 24, { i: .7 });

  /* ───────── planting ───────── */
  const palms = [[-4.6, 5.4, 8.6], [4.5, 6.2, 9], [10.2, 21.9, 9.4], [-9.8, 3.6, 9.4], [-9.9, 22.2, 8.4], [8, 23.2, 9.2], [-24.8, 22.6, 10.4], [-8, 37.2, 8.8], [9.6, 40.2, 9.4], [-25, 38, 10.6], [28.6, 23.6, 10.6], [-12.9, 3.2, 10], [10.8, 2.2, 9.8], [-7.6, 48.6, 9.6]];
  inst.palm = palms.map(([x, z, h], i) => { mask(x - .3, x + .3, z - .3, z + .3); lamp(x + .6, .15, z + .6, 1.5, '#ffd09a', { halo: 0, r: .1 }); return [x, 0, z, rnd() * 6.28, h, rr(-.06, .06), rr(-.06, .06), i % 2]; });
  const free = (x, z, p = 0) => !masks.some((m) => x > m[0] - p && x < m[1] + p && z > m[2] - p && z < m[3] + p);
  inst.tree = []; for (let i = 0; i < 1400 && inst.tree.length < 150; i++) { const x = rr(-62, 66), z = rr(-48, 92); if (x > -28.5 && x < 31 && z > -13 && z < 55.5) continue; const d = Math.max(-28 - x, x - 31, -13 - z, z - 55, 0); if (rnd() < d / 42) continue; if (inst.tree.some((t) => Math.hypot(t[0] - x, t[2] - z) < 3.4)) continue; inst.tree.push([x, 0, z, rnd() * 6.28, rr(.8, 1.35)]); }
  inst.thicket = []; for (let i = 0; i < 6000 && inst.thicket.length < 330; i++) { const x = rr(-48, 52), z = rr(-33, 76), d = Math.max(-28 - x, x - 31, -12.5 - z, z - 55.5); if (d < 0 || d > 19) continue; if (inst.thicket.some((t) => Math.hypot(t[0] - x, t[2] - z) < 1.9)) continue; inst.thicket.push([x, 0, z, rnd() * 6.28, rr(2.2, 3.5) + d * .16]); }
  const bush = (x, z, s) => (inst.bush ??= []).push([x, 0, z, rnd() * 6.28, s]), areca = (x, z, s) => (inst.areca ??= []).push([x, 0, z, rnd() * 6.28, s]), heli = (x, z, s) => (inst.heliconia ??= []).push([x, 0, z, rnd() * 6.28, s]), fern = (x, z, s) => (inst.fern ??= []).push([x, 0, z, rnd() * 6.28, s]);
  for (let x = -27.5; x < 31; x += 1.5) { bush(x + rr(-.5, .5), rr(-11.8, -10), rr(1.1, 1.9)); bush(x + rr(-.5, .5), rr(53.4, 55), rr(1, 1.7)); } for (let z = -10; z < 54; z += 1.5) { bush(rr(-27.6, -26), z, rr(1.1, 1.8)); bush(rr(29, 30.4), z, rr(1.1, 1.8)); }
  for (const s of [-1, 1]) { areca(s * 4.0, 1.1, 1.05); areca(s * 5.2, .9, 1.2); fern(s * 3.4, 1.9, .55); fern(s * 4.6, 1.9, .6); heli(s * 6.6, 1, 1); bush(s * 7.7, -.6, 1.1); bush(s * 8.6, -2.5, 1.5); areca(s * 7.6, 1.2, 1.1); }
  for (const [x, z] of [[-8.2, 25.4], [-8.4, 27], [-8.3, 32.6], [-8.6, 34], [-24.6, 25], [-24.8, 28], [-24.6, 31], [-24.7, 34]]) { heli(x, z, rr(.9, 1.2)); fern(x + rr(.4, .8), z + rr(.3, .8), rr(.5, .7)); }
  for (const [x, z] of [[-13.2, 20.2], [-15, 20.8], [-17, 20.4], [-19.2, 20.9], [-21.4, 20.3], [-11.8, 5.2], [-15, 4.8], [-18, 5]]) { areca(x, z, rr(.9, 1.3)); fern(x + .9, z + .5, rr(.5, .7)); bush(x + rr(-.8, .8), z - .8, rr(.6, .9)); }
  for (const [x, z] of [[11.6, 3.4], [12, 21.2], [14.5, 22.4], [17, 23], [20, 22.8], [23, 23.2], [16, 39], [19, 39.4], [22, 39], [13, 41], [10.8, 24.2]]) { areca(x, z, rr(.9, 1.3)); heli(x + .9, z + .4, rr(.8, 1.1)); fern(x - .7, z + .6, rr(.5, .7)); }
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, x = 1.2 + Math.cos(a) * 7.4, z = 47 + Math.sin(a) * 6.8; if (z < 43.5 && Math.abs(x) < 6) continue; rnd() < .5 ? fern(x, z, rr(.5, .8)) : areca(x, z, rr(.7, 1.1)); if (rnd() < .5) bush(x * 1.25, z + 1.2, rr(.7, 1.1)); }

  veg.jali = jaliGeo(); veg.palm0 = crown(24, 58, 11); veg.palm1 = crown(20, 58, 23); veg.trunk = trunk(); veg.areca = areca_(); veg.fern = fernGeo(); veg.heliconia = heliconia(); veg.tree0 = tree(31); veg.tree1 = tree(57); veg.bush = bushGeo(); veg.sprig = sprig(); veg.tuft = tuft();
  const tufts = [], spots = [[0, 19.5, 6.5, 5200], [-10, 12.5, 5, 1500], [-7, 24, 5.5, 3600], [-3, 39, 5, 3000], [7.5, 29.5, 4, 1200], [9.5, 13.5, 4.5, 1700], [0, 9, 9, 3600]], groups = [];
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
