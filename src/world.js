import { createTuner } from './tuner.js';
import { createSharp } from './sharp.js';
import {
  WebGLRenderer, Scene, PerspectiveCamera, DirectionalLight, Color, Vector3, FogExp2, Mesh, InstancedMesh, Matrix4, Quaternion, Euler, BufferGeometry, InstancedBufferGeometry, BufferAttribute, Float32BufferAttribute, InstancedBufferAttribute,
  MeshStandardMaterial, MeshLambertMaterial, MeshBasicMaterial, ShaderMaterial, TextureLoader, SRGBColorSpace, RepeatWrapping, ClampToEdgeWrapping, DoubleSide, BackSide, AdditiveBlending, ACESFilmicToneMapping, PCFShadowMap, PMREMGenerator,
  WebGLCubeRenderTarget, CubeCamera, HalfFloatType, LinearMipmapLinearFilter, SphereGeometry, PlaneGeometry, Points, DataTexture, RedFormat, LinearFilter, ShapeGeometry, Shape, Path, Group, Vector2, UniformsLib, UniformsUtils, Sphere, ShaderChunk,
} from 'three';
import { sample, STOPS } from './path.js';

const U = { uTime: { value: 0 }, uSky: { value: new Color(1, 1, 1) }, uLamp: { value: .12 }, uNight: { value: 0 }, uEnv: { value: 1 }, uSun: { value: new Color() }, uSunDir: { value: new Vector3() }, uHor: { value: new Color() }, uZen: { value: new Color() }, uPx: { value: 900 }, uBias: { value: 0 }, uSeed: { value: 0 } };
const mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const track = (keys) => (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], k = sm(a[0], b[0], t); return a[1].map((v, j) => mix(v, b[1][j], k)); };
const SKYMUL = track([[0, [1, 1, 1]], [.36, [.92, .82, .78]], [.56, [.52, .40, .46]], [.78, [.09, .10, .17]], [1, [.034, .046, .085]]]);
const SUNC = track([[0, [3.7, 3.0, 2.15]], [.36, [3.5, 2.35, 1.35]], [.54, [1.7, .72, .3]], [.66, [0, 0, 0]], [1, [0, 0, 0]]]);
const HOR = track([[0, [.62, .74, .80]], [.36, [.80, .66, .50]], [.56, [.95, .47, .27]], [.78, [.13, .12, .17]], [1, [.030, .046, .062]]]);
const ZEN = track([[0, [.085, .24, .56]], [.36, [.13, .27, .54]], [.56, [.17, .18, .36]], [.78, [.022, .035, .085]], [1, [.005, .010, .026]]]);
const FOG = track([[0, [.56, .63, .55]], [.36, [.70, .60, .44]], [.56, [.50, .30, .22]], [.78, [.045, .055, .065]], [1, [.010, .018, .021]]]);
const NOISE = `uniform sampler2D uNoise;float fb(vec2 p){return texture2D(uNoise,p).r*.55+texture2D(uNoise,p*2.13+.37).r*.28+texture2D(uNoise,p*4.7+.11).r*.17;}`;
const SKYFN = NOISE + `uniform vec3 uHor,uZen,uSunDir,uSun;uniform float uNight,uTime;
vec3 skyCol(vec3 d,float cl){float y=max(d.y,0.);vec3 c=mix(uHor,uZen,pow(smoothstep(0.,.75,y),.62));float s=max(dot(d,uSunDir),0.);float su=clamp(uSun.r*.4,0.,1.);
 c+=uSun*(pow(s,6.)*.035+pow(s,48.)*.12+pow(s,1800.)*3.);
 if(cl>0.&&d.y>.02){vec2 q=d.xz/(d.y+.18)*.09+uTime*.0009;float n=fb(q),m=smoothstep(.44,.70,n)*smoothstep(.02,.22,d.y);float lit=fb(q+uSunDir.xz*.018);vec3 cc=mix(uHor*1.05+uSun*.10,uHor*.62+uZen*.2,smoothstep(.35,.8,lit));c=mix(c,cc,m*.8*(1.-uNight*.55));
  vec2 g=d.xz/(1.+d.y)*170.;vec2 id=floor(g);float h=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5);vec2 o=fract(g)-.5-(vec2(fract(h*91.),fract(h*47.))-.5)*.6;c+=uNight*(1.-m)*step(.965,h)*smoothstep(.13,.0,length(o))*(.25+.75*fract(h*313.))*smoothstep(.05,.4,d.y);}
 return c;}`;

export async function createWorld({ canvas, base = './', tier, screen, onProgress = () => {} }) {
  const low = tier === 'low';
  const renderer = new WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = true;
  const scene = new Scene(), camera = new PerspectiveCamera(42, 1, .12, 260); scene.fog = new FogExp2(0x000000, .0085);

  // textures decode in parallel with the geometry
  const L = new TextureLoader(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), all = [];
  const tex = (n, { srgb = true, wrap = RepeatWrapping, a = aniso } = {}) => { let t; const p = new Promise((ok) => { t = L.load(`${base}tex/${n}.webp${__V__}`, ok, undefined, () => ok(null)); }); t.wrapS = t.wrapT = wrap; if (srgb) t.colorSpace = SRGBColorSpace; t.anisotropy = a; all.push(p); t.userData.p = p; return t; };
  const N = { srgb: false }, C = { wrap: ClampToEdgeWrapping };
  const X = { grass: tex('grass'), grassN: tex('grass_n', N), pavers: tex('pavers'), paversN: tex('pavers_n', N), plaster: tex('plaster'), plasterN: tex('plaster_n', N), wood: tex('wood'), woodN: tex('wood_n', N), bark: tex('bark'), barkN: tex('bark_n', N), gravel: tex('gravel'), gravelN: tex('gravel_n', N), pool: tex('pooltile'), waterN: tex('water_n', N), leaves: tex('leaves', { ...C, a: 4 }), foliage: tex('foliage', { ...C, a: 4 }), broad: tex('broadleaf', C), chef: tex('chef', C), mural: tex('mural', { ...C, a: 8 }), wings: tex('wings', { ...C, a: 8 }), dash: tex('dash'), neon: tex('neon', { ...C, a: 8 }), tiles: tex('tiles'), gsky: tex('ground_sky', { srgb: false, wrap: ClampToEdgeWrapping, a: 1 }), glamp: tex('ground_lamp', { srgb: false, wrap: ClampToEdgeWrapping, a: 1 }) };
  X.gsky.flipY = X.glamp.flipY = false; for (const t of [X.gsky, X.glamp]) { t.generateMipmaps = false; t.minFilter = LinearFilter; }
  const noise = noiseTex(); U.uNoise = { value: noise };
  const head = await new Promise((ok, no) => { const w = new Worker(new URL('./scene-worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { if (data.head) { ok(data.head); w.terminate(); } else if (data.error) no(Error(data.error)); else onProgress(data.progress * .8); }; w.onerror = no; w.postMessage({ url: new URL(`${base}scene/resort.bin${__V__}`, document.baseURI).href, size: __SCENE_BYTES__ }); });
  await Promise.all(all); onProgress(.86);

  const G = head.ground, sunDir = new Vector3(...head.sun); U.uSunDir.value.copy(sunDir);
  const GL = { uGS: { value: X.gsky }, uGL: { value: X.glamp } }, GUV = `vec2 guv(vec2 p){return (p-vec2(${G.x0}.,${G.z0}.))/vec2(${G.x1 - G.x0}.,${G.z1 - G.z0}.);}`;

  // shared shader patch: baked sky bounce + baked lamp light replace every runtime light except the sun
  function lit(m, o = {}) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U, GL);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 tint;varying vec3 vT,vS,vL;varying float vY;${o.vHead || ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvT=pow(tint.rgb,vec3(2.2));vY=0.;${o.v || 'vS=aSky.rgb*aSky.rgb*4.;vL=aLamp.rgb*aLamp.rgb*8.;'}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vn || ''}`);
      let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vT,vS,vL;varying float vY;uniform vec3 uSky,uHor;uniform float uLamp,uNight,uEnv,uTime,uBias,uSeed;${o.fHead || ''}`).replace('#include <shadowmap_pars_fragment>', CH.grain).replace('#include <normal_fragment_maps>', CH.nmap);
      if (o.flag) f = f.replace('#include <map_fragment>', '#ifdef USE_MAP\nif(vMapUv.x<1.6)diffuseColor*=texture2D(map,vMapUv,-.7+uBias);\n#endif');
      else f = f.replace('#include <map_fragment>', '#ifdef USE_MAP\ndiffuseColor*=texture2D(map,vMapUv,uBias);\n#endif');
      f = f.replace('#include <color_fragment>', `diffuseColor.rgb*=vT;${o.c || ''}`).replace('#include <emissivemap_fragment>', o.e || '');
      f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        vec3 sE=vS,lE=vL;${o.f || ''}
        float rel=1.+(dot(normal,vec3(.25,.6,.45))-dot(nonPerturbedNormal,vec3(.25,.6,.45)))*1.1;
        lE*=vec3(.94,1.16,1.5);irradiance=(sE*uSky+lE*uLamp)*max(rel,.3);
        #ifdef STANDARD
        float oc=clamp(dot(sE,vec3(.38)),0.,1.);radiance=radiance*uEnv*mix(.12,1.,oc)+lE*uLamp*.10*(1.-material.roughness);
        #endif`);
      if (o.leaf) f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor*=.7;material.specularColorBlended*=.7;material.specularF90*=.6;'); if (o.leaf) f = f.replace('#include <lights_physical_pars_fragment>', CH.phys).replace('#include <lights_lambert_pars_fragment>', CH.lamb);
      s.fragmentShader = f;
    };
    m.customProgramCacheKey = () => o.key || 'lit'; return m;
  }
  const DN = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', DL = 'float d0=dot(geometryNormal,directLight.direction);float dotNL=saturate(d0)*.72+saturate(-d0)*.5+.08;';
  const CH = { grain: ShaderChunk.shadowmap_pars_fragment.replaceAll('interleavedGradientNoise( gl_FragCoord.xy )', 'interleavedGradientNoise( gl_FragCoord.xy + uSeed )'), nmap: ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'texture2D( normalMap, vNormalMapUv, uBias )'), phys: ShaderChunk.lights_physical_pars_fragment.replace(DN, DL).replace('reflectedLight.directSpecular += irradiance *', 'reflectedLight.directSpecular += irradiance * (saturate(d0)/max(dotNL,.001)) *'), lamb: ShaderChunk.lights_lambert_pars_fragment.replace(DN, DL) };
  const std = (p, o) => lit(new MeshStandardMaterial(p), o), nm = (t, k) => ({ normalMap: t, normalScale: new Vector2(k, k) });
  const mats = {
    plaster: std({ map: X.plaster, ...nm(X.plasterN, .55), roughness: .9 }), wood: std({ map: X.wood, ...nm(X.woodN, .7), roughness: .58, envMapIntensity: .55 }, { key: 'wood', c: 'diffuseColor.rgb*=pow(max(vT,vec3(.02)),vec3(-.5))*vec3(.93,1.10,1.22);' }), floor: std({ map: X.wood, ...nm(X.woodN, .35), roughness: .2, color: 0x9a7a62, envMapIntensity: 1 }, { key: 'floor', f: 'lE*=1.05;' }),
    pavers: std({ map: X.pavers, ...nm(X.paversN, 1), roughness: .88 }), gravel: std({ map: X.gravel, ...nm(X.gravelN, 1.2), roughness: .92 }), paint: std({ roughness: .6, envMapIntensity: .5 }), gloss: std({ roughness: .24 }), metal: std({ roughness: .4, metalness: .45 }),
    fabric: std({ roughness: 1, envMapIntensity: .15, side: DoubleSide }, { key: 'fab', leaf: 1 }), terra: std({ roughness: .95 }), glass: std({ roughness: .04, metalness: .1, transparent: true, opacity: .13, depthWrite: false, color: 0xbfd8d0 }, { key: 'gls', f: 'lE*=.2;' }),
    chef: std({ map: X.chef, roughness: .8 }), mural: std({ map: X.mural, ...nm(X.plasterN, .3), roughness: .7, envMapIntensity: .5 }), wings: std({ map: X.wings, roughness: .75, envMapIntensity: .4 }, { key: 'wings', e: 'totalEmissiveRadiance+=diffuseColor.rgb*uLamp*.28;' }), dash: std({ map: X.dash, roughness: .42, envMapIntensity: .8 }), bark: std({ map: X.bark, ...nm(X.barkN, 1), roughness: .95, envMapIntensity: .2 }), tiles: std({ map: X.tiles, roughness: .22 }), pooltile: std({ map: X.pool, roughness: .3 }),
    win: std({ roughness: .8, side: DoubleSide }, { key: 'win', e: 'totalEmissiveRadiance+=vT*vec3(1.5,.92,.42)*(uNight*.95+uLamp*.2);' }),
    glow: new MeshBasicMaterial({}),
  };
  mats.glow.onBeforeCompile = (s) => { s.uniforms.uLamp = U.uLamp; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tint;varying vec3 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=pow(tint.rgb,vec3(2.2));'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;uniform float uLamp;').replace('#include <color_fragment>', 'diffuseColor.rgb=vT*(.7+uLamp*5.);'); };
  const geo = (g) => { const b = new BufferGeometry(); b.setAttribute('position', new BufferAttribute(g.pos, 4)); b.setAttribute('normal', new BufferAttribute(g.nor, 4, true)); b.setAttribute('tint', new BufferAttribute(g.tint, 4, true)); b.setIndex(new BufferAttribute(g.idx, 1)); return b; };
  mats.metal.shadowSide = mats.plaster.shadowSide = DoubleSide;
  for (const [n, g] of Object.entries(head.meshes)) {
    const b = geo(g); b.setAttribute('uv', new BufferAttribute(Float32Array.from(g.uv, (v) => v / 1024), 2)); b.setAttribute('aSky', new BufferAttribute(g.sky, 4, true)); b.setAttribute('aLamp', new BufferAttribute(g.lamp, 4, true));
    const m = new Mesh(b, mats[n]); m.scale.setScalar(1 / 500); m.frustumCulled = false; m.castShadow = !['glass', 'glow', 'win', 'chef', 'mural', 'wings', 'tiles', 'pooltile', 'gravel', 'pavers'].includes(n); m.receiveShadow = n !== 'glow'; m.name = n; if (n === 'glass') m.renderOrder = 6; scene.add(m);
  }
  for (const k of Object.keys(mats)) if (!['glow'].includes(k)) mats[k].onBeforeCompile = ((f) => (s) => { f(s); s.vertexShader = s.vertexShader.replace('attribute vec4 tint;', 'attribute vec4 tint,aSky,aLamp;'); })(mats[k].onBeforeCompile);

  // lawn
  {
    const R = head.pool.rect, sh = new Shape([[-120, -120], [120, -120], [120, 120], [-120, 120]].map((p) => new Vector2(...p))), h = new Path([[R[0] - .2, -R[2] + .2], [R[1] + .2, -R[2] + .2], [R[1] + .2, -R[3] - .2], [R[0] - .2, -R[3] - .2]].map((p) => new Vector2(...p))); sh.holes.push(h);
    const g = new ShapeGeometry(sh); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3.4, p.getZ(i) / 3.4); g.setAttribute('tint', new BufferAttribute(new Uint8Array(p.count * 4).fill(255), 4, true));
    const m = std({ map: X.grass, ...nm(X.grassN, .55), color: new Color(1.75, 1.7, 1.5), roughness: .95, envMapIntensity: .25 }, { key: 'lawn', vHead: 'varying vec2 vG;', v: 'vG=position.xz;vS=vL=vec3(0.);', fHead: `varying vec2 vG;uniform sampler2D uGS,uGL,uNoise;${GUV}`,
      c: 'float mac=texture2D(uNoise,vG*.021).r,mi=texture2D(uNoise,vG*.13).r;diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map,vMapUv*.61+.4,uBias).rgb,.3)*mix(vec3(.92,1.05,.82),vec3(1.28,1.12,.78),smoothstep(.35,.7,mac))*(.78+.44*mi);vec2 ed=max(vec2(-27.,-11.)-vG,vG-vec2(30.,46.)),eb=max(vec2(-49.,-15.2)-vG,vG-vec2(-6.,13.));float fl=smoothstep(-1.5,2.5,min(max(ed.x,ed.y),max(eb.x,eb.y)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.042,.022)*(.6+mi),fl*.85);float so=min(min(length((vG-vec2(-1.7,21.3))*vec2(.62,.72)),length((vG-vec2(1.6,24.9))*vec2(.6,.8))),min(length((vG-vec2(2.4,21.4))*vec2(.55,.8)),length((vG-vec2(14.6,5.4))*vec2(.17,.17))));so=smoothstep(1.02,.5,so+(mi-.5)*.9+(texture2D(uNoise,vG*.6).r-.5)*.5);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.095,.05)*(.62+.7*texture2D(uNoise,vG*.9).r),so*.82);',
      f: 'vec2 gu=guv(vG);vec3 a=texture2D(uGS,gu).rgb,b=texture2D(uGL,gu).rgb;sE=a*a*4.*mix(1.,.4,fl);lE=b*b*8.*(1.-fl)*vec3(.44,1.,.5);' });
    const M = new Mesh(g, m); M.receiveShadow = true; M.name = 'lawn'; scene.add(M);
  }
  // planting
  // each species is split into zones, so plants behind the camera are never drawn and near ones hide far ones cheaply
  const zones = (l, max) => { if (l.length <= max) return [l]; const X = l.map(([m]) => m.elements[12]), Z = l.map(([m]) => m.elements[14]), k = Math.max(...X) - Math.min(...X) > Math.max(...Z) - Math.min(...Z) ? 12 : 14; l.sort((a, b) => a[0].elements[k] - b[0].elements[k]); const h = l.length >> 1; return [...zones(l.slice(0, h), max), ...zones(l.slice(h), max)]; };
  // core = how many of a kind every phone draws; the rest, and the thicker grass, are left out only on slow ones (see rich)
  const extra = [], blades = []; const inst = (veg, key, mat, place, cast, core = 1e9, per = 1e9) => {
    const b = geo(head.veg[veg]), src = head.inst[key], v = head.veg[veg], all = []; b.setAttribute('uv', new BufferAttribute(Float32Array.from(v.uv, (q) => q / 4096), 2)); b.computeBoundingSphere();
    for (let i = 0; i < src.c; i++) { const m = place(src.m.subarray(i * 8, i * 8 + 8), i); if (m) all.push([m, i]); }
    const rest = low ? all.splice(core) : [];
    for (const list of [...zones(all, per), ...(rest.length ? zones(rest, per) : [])]) {
      const g = new BufferGeometry(), e = new Uint8Array(list.length * 16); for (const k in b.attributes) g.setAttribute(k, b.attributes[k]); g.setIndex(b.index); g.boundingSphere = b.boundingSphere;
      list.forEach(([, i], j) => e.set(src.e.subarray(i * 16, i * 16 + 16), j * 16)); ['iS', 'iL', 'iS2', 'iL2'].forEach((n, k) => { const a = new Uint8Array(list.length * 4); for (let i = 0; i < list.length; i++) a.set(e.subarray(i * 16 + k * 4, i * 16 + k * 4 + 4), i * 4); g.setAttribute(n, new InstancedBufferAttribute(a, 4, true)); });
      const M = new InstancedMesh(g, mat, list.length); list.forEach(([m], j) => M.setMatrixAt(j, m)); M.castShadow = cast; M.receiveShadow = true; M.computeBoundingSphere(); M.boundingSphere.radius += .6; M.name = veg; if (key === 'tree' || key === 'thicket') { M.renderOrder = key === 'tree' ? 2 : 1; M.receiveShadow = false; } if (rest.includes(list[0])) extra.push(M); scene.add(M);
    }
  };
  const m4 = (x, y, z, ry, s, sy = s, rx = 0, rz = 0) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(s / 2000, sy / 2000, s / 2000));
  const VH = 'attribute vec4 iS,iL,iS2,iL2;uniform float uTime;varying vec3 vW;', wind = (a, f) => `vec3 wo=vec3(instanceMatrix[3]);float ph=dot(wo.xz,vec2(.31,.23))+position.x*.0004+position.z*.0003;vec3 w3=(instanceMatrix*vec4(position,1.)).xyz;float ws=length(instanceMatrix[0].xyz);transformed+=vec3(sin(uTime*${f}+ph)+.45*sin(uTime*${f}*2.7+ph*3.),-.35+.4*sin(uTime*${f}*1.4+ph*2.),cos(uTime*${f}*.8+ph))*tint.a*1.5*${a}/ws;vW=w3;`;
  const leafMat = (p, k, a, f, extra = '', M = MeshStandardMaterial) => lit(new M(p), { key: k, flag: 1, leaf: 1, vHead: VH, v: wind(a, f) + 'float dn=.55+.45*clamp(normal.y,0.,1.);vS=iS.rgb*iS.rgb*4.*dn;vL=iL.rgb*iL.rgb*8.;', fHead: 'varying vec3 vW;', f: extra });
  const up = (c, k, h) => `lE+=vec3(${c})*${k}*exp(-max(vW.y,0.)*${h})*(.5+.5*clamp(-normal.y+.6,0.,1.));`;
  inst('palm0', 'palm', leafMat({ side: DoubleSide, roughness: .42, envMapIntensity: .8 }, 'palm', '.10', '1.15', up('1.,.70,.36', '.95', '.17')), (p, i) => p[7] ? null : m4(p[0] + p[5] * p[4], p[4] - .06, p[2] + p[6] * p[4], p[3], 1.02), true, 1e9, 5);
  inst('palm1', 'palm', leafMat({ side: DoubleSide, roughness: .42, envMapIntensity: .8 }, 'palm', '.10', '1.15', up('1.,.70,.36', '.95', '.17')), (p) => p[7] ? m4(p[0] + p[5] * p[4], p[4] - .06, p[2] + p[6] * p[4], p[3], .98) : null, true, 1e9, 5);
  { const m = lit(new MeshStandardMaterial({ map: X.bark, ...nm(X.barkN, 1), roughness: .95, envMapIntensity: .2 }), { key: 'trunk', vHead: VH, v: 'vS=iS.rgb*iS.rgb*4.*.62;vL=iL.rgb*iL.rgb*2.;vW=(instanceMatrix*vec4(position,1.)).xyz;', fHead: 'varying vec3 vW;', f: up('1.,.68,.34', '2.6', '.42') }); inst('trunk', 'palm', m, (p) => { const M = m4(p[0], 0, p[2], p[3], 1, p[4]); const s = new Matrix4().set(1, p[5], 0, 0, 0, 1, 0, 0, 0, p[6], 1, 0, 0, 0, 0, 1); const T = new Matrix4().makeTranslation(p[0], 0, p[2]), Ti = new Matrix4().makeTranslation(-p[0], 0, -p[2]); return T.multiply(s).multiply(Ti).multiply(M); }, true); }
  const areca = leafMat({ side: DoubleSide, roughness: .5, envMapIntensity: .6 }, 'areca', '.045', '1.5');
  inst('areca', 'areca', areca, (p) => m4(p[0], p[1], p[2], p[3], p[4]), true, 1e9, 6); inst('fern', 'fern', areca, (p) => m4(p[0], p[1], p[2], p[3], p[4]), true); inst('heliconia', 'heliconia', leafMat({ map: X.broad, side: DoubleSide, roughness: .38, envMapIntensity: .8 }, 'heli', '.05', '1.2'), (p) => m4(p[0], p[1], p[2], p[3], p[4]), true);
  const treeM = leafMat({ map: X.leaves, side: DoubleSide, alphaTest: .42 }, 'tree', '.09', '.9', 'sE*=.8;' + up('.75,.85,.34', '.32', '.22'), MeshLambertMaterial);
  const treeF = leafMat({ map: X.foliage, side: DoubleSide, alphaTest: .46, color: new Color(1.72, 1.5, .98) }, 'tree', '.09', '.9', 'sE*=.8;' + up('.75,.85,.34', '.32', '.22'), MeshLambertMaterial);
  inst('bush', 'thicket', treeF, (p) => m4(p[0], -.2, p[2], p[3], p[4]), false, 170, 16); inst('tree0', 'tree', treeF, (p, i) => i % 2 ? null : m4(p[0], 0, p[2], p[3], p[4]), false, 45, 6); inst('tree1', 'tree', treeF, (p, i) => i % 2 ? m4(p[0], 0, p[2], p[3], p[4]) : null, false, 45, 6); inst('bush', 'bush', treeM, (p) => m4(p[0], p[1], p[2], p[3], p[4]), true, 1e9, 10); inst('sprig', 'sprig', treeM, (p) => m4(p[0], p[1], p[2], p[3], p[4]), false);
  inst('jali', 'jali', lit(new MeshStandardMaterial({ roughness: .92, envMapIntensity: .2 }), { key: 'jali', vHead: VH, v: 'float k=normal.z>0.?1.:0.;vec3 a=mix(iS2.rgb,iS.rgb,k),b=mix(iL2.rgb,iL.rgb,k);if(abs(normal.z)<.5){a=(iS.rgb+iS2.rgb)*.42;b=(iL.rgb+iL2.rgb)*.45;}vS=a*a*4.;vL=b*b*8.;' }), (p) => m4(p[0], p[1], p[2], p[3], 1), true);
  // grass blades near the walk
  {
    const src = head.inst.tuft, b = geo(head.veg.tuft), chunk = ([cx, cz, R, from, n]) => { const g = new InstancedBufferGeometry(); for (const k in b.attributes) g.setAttribute(k, b.attributes[k]); g.setIndex(b.index); g.setAttribute('iT', new InstancedBufferAttribute(src.m.slice(from * 4, (from + n) * 4), 4)); g.instanceCount = low ? n * .75 | 0 : n; blades.push([g, n]); g.boundingSphere = new Sphere(new Vector3(cx, 0, cz), R + .3); return g; };
    const m = lit(new MeshLambertMaterial({ side: DoubleSide }), { key: 'tuft', leaf: 1, vHead: `attribute vec4 iT;uniform sampler2D uGS,uGL;uniform float uTime;${GUV}`, vn: 'objectNormal=vec3(0.,1.,0.);',
      v: 'vec2 o=iT.xy/500.;float r=iT.z/32767.*6.2832,c=cos(r),s=sin(r);vec3 q=position/2000.*iT.w/10000.;float fd=1.-smoothstep(9.,17.,distance(o,cameraPosition.xz));q*=vec3(1.,fd,1.);q.xz=mat2(c,-s,s,c)*q.xz;q.x+=sin(uTime*1.7+o.x*.9+o.y*.6)*.012*tint.a*tint.a*2.;transformed=vec3(o.x,0.,o.y)+q;vec2 u=guv(o);vec3 a=texture2D(uGS,u).rgb,b=texture2D(uGL,u).rgb;float h=.45+.7*tint.a;vS=a*a*4.*h;vL=b*b*8.*h;' });
    for (const q of head.groups) { const M = new Mesh(chunk(q), m); M.receiveShadow = true; M.name = 'tuft'; scene.add(M); }
  }
  const rich = (on) => { for (const m of extra) m.visible = on; for (const [g, n] of blades) g.instanceCount = n * (on ? .75 : .45) | 0; };
  // sky
  const skyMat = new ShaderMaterial({ side: BackSide, depthWrite: false, fog: false, uniforms: U, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: `varying vec3 vD;${SKYFN}void main(){gl_FragColor=vec4(skyCol(normalize(vD),1.),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const sky = new Mesh(new SphereGeometry(10, 32, 20), skyMat); sky.frustumCulled = false; sky.renderOrder = 5; sky.name = 'sky'; scene.add(sky);
  // sun, one shadow map rendered exactly once
  const sun = new DirectionalLight(0xffffff, 1); sun.position.copy(sunDir).multiplyScalar(70).add(new Vector3(0, 0, 21)); sun.target.position.set(0, 0, 21); sun.castShadow = true; const sc = sun.shadow.camera; sc.left = -40; sc.right = 31; sc.top = 27; sc.bottom = -25; sc.near = 10; sc.far = 130; sun.shadow.mapSize.setScalar(low ? 2048 : 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = low ? 1.5 : 2.4; scene.add(sun, sun.target);

  // pool water: refracts an analytic pool, reflects cube maps captured from the scene itself. Water, fall and sign sit in the pool's own
  // frame, a quarter turn from the grounds: IN takes a direction from the grounds into that frame, OUT brings it back
  const poolG = new Group(); poolG.position.set(head.pool.at[0], 0, head.pool.at[1]); poolG.rotation.y = -Math.PI / 2; poolG.name = 'pool'; scene.add(poolG);
  const P = head.pool, F = head.fall, f3 = (v) => v.toFixed(3), PC = [(P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2].map(f3), cube = (s) => { const r = new WebGLCubeRenderTarget(s, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter }); return r; }, wDay = cube(low ? 256 : 512), wNight = cube(low ? 256 : 512);
  const water = new Mesh(new PlaneGeometry(P.x1 - P.x0 + .3, P.z1 - P.z0 + .3), new ShaderMaterial({ uniforms: { ...U, tN: { value: X.waterN }, tP: { value: X.pool }, cD: { value: wDay.texture }, cN: { value: wNight.texture } }, vertexShader: 'varying vec3 vP;void main(){vP=vec3(position.x,0.,-position.y)+'+`vec3(${PC[0]},${f3(P.y)},${PC[1]})`+';gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vP;uniform sampler2D tN,tP;uniform samplerCube cD,cN;uniform vec3 uSky,uSun,uSunDir;uniform float uTime,uNight,uLamp;
      const vec3 A=vec3(${f3(P.x0)},${f3(-P.depth)},${f3(P.z0)}),B=vec3(${f3(P.x1)},${f3(P.y)},${f3(P.z1)});const vec2 FP=vec2(${f3(F.x + .6)},${f3(F.z)});
      vec3 nrm(vec2 p){vec2 a=texture2D(tN,p*.19+uTime*vec2(.011,.007)).xy,b=texture2D(tN,p*.31-uTime*vec2(.008,.013)).xy,c=texture2D(tN,p*.83+uTime*vec2(.021,-.017)).xy;vec2 n=(a+b+c*.6)/2.6*2.-1.;return normalize(vec3(n.x*.17,1.,n.y*.17));}
      float ca(vec2 p){vec2 a=texture2D(tN,p*.42+uTime*vec2(.016,.01)).xy-.5,b=texture2D(tN,p*.47-uTime*vec2(.013,.017)).xy-.5;return pow(clamp(1.-length(a+b)*2.1,0.,1.),5.)*2.6;}
      vec3 IN(vec3 d){return vec3(d.z,d.y,-d.x);}vec3 OUT(vec3 d){return vec3(-d.z,d.y,d.x);}
      void main(){vec3 cam=IN(cameraPosition-vec3(${f3(P.at[0])},0.,${f3(P.at[1])})),V=normalize(vP-cam);float ds=length(vP-cam);vec3 n=nrm(vP.xz);vec2 fd=vP.xz-FP;fd.y=sign(fd.y)*max(0.,abs(fd.y)-${f3(F.w / 2)});float fr=length(fd),wk=exp(-fr*.62);n=normalize(mix(vec3(0.,1.,0.),n,1./(1.+ds*.035)));n=normalize(n+vec3(fd.x,0.,fd.y)/max(fr,.05)*sin(fr*9.-uTime*6.5)*.085*wk+vec3(texture2D(tN,vP.xz*1.7+uTime*.11).x-.5,0.,texture2D(tN,vP.zx*1.9-uTime*.13).x-.5)*.55*exp(-fr*1.5));float F=.02+.98*pow(1.-max(dot(-V,n),0.),5.);
        vec3 T=refract(V,n,.752);vec3 t3=max((A-vP)/T,(B-vP)/T);t3.y=(A.y-vP.y)/T.y;float ts=(-.5-vP.y)/T.y;if(vP.z+T.z*ts<${f3(P.kids)})t3.y=min(t3.y,ts);float t=min(t3.y,min(abs(t3.x),abs(t3.z)));vec3 h=vP+T*t;vec2 u;float sh;if(t==t3.y){u=h.xz;sh=1.;}else if(t==abs(t3.x)){u=h.zy;sh=.72;}else{u=h.xy;sh=.72;}
        vec3 al=texture2D(tP,u/1.6).rgb;vec3 L=vec3(1.05,1.0,.95)*uSky+uSun*.24*(.55+ca(h.xz+h.y))*sh;
        vec3 q=vec3(0.);for(int i=0;i<6;i++){float k=float(i/2);vec3 l=vec3(mod(float(i),2.)<.5?${f3(P.x0 + .2)}:${f3(P.x1 - .2)},-.62,k<.5?${f3(P.lamps[0])}:k<1.5?${f3(P.lamps[1])}:${f3(P.lamps[2])})-h;q+=vec3(.36,1.,.78)*1.5/(dot(l,l)+.5);}
        for(int i=0;i<2;i++){vec3 l=vec3(${PC[0]}+(i<1?-1.6:1.6),-.3,${f3(P.kids - 1.2)})-h;q+=vec3(.8,.93,1.)*1.3/(dot(l,l)+.4);}L+=q*uLamp*(.7+ca(h.xz)*.5);
        float path=t*(1.+.0);vec3 ab=exp(-vec3(.42,.075,.06)*(path+(B.y-h.y)*.8));vec3 col=al*L*.62*ab+(vec3(.015,.10,.10)*dot(uSky,vec3(.4))+(q*vec3(.05,.12,.10)+vec3(.02,.16,.11))*uLamp)*(1.-exp(-path*.5));col+=vec3(.16,1.,.22)*uLamp*uLamp*.30*exp(-fr*1.15);
        vec3 R=reflect(V,n);R.y=abs(R.y)+.02;vec3 bo=(vec3(R.x>0.?16.:${f3((P.x1 - P.x0) / 2 + 1.85)},14.,8.6)*sign(R)-(vP-vec3(${PC[0]},0.,${PC[1]})))/R;float k=min(bo.x>0.?bo.x:99.,min(bo.y>0.?bo.y:99.,bo.z>0.?bo.z:99.));vec3 rd=vP+R*k-vec3(${PC[0]},.5,${PC[1]});rd=OUT(rd);vec3 rf=mix(textureLod(cD,vec3(-rd.x,rd.yz),1.).rgb*uSky,textureLod(cN,vec3(-rd.x,rd.yz),1.).rgb,smoothstep(.55,.95,uNight));
        col=mix(col,rf,F);float sp=pow(max(dot(reflect(V,normalize(n*vec3(1.6,1.,1.6))),IN(uSunDir)),0.),420.);col+=uSun*sp*2.2;float fo=smoothstep(.75,.0,length(fd*vec2(1.5,1.))+(texture2D(tN,vP.xz*1.3+uTime*vec2(.09,.05)).x-.5)*1.3);col=mix(col,vec3(.8,.86,.82)*dot(uSky,vec3(.33))+vec3(.42,1.,.55)*uLamp*uLamp*.75,fo*.75);gl_FragColor=vec4(col,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
  water.rotation.x = -Math.PI / 2; water.position.set((P.x0 + P.x1) / 2, P.y, (P.z0 + P.z1) / 2); water.name = 'water'; poolG.add(water);

  // the sheet of water falling from the wall, and the glowing sign above it
  {
    const g = new PlaneGeometry(F.w, 1, 18, 26), p = g.attributes.position, H = F.y - P.y; for (let i = 0; i < p.count; i++) { const t = .5 - p.getY(i); p.setXYZ(i, F.x + .08 + .46 * Math.sqrt(t), F.y - H * t, F.z + p.getX(i) * (1 - .09 * t)); }
    const m = new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { ...U }, vertexShader: 'varying vec2 vU;varying float vD;void main(){vU=uv;vec4 v=modelViewMatrix*vec4(position,1.);vD=-v.z;gl_Position=projectionMatrix*v;}',
      fragmentShader: `varying vec2 vU;varying float vD;uniform sampler2D uNoise;uniform vec3 uSky,uSun;uniform float uTime,uLamp;
        void main(){float t=1.-vU.y,f=sqrt(t);float a=texture2D(uNoise,vec2(vU.x*1.35+.1*t,f*.34-uTime*.42)).r,b=texture2D(uNoise,vec2(vU.x*4.2+.2,f*.5-uTime*.75)).r,c=texture2D(uNoise,vec2(vU.x*.55+.37,.31)).r;
        float gap=smoothstep(.42,.62,c+.42*(1.-t)+(a-.5)*.5),st=smoothstep(.36,.78,a*.55+b*.6),ed=smoothstep(0.,.05,vU.x)*smoothstep(1.,.95,vU.x);
        float al=(.16+.62*st)*mix(1.,gap,smoothstep(.05,.5,t))*ed+smoothstep(.86,1.,t)*.35*ed;
        vec3 day=vec3(.72,.82,.84)*dot(uSky,vec3(.4))+uSun*.05,lit=mix(vec3(.46,1.35,.10),vec3(.62,.78,.70),smoothstep(0.,.62,t))*(.35+1.5*st)*uLamp;
        gl_FragColor=vec4(day*(.5+.6*st)+lit,clamp(al,0.,.92));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const M = new Mesh(g, m); M.renderOrder = 7; M.name = 'fall'; g.computeBoundingSphere(); poolG.add(M);
    const nw = 3.6, nh = nw * 530 / 1344, n = new Mesh(new PlaneGeometry(nw, nh), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uLamp: U.uLamp, uTime: U.uTime, t: { value: X.neon } }, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vU;uniform sampler2D t;uniform float uLamp,uTime;void main(){vec3 c=texture2D(t,vU).rgb;gl_FragColor=vec4(c*(.10+uLamp*uLamp*1.25)*(.985+.015*sin(uTime*9.)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    n.position.set(P.x0 - 1.78, 1.92 + nh / 2, F.z); n.rotation.y = Math.PI / 2; n.renderOrder = 6; n.name = 'sign'; poolG.add(n);
  }

  // campfire: one flame drawn towards the camera, and its glow moving on the ground
  const add = (g, u, vs, fs, name, order, at) => { const m = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { uTime: U.uTime, uLamp: U.uLamp, uNoise: U.uNoise, uSky: U.uSky, ...u }, vertexShader: vs, fragmentShader: fs.replace(/}$/, '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}') })); m.renderOrder = order; m.name = name; if (at) g.boundingSphere = at; scene.add(m); };
  {
    const f = head.fire, c = `vec3(${f.x.toFixed(2)},${f.y.toFixed(2)},${f.z.toFixed(2)})`, flick = '(.86+.14*sin(uTime*11.)*sin(uTime*7.3+1.)+.1*sin(uTime*4.1))';
    add(new PlaneGeometry(1.7, 1.75), {}, `varying vec2 vU;void main(){vU=uv;vec4 v=viewMatrix*vec4(${c}+vec3(0.,position.y+.78,0.),1.);v.x+=position.x;v.z+=.25;gl_Position=projectionMatrix*v;}`,
      `varying vec2 vU;uniform sampler2D uNoise;uniform float uTime;void main(){float y=vU.y,x=(vU.x-.5)*2.;float a=texture2D(uNoise,vec2(vU.x*.5,y*.34-uTime*.46)).r-.5,b=texture2D(uNoise,vec2(vU.x*1.25+.3,y*.75-uTime*.92)).r-.5,c=texture2D(uNoise,vec2(vU.x*2.6+.6,y*1.3-uTime*1.5)).r-.5;
        x+=(a*1.1+b*.5)*y;float w=.66*pow(max(0.,1.-y),.62)*smoothstep(-.08,.2,y)+.015,f=1.-abs(x)/w;f=f*1.15-y*.35+(b*1.5+c*.9)*(.35+y);float k=smoothstep(.02,.5,f)*smoothstep(.98,.6,y)*smoothstep(0.,.07,y);
        vec3 q=mix(vec3(1.,.13,.015),vec3(1.,.42,.06),smoothstep(.1,.55,f));q=mix(q,vec3(1.,.82,.42),smoothstep(.5,1.05,f));gl_FragColor=vec4(q*k*1.55*${flick},1.);}`, 'flame', 8, new Sphere(new Vector3(f.x, 1, f.z), 1.6));
    add(new PlaneGeometry(9, 9).rotateX(-Math.PI / 2).translate(f.x, .075, f.z), {}, 'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', `varying vec2 vU;uniform float uTime,uLamp;void main(){float d=dot(vU,vU);gl_FragColor=vec4(vec3(1.,.36,.09)*exp(-d*7.)*max(0.,1.-d)*.16*uLamp*(.5+1.5*(${flick}-.75)*2.),1.);}`, 'fireglow', 5);
  }
  // lamp halos, festoon bulbs, fireflies: three draw calls in total
  const pts = (pos, extra, vs, fs) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); if (extra) g.setAttribute('c', new BufferAttribute(new Float32Array(extra), 4)); const p = new Points(g, new ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexShader: `attribute vec4 c;varying vec3 vC;uniform float uLamp,uNight,uTime,uPx;void main(){${vs}}`, fragmentShader: `varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;${fs}}` })); p.frustumCulled = false; p.renderOrder = 8; scene.add(p); return p; };
  pts(head.halos.flatMap((h) => h.slice(0, 3)), head.halos.flatMap((h) => { const m = Math.max(h[4], h[5], h[6]); return [h[4] / m, h[5] / m, h[6] / m, h[3]]; }), 'vec4 v=viewMatrix*vec4(position,1.);v.xyz*=1.-.12/max(.3,-v.z);gl_Position=projectionMatrix*v;float s=c.a*(1.1+uLamp*1.9);gl_PointSize=min(uPx*s/-v.z,uPx*.9);vC=c.rgb*(.05+uLamp*uLamp*.55)*smoothstep(.4,1.8,-v.z);', 'float a=max(0.,1.-d);a=a*a*a*.9+exp(-d*d*60.)*.8;gl_FragColor=vec4(vC*a,1.);');
  pts(head.bulbs.flat(), head.bulbs.flatMap((_, i) => [1, .66, .3, (i * 7919 % 97) / 97]), 'vec4 v=viewMatrix*vec4(position,1.);v.xyz*=1.-.06/max(.3,-v.z);gl_Position=projectionMatrix*v;gl_PointSize=clamp(uPx*(.10+uLamp*.42)/-v.z,2.,uPx*.4);vC=c.rgb*(.12+uLamp*.85*(.93+.07*sin(uTime*2.+c.a*60.)));', 'float a=max(0.,1.-d);a=a*a*a*.7+exp(-d*d*42.)*1.5;gl_FragColor=vec4(vC*a,1.);');
  { const p = [], c = []; for (let i = 0; i < (low ? 60 : 150); i++) { const a = i * 2.4, r = 3 + (i * 37 % 100) / 100 * 19; p.push(Math.cos(a) * r, .3 + (i * 53 % 100) / 100 * 2.6, 21 + Math.sin(a) * r * .95); c.push(i % 97 / 97, i % 61 / 61, i % 43 / 43, i % 29 / 29); } pts(p, c, 'vec3 q=position+vec3(sin(uTime*.33+c.x*40.),.4*sin(uTime*.5+c.y*30.),cos(uTime*.27+c.z*50.))*1.1;vec4 v=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(uPx*mix(.016,.07,uNight)/-v.z,1.,uPx*.016);float b=pow(.5+.5*sin(uTime*(.8+c.w)+c.x*50.),6.);vC=mix(vec3(1.,.85,.55)*.16,vec3(.75,1.,.35)*b*1.1,uNight);', 'gl_FragColor=vec4(vC*pow(max(0.,1.-d),2.),1.);'); }

  const V3 = new Vector3(), fog = scene.fog;
  function setTime(t, ex = 1, lamp = -1) { const s = SKYMUL(t); U.uSky.value.setRGB(...s); const c = SUNC(t), k = Math.max(...c, 1e-4); U.uSun.value.setRGB(...c); sun.color.setRGB(c[0] / k, c[1] / k, c[2] / k); sun.intensity = k < .01 ? 0 : k; sun.visible = true; U.uHor.value.setRGB(...HOR(t)); U.uZen.value.setRGB(...ZEN(t)); fog.color.setRGB(...FOG(t)); fog.density = mix(.0072, .0105, sm(.5, 1, t)); U.uNight.value = sm(.5, .95, t); U.uLamp.value = lamp < 0 ? mix(.13, 1, sm(.3, .85, t)) : lamp; U.uEnv.value = mix(1, .9, 0); renderer.toneMappingExposure = ex; }
  let W = 1, H = 1, dpr = 1, side = 0, sideT = 0;
  const own = screen || devicePixelRatio || 1; let out = Math.min(own, 3), sharp = low ? createSharp(renderer, U.uSeed) : null; if (sharp && !sharp.ok()) sharp = null;
  const maxDpr = Math.min(own, sharp ? 1.35 : 1.75), minDpr = Math.min(sharp ? .8 : .6, maxDpr);
  const shown = (d) => d >= 1.2 ? 3 : d >= .95 ? 2.5 : 2; // on phones: dots shown for dots drawn, both per css pixel
  const fit = (o) => Math.max(1, Math.min(o, own, Math.sqrt(4e6 / (W * H)))); // dots shown per css pixel, with a limit for tablets
  function size(w, h) {
    W = w; H = h; camera.aspect = w / h; U.uPx.value = h * dpr * .9; if (!sharp) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); return; }
    const o = fit(out), d = Math.min(dpr, o); renderer.setPixelRatio(o); renderer.setSize(w, h, false); sharp.size(canvas.width, canvas.height, Math.round(w * d), Math.round(h * d)); U.uBias.value = Math.max(-1.3, Math.log2(d / o)) * .85;
  }
  const draw = () => sharp ? sharp.render(scene, camera) : renderer.render(scene, camera);
  function view(s, mx = 0, my = 0) { // s = position along the walk
    const o = sample(s), a = W / H, port = a < .8; camera.position.set(o[0], o[1], o[2]); V3.set(o[3], o[4], o[5]).normalize(); const rx = -V3.z, rz = V3.x; camera.position.x += rx * mx * .16; camera.position.z += rz * mx * .16; camera.position.y += my * .07; V3.multiplyScalar(9).add(camera.position); V3.x -= rx * mx * .1; V3.z -= rz * mx * .1; camera.lookAt(V3);
    camera.fov = port ? Math.min(78, o[6] * 1.32) : a < 1.25 ? o[6] * 1.12 : o[6] * (a > 2 ? .92 : 1); const sh = port ? 0 : side * W; camera.setViewOffset(W, H, sh, port ? H * .15 : 0, W, H); camera.updateProjectionMatrix(); setTime(o[7], o[8], o[9]);
  }
  // first light: shadow map, reflections, shader compile — all behind the poster image
  dpr = maxDpr; size(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight); view(0); renderer.shadowMap.needsUpdate = true;
  const step = () => new Promise((r) => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(f); setTimeout(f, 50); }); // never stall in a background tab
  for (const t of Object.values(X)) { renderer.initTexture(t); } onProgress(.9); await step(); onProgress(.91);
  const pm = new PMREMGenerator(renderer), envFrom = async (t, rt) => { setTime(t); const e = cube(128), cam = new CubeCamera(.3, 200, e); water.visible = false; cam.position.set(-5, 1.9, 17.5); cam.update(renderer, scene); const r = pm.fromCubemap(e.texture).texture; e.dispose(); await step(); const c2 = new CubeCamera(.2, 200, rt); c2.position.set(P.at[0], .5, P.at[1]); c2.update(renderer, scene); water.visible = true; await step(); return r; };
  await renderer.compileAsync(scene, camera); onProgress(.94); renderer.toneMapping = 0; onProgress(.95); const eD = await envFrom(.12, wDay); onProgress(.97); const eN = await envFrom(1, wNight); renderer.toneMapping = ACESFilmicToneMapping; pm.dispose(); scene.environment = eD; await renderer.compileAsync(scene, camera); onProgress(1);

  // time a few real frames behind the poster and open at a resolution this device can hold
  { const gl = renderer.getContext(), px = new Uint8Array(4), one = (n) => { const t = performance.now(); for (let i = 0; i < n; i++) { draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t) / n; };
    // draw every object once, seen or not, so the graphics driver has nothing left to prepare mid-walk
    const culled = []; scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } }); for (const [t, e] of [[0, eD], [STOPS.length - 1, eN]]) { scene.environment = e; view(t); one(1); await step(); } scene.environment = eD; for (const o of culled) o.frustumCulled = true;
    view(0); one(3); await step(); 
    if (!sharp) { const ms = Math.min(one(3), one(3)); if (ms > 13) dpr = Math.max(minDpr, dpr * Math.sqrt(13 / ms)); }
    else { // sharpest first: dots shown, dots drawn. The likely cost of each is worked out from the one just timed, in a burst as frames come in use
      const time = () => { const t = performance.now(); for (let i = 0; i < 5; i++) draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / 5; }; time(); let ms = time();
      const steps = [1.35, 1.2, 1.08, .95, .87, .8].map((d) => [shown(d), d]), A = W * H / 1e6, cost = ([o, d]) => 3.5 + A * (1.7 * fit(o) ** 2 + 3.4 * Math.min(d, fit(o)) ** 2); let i = 0;
      for (let k = 0; k < 3 && ms > 12 && i < steps.length - 1; k++) { const c = ms / cost(steps[i]); do i++; while (i < steps.length - 1 && c * cost(steps[i]) > 12); if (i > 3) rich(false); out = Math.min(own, steps[i][0]); dpr = Math.min(own, steps[i][1]); size(W, H); one(1); await step(); ms = Math.min(time(), time()); }
    } }
  const setRes = (v) => { dpr = v; if (sharp) out = Math.min(out, own, shown(v)); size(W, H); }, tuner = createTuner({ max: maxDpr, min: minDpr, start: dpr, slow: sharp ? 17.4 : 18.4, cap: sharp ? Math.min(maxDpr, dpr * 1.2) : maxDpr, set: setRes }); // phones give way sooner: with the frames joined, drawing fewer dots hardly shows
  // on phones the dots shown come down with the dots drawn, but go up again only after a calm stretch; if the smallest size still runs late, thin out the planting
  let calm = 0, late = 0;
  const tune = (ms, moving) => {
    tuner.tune(ms, moving); if (!sharp || ms > 1000) return;
    if (dpr < minDpr + .01 && ms > 20) { if (++late > 150) rich(false); } else late = Math.max(0, late - 1);
    if (moving || ms > 18) calm = 0; else if (++calm > 150) { calm = 0; const o = Math.min(own, shown(dpr)); if (o > out + .01) { out = o; size(W, H); } }
  };
  return {
    renderer, scene, camera, uniforms: U, size, setTime, get dpr() { return dpr; },
    setSide(v) { sideT = v; }, jumpSide(v) { side = sideT = v; },
    render(s, dt, mx, my) { side += (sideT - side) * (1 - Math.exp(-dt * 3)); U.uTime.value += dt; view(s, mx, my); const n = U.uNight.value > .5; if ((scene.environment === eN) !== n) scene.environment = n ? eN : eD; draw(); },
    tune,
    setDpr: setRes, setOut(v) { out = v; size(W, H); }, rich, get out() { return sharp ? canvas.width / W : dpr; }, sharp,
  };
}
function noiseTex() { const n = 256, d = new Uint8Array(n * n), f = new Float32Array(n * n); let s = 12345; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let o = 0, c = 4, a = 1; o < 6; o++, c *= 2, a *= .55) { const g = Float32Array.from({ length: c * c }, r); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * c, v = y / n * c, i = u | 0, j = v | 0, p = u - i, q = v - j, P = p * p * (3 - 2 * p), Q = q * q * (3 - 2 * q), A = g[j * c + i], B = g[j * c + (i + 1) % c], C = g[(j + 1) % c * c + i], D = g[(j + 1) % c * c + (i + 1) % c]; f[y * n + x] += a * (A + (B - A) * P + (C - A) * Q + (A - B - C + D) * P * Q); } } let lo = 1e9, hi = -1e9; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < f.length; i++) d[i] = (f[i] - lo) / (hi - lo) * 255; const t = new DataTexture(d, n, n, RedFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
