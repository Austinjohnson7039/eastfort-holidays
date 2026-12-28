// A sharp picture for phones. Drawing every dot of a phone screen each frame is too slow, so each frame is drawn small, nudged by part of a
// dot, and joined with the frames before it, moved to where the camera is now. Standing still or walking, the screen gets full detail.
import { WebGLRenderTarget, DepthTexture, UnsignedIntType, HalfFloatType, RGFormat, GLSL3, LinearFilter, NearestFilter, SRGBColorSpace, ShaderMaterial, Mesh, PlaneGeometry, Scene, Camera, Matrix4, Vector2, Vector3 } from 'three';

const VS = 'out vec2 v;void main(){v=uv;gl_Position=vec4(position.xy*2.,0.,1.);}', TEN = { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2' };
// at the small size: the range of colours around each dot, and how far that spot has moved since the last frame
const LOOK = `layout(location=0)out vec4 oL;layout(location=1)out vec4 oH;layout(location=2)out vec4 oM;in vec2 v;uniform sampler2D tL;uniform highp sampler2D tD;uniform vec2 uJ;uniform mat4 uRe;uniform float uStill;
void main(){ivec2 c=ivec2(gl_FragCoord.xy),m=textureSize(tL,0)-1;vec3 s=vec3(0.),q=vec3(0.),lo=vec3(9.),hi=vec3(0.);float z=1.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec2 i=clamp(c+ivec2(x,y),ivec2(0),m);vec3 t=texelFetch(tL,i,0).rgb;s+=t;q+=t*t;lo=min(lo,t);hi=max(hi,t);if(x*y==0)z=min(z,texelFetch(tD,i,0).r);}
  s/=9.;vec3 e=sqrt(max(q/9.-s*s,0.))*mix(1.25,1.9,uStill)+.004;oL=vec4(max(lo,s-e),1.);oH=vec4(min(hi,s+e),1.);
  vec2 g=v-uJ;vec4 h=uRe*vec4(vec3(g,z)*2.-1.,1.);oM=vec4(h.w>0.?h.xy/h.w*.5+.5-g:vec2(9.),0.,1.);}`;
// at the full size: the earlier picture, moved and kept within that range, plus what this frame saw of each dot
const JOIN = `out vec4 o;in vec2 v;uniform sampler2D tL,tH,tA,tB;uniform highp sampler2D tM;uniform vec2 uL,uO,uJ;uniform float uStill,uReset,uSeed;
vec3 past(vec2 u){vec2 p=u*uO,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,a=(c-1.)/uO,b=(c+w2/w)/uO,d=(c+2.)/uO;float k0=w.x*w0.y,k1=w0.x*w.y,k2=w.x*w.y,k3=w3.x*w.y,k4=w.x*w3.y;
  return max((texture(tH,vec2(b.x,a.y)).rgb*k0+texture(tH,vec2(a.x,b.y)).rgb*k1+texture(tH,b).rgb*k2+texture(tH,vec2(d.x,b.y)).rgb*k3+texture(tH,vec2(b.x,d.y)).rgb*k4)/(k0+k1+k2+k3+k4),0.);}
void main(){vec2 u=v+uJ,p=u*uL,f=fract(p)-.5,d=f*uO/uL;ivec2 c=clamp(ivec2(floor(p)),ivec2(0),ivec2(uL)-1);vec3 now=texture(tL,u).rgb,old;float d2=dot(d,d),k=exp(-mix(.55,1.6,uStill)*d2);
  if(uStill>.5&&uReset<.5)old=texelFetch(tH,ivec2(gl_FragCoord.xy),0).rgb;else{vec2 g=v+texelFetch(tM,c,0).xy;if(uReset>.5||any(lessThan(g,vec2(0.)))||any(greaterThan(g,vec2(1.)))){o=vec4(now,1.);return;}old=past(g);}
  // where the past does not fit (leaves in the wind, something uncovered), take this frame evenly instead of dot by dot
  vec3 fit=clamp(old,texture(tA,u).rgb,texture(tB,u).rgb),x=abs(old-fit);float off=smoothstep(.0,.07,max(x.r,max(x.g,x.b)));old=fit;now=mix(now,texelFetch(tL,c,0).rgb,smoothstep(0.,.35,exp(-1.6*d2))*(1.-off));
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+uSeed,vec2(.06711056,.00583715))));o=vec4(mix(old,now,mix(mix(.22*k+.05,.22*k+.012,uStill),.24,off))+(n-.5)/1023.,1.);}`;
// onto the page, with the edges a touch crisper
const SHOW = `out vec4 o;in vec2 v;uniform sampler2D t;uniform float uK;
void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(t,0)-1;vec3 e=texelFetch(t,p,0).rgb,a=texelFetch(t,ivec2(p.x,max(p.y-1,0)),0).rgb,b=texelFetch(t,ivec2(max(p.x-1,0),p.y),0).rgb,c=texelFetch(t,ivec2(min(p.x+1,m.x),p.y),0).rgb,d=texelFetch(t,ivec2(p.x,min(p.y+1,m.y)),0).rgb;
  vec3 lo=min(min(a,b),min(c,d)),hi=max(max(a,b),max(c,d)),l=max(-lo/(4.*hi+1e-4),(1.-hi)/(4.*lo-4.0001));float k=max(-.1875,min(max(l.r,max(l.g,l.b)),0.))*uK;o=vec4((k*(a+b+c+d)+e)/(4.*k+1.),1.);}`;
const COPY = 'out vec4 o;in vec2 v;uniform sampler2D t;void main(){o=texture(t,v);}';
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = i / b | 0; } return r; };

export function createSharp(renderer, uSeed) {
  const smooth = { minFilter: LinearFilter, magFilter: LinearFilter }, rt = (o) => new WebGLRenderTarget(4, 4, { depthBuffer: false, ...smooth, ...o });
  const low = rt({ depthBuffer: true, samples: 4, colorSpace: SRGBColorSpace, internalFormat: 'RGBA8' });
  low.depthTexture = new DepthTexture(4, 4, UnsignedIntType); low.depthTexture.minFilter = low.depthTexture.magFilter = NearestFilter;
  low.isXRRenderTarget = true; // three.js then draws into it exactly as it would onto the page: same tones, same colours
  const look = rt({ count: 3, ...TEN }), mv = look.textures[2]; Object.assign(mv, { type: HalfFloatType, format: RGFormat, internalFormat: 'RG16F', minFilter: NearestFilter, magFilter: NearestFilter });
  const H = [rt(TEN), rt(TEN)], v2 = () => ({ value: new Vector2() }), v1 = (value) => ({ value });
  const J = { tL: v1(low.texture), tD: v1(low.depthTexture), tA: v1(look.textures[0]), tB: v1(look.textures[1]), tM: v1(mv), tH: v1(null), uL: v2(), uO: v2(), uJ: v2(), uRe: v1(new Matrix4()), uStill: v1(0), uReset: v1(1), uSeed };
  const S = { t: v1(null), uK: v1(.55) }, pass = (f, uniforms) => { const s = new Scene(), m = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VS, fragmentShader: f, uniforms, depthTest: false, depthWrite: false })); m.frustumCulled = false; s.add(m); return s; };
  const seek = pass(LOOK, J), join = pass(JOIN, J), show = pass(SHOW, S), copy = pass(COPY, S), flat = new Camera(), vp = new Matrix4(), before = new Matrix4(), at = new Vector3(1e9), inv = new Matrix4(); let n = 0, cur = 0, fresh = true;
  const to = (t, s, c) => { renderer.setRenderTarget(t); renderer.render(s, c); };
  return {
    // outW x outH = the dots shown, w x h = the dots drawn each frame
    size(outW, outH, w, h) {
      if (J.uO.value.x !== outW || J.uO.value.y !== outH) { // the picture so far is carried over, so nothing blinks
        const a = H[cur], b = H[cur ^ 1]; b.setSize(outW, outH); if (!fresh) { S.t.value = a.texture; to(b, copy, flat); renderer.setRenderTarget(null); } a.setSize(outW, outH); cur ^= 1; J.uO.value.set(outW, outH);
      }
      if (J.uL.value.x !== w || J.uL.value.y !== h) { low.setSize(w, h); look.setSize(w, h); J.uL.value.set(w, h); }
    },
    render(scene, camera) {
      camera.updateMatrixWorld(); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const L = J.uL.value, r = J.uO.value.x / L.x, i = n++ % Math.max(8, Math.ceil(8 * r * r)) + 1, x = halton(i, 2) - .5, y = halton(i, 3) - .5, e = camera.projectionMatrix.elements;
      if (at.distanceToSquared(camera.position) > 6) fresh = true; at.copy(camera.position); // a jump, not a step
      let d = 0; for (let k = 0; k < 16; k++) d = Math.max(d, Math.abs(vp.elements[k] - before.elements[k])); J.uStill.value = d < 2e-5 ? 1 : 0;
      J.uRe.value.multiplyMatrices(before, inv.copy(vp).invert()); before.copy(vp); J.uJ.value.set(-x / L.x, -y / L.y); J.uReset.value = fresh ? 1 : 0; uSeed.value = n % 61 * 5.588; fresh = false;
      e[8] += 2 * x / L.x; e[9] += 2 * y / L.y; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      to(low, scene, camera); to(look, seek, flat); J.tH.value = H[cur].texture; cur ^= 1; to(H[cur], join, flat); S.t.value = H[cur].texture; to(null, show, flat);
    },
    ok() { const g = renderer.getContext(); if (!g.getExtension('EXT_color_buffer_float') && !g.getExtension('EXT_color_buffer_half_float')) return false; const ok = [low, look, ...H].every((t) => { renderer.setRenderTarget(t); return g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE; }); renderer.setRenderTarget(null); return ok; },
  };
}
