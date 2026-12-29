// 流域全景沙盤：高屏溪伏流水宏觀圖層（1 單位＝100 公尺，垂直放大 3 倍）
import * as THREE from 'three';
import { G, U, clamp, lerp, smooth, waterMat, ribbon, rowsOf } from './terrain.js';
import { Kit } from './structures.js';
import { tag } from './lake.js';
import { FACILITIES } from './data.js';

const S = .01, EX = 3, V3 = THREE.Vector3;
export const M = { scene: null, hits: [], anim: [], H: () => 0 };
/** 公尺制高程查詢（世界座標與近景相同） */
export function elevM(x, z) { const g = G.macro, u = clamp((x - g.x0) / (g.x1 - g.x0) * (g.nx - 1), 0, g.nx - 1.001), v = clamp((z - g.z0) / (g.z1 - g.z0) * (g.nz - 1), 0, g.nz - 1.001), a = u | 0, b = v | 0, f = u - a, k = v - b, i = b * g.nx + a, h = G.hm; return lerp(lerp(h[i], h[i + 1], f), lerp(h[i + g.nx], h[i + g.nx + 1], f), k) / g.k; }
const ll = (lat, lon) => [(lon - G.origin.lon) * G.origin.kx, -(lat - G.origin.lat) * G.origin.kz];
const P3 = (x, z, up = 0) => new V3(x * S, Math.max(0, elevM(x, z)) * S * EX + up, z * S);

export function buildBasin(sky) {
  if (M.scene) return M; const sc = M.scene = new THREE.Scene(), g = G.macro; M.H = (x, z) => Math.max(0, elevM(x / S, z / S)) * S * EX;
  const s2 = sky.clone(); sc.add(s2); M.sky = s2; const sun = new THREE.DirectionalLight(0xfff0d6, 3.3); sun.position.set(-300, 330, 260); sc.add(sun, new THREE.HemisphereLight(0xd6eaf2, 0x74705a, 1.5)); sc.fog = new THREE.FogExp2(0xb9d0d4, .00042);
  /* 地形塊體 */
  const { nx, nz } = g, dx = (g.x1 - g.x0) / (nx - 1), dz = (g.z1 - g.z0) / (nz - 1), P = [], UV = [], N = [], I = [], raw = (i, j) => G.hm[clamp(j, 0, nz - 1) * nx + clamp(i, 0, nx - 1)] / g.k, h = (i, j) => { const v = raw(i, j); if (v > 0) return v; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (raw(i + a, j + b) > 0) return -2; return -30; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const y = h(i, j); P.push((g.x0 + i * dx) * S, y * S * EX, (g.z0 + j * dz) * S); UV.push(i / (nx - 1), j / (nz - 1)); const n = new V3((h(i - 1, j) - h(i + 1, j)) * EX, 2 * dx, (h(i, j - 1) - h(i, j + 1)) * EX).normalize(); N.push(n.x, n.y, n.z); }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; I.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); ge.setIndex(I);
  const tx = new THREE.Texture(G.imgM); tx.colorSpace = THREE.SRGBColorSpace; tx.flipY = false; tx.anisotropy = 8; tx.needsUpdate = true;
  const tm = new THREE.MeshLambertMaterial({ map: tx }); tm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb*.92,vec3(.06,.13,.05),.22);'); }; sc.add(new THREE.Mesh(ge, tm));
  // 沙盤側面：地表土、砂礫含水層、岩盤
  const side = (n, f) => { const p = [], c = [], id = []; for (let i = 0; i <= n; i++) { const k = f(i) * 3, x = P[k], y = Math.max(P[k + 1], -1.2), z = P[k + 2]; [[y, .33, .36, .22], [y - 2.5, .45, .38, .25], [y - 2.6, .16, .42, .48], [Math.min(y - 9, -9), .10, .30, .36], [Math.min(y - 9.1, -9.1), .20, .17, .14], [-26, .09, .08, .07]].forEach(q => { p.push(x, q[0], z); c.push(q[1], q[2], q[3]); }); if (i) for (let q = 0; q < 5; q++) { const a = (i - 1) * 6 + q; id.push(a, a + 1, a + 6, a + 1, a + 7, a + 6); } } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); b.setIndex(id); sc.add(new THREE.Mesh(b, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))); };
  side(nx - 1, i => (nz - 1) * nx + i); side(nx - 1, i => i); side(nz - 1, j => j * nx); side(nz - 1, j => j * nx + nx - 1);
  const X0 = g.x0 * S, X1 = g.x1 * S, Z0 = g.z0 * S, Z1 = g.z1 * S, sea = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2), waterMat({ deep: 0x0b3f5c, shallow: 0x2f86a0, speed: 1.4, foam: .1, alpha: .86, scale: 1 })); { const uv = sea.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 260, uv.getY(i) * 700); } sea.position.y = -.02; sea.renderOrder = 1; sc.add(sea);
  const base = new THREE.Mesh(new THREE.CircleGeometry(3000, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x24423f })); base.position.y = -26; sc.add(base);
  /* 河川 */
  M.river = {}; for (const r of g.rivers) { const rows = rowsOf(new THREE.CatmullRomCurve3(r.pts.map(p => new V3(p[0] * S, 0, p[1] * S))).getSpacedPoints(r.pts.length * 4).map(p => [p.x, p.z, 0])); rows.forEach(q => q.y = Math.max(...[-1, 0, 1].map(o => M.H(q.x - q.tz * o * r.w * .4, q.z + q.tx * o * r.w * .4))) + .35); for (let k = 0; k < 3; k++) rows.forEach((q, i) => { if (i && i < rows.length - 1) q.y = Math.max(q.y, (rows[i - 1].y + rows[i + 1].y) / 2); }); M.river[r.name] = rows; const m = ribbon(rows, r.w * .5, waterMat({ deep: 0x0f6f94, shallow: 0x52c3da, speed: 3, foam: .2, alpha: .95, glow: .12, scale: 2.4 })); m.renderOrder = 4; sc.add(m); }
  /* 伏流水設施 */
  const col = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, .5, 0), Lr = M.river['高屏溪']; M.fac = {};
  const colMat = hue => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uC: { value: new THREE.Color(hue) }, uOn: { value: 0 } }, vertexShader: 'varying vec2 q;varying float f;void main(){q=uv;vec4 m=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*normal);f=1.-abs(dot(n,normalize(-m.xyz)));gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec2 q;varying float f;uniform float uTime,uOn;uniform vec3 uC;void main(){float r=smoothstep(.75,1.,fract(q.y*3.-uTime*.45));gl_FragColor=vec4(uC*(.65+r*.8+uOn*.5)+f*.35,.42+f*.35+r*.2);\n#include <colorspace_fragment>\n}' });
  const leader = (a, b, c = 0xeafcff) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: .8, depthTest: false })); l.renderOrder = 18; sc.add(l); };
  const label = (s, p, k = 1) => { s.position.copy(p); s.material.sizeAttenuation = false; const q = .3 * k; M.anim.push(() => { const a = innerWidth < innerHeight ? .78 : 1; s.scale.set(q * a, q * a * s.userData.ar, 1); }); sc.add(s); return s; };
  for (const f of FACILITIES) {
    let x, z; if (f.ll) [x, z] = ll(...f.ll).map(v => v * S); else { const tz = ll(f.lat, 0)[1] * S, q = Lr.reduce((a, b) => Math.abs(b.z - tz) < Math.abs(a.z - tz) ? b : a); x = q.x + f.side * 5; z = q.z; }
    const y = M.H(x, z), H = f.cap * 2.3 + 3, m = new THREE.Mesh(col, colMat(f.color)); m.position.set(x, y, z); m.scale.set(3.1, H, 3.1); m.renderOrder = 7; m.userData.fac = f.id; sc.add(m); M.hits.push(m);
    const k = new Kit(); k.cyl(4.4, 4.9, 1, x, y + .3, z, 0xd8d2c0, 20).cyl(3.2, 3.2, .5, x, y + .9, z, 0x12302f, 20); sc.add(k.mesh()); M.fac[f.id] = { ...f, m, H, x, y, z };
    const s = label(tag(f.name, { size: 58, bg: f.id === 'liling' ? 'rgba(233,168,32,.96)' : undefined, fg: f.id === 'liling' ? '#12302f' : undefined }), new V3(f.lab[0], f.lab[1], f.lab[2]), .82); s.userData.fac = f.id; M.hits.push(s); leader(new V3(x, y + H * .8, z), new V3(f.lab[0], f.lab[1] - 1, f.lab[2]));
  }
  M.anim.push((t, dt) => { for (const f of Object.values(M.fac)) { const want = f.H * lerp(f.id === 'liling' ? 1 : .47, 1, U.uSeason.value); f.m.scale.y += (want - f.m.scale.y) * Math.min(1, dt * 3); f.m.material.uniforms.uOn.value = M.sel === f.id ? 1 : 0; } });
  // 集水廊道／集水管示意：設施沿河床下的亮線
  /* 沿海地層下陷防治帶與地下水流向 */
  const coast = [[22.462, 120.462], [22.437, 120.502], [22.418, 120.535], [22.392, 120.572], [22.372, 120.592]].map(q => ll(...q).map(v => v * S)), cr = rowsOf(new THREE.CatmullRomCurve3(coast.map(p => new V3(p[0], 0, p[1]))).getSpacedPoints(60).map(p => [p.x, p.z, 0])); cr.forEach(q => q.y = 1.3);
  const zone = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uSeason: U.uSeason }, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;uniform float uTime,uSeason;void main(){float s=smoothstep(.42,.5,fract((q.x+q.y)/5.));float e=smoothstep(12.,8.,abs(q.x));gl_FragColor=vec4(mix(vec3(.93,.42,.2),vec3(.95,.72,.25),uSeason),e*(.28+.34*s));\n#include <colorspace_fragment>\n}' }); const zm = ribbon(cr, 12, zone); zm.renderOrder = 5; sc.add(zm);
  const flowM = c => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uC: { value: new THREE.Color(c) } }, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;uniform float uTime;uniform vec3 uC;void main(){float a=fract((q.y+abs(q.x)*2.2)/13.-uTime*.55);float b=smoothstep(.0,.12,a)*smoothstep(.62,.45,a);gl_FragColor=vec4(uC,b*.85*smoothstep(1.7,1.2,abs(q.x)));\n#include <colorspace_fragment>\n}' });
  const lk = P3(-2300, 200), er = P3(0, 0); for (const [i, c] of [[1, .5], [2, .1], [3, -.4]]) { const e = coast[i], pts = new THREE.CatmullRomCurve3([new V3(lk.x, 0, lk.z), new V3((lk.x + e[0]) / 2 + c * 26, 0, (lk.z + e[1]) / 2 + c * 14), new V3(e[0], 0, e[1])]).getSpacedPoints(60).map(p => [p.x, p.z, M.H(p.x, p.z) + 1.6]); const m = ribbon(rowsOf(pts), 1.8, flowM(0x59d8f0)); m.renderOrder = 6; sc.add(m); }
  // 經驗傳承弧線：二峰圳 → 高屏溪
  const wq = Lr.find(q => q.z > ll(22.7, 0)[1] * S), arc = new THREE.QuadraticBezierCurve3(er.clone().setY(er.y + 6), new V3((er.x + wq.x) / 2, 95, (er.z + wq.z) / 2), new V3(wq.x, wq.y + 8, wq.z)); const am = new THREE.Mesh(new THREE.TubeGeometry(arc, 90, .9, 8), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime }, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;uniform float uTime;void main(){float a=smoothstep(.5,1.,fract(q.x*7.-uTime*.6));gl_FragColor=vec4(1.,.76,.28,.2+a*.8);\n#include <colorspace_fragment>\n}' })); am.renderOrder = 8; sc.add(am);
  /* 地點 */
  const pin = (text, sub, p, up, id, o = {}) => { const e = p.clone(); e.y += up; leader(p, e, 0xffe2a0); const s = label(tag(text, { size: 54, sub, bg: 'rgba(122,40,24,.95)', fg: '#ffe9b8', ...o }), e, .78); if (id) { s.userData.fac = id; M.hits.push(s); } };
  pin('二峰圳', '取水 1923', er, 44, 'erfeng'); pin('大潮州人工湖', '存水 地下水銀行', lk, 21, 'lake');
  const name = (t, lat, lon, up = 9, k = .62) => { const [x, z] = ll(lat, lon); label(tag(t, { size: 48, bg: 'rgba(20,40,40,.62)', fg: '#fff' }), P3(x, z, up), k); };
  name('屏東市', 22.672, 120.492); name('高雄市區', 22.63, 120.315); name('北大武山', 22.627, 120.761, 8); name('高屏溪攔河堰', 22.685, 120.462, 5, .56); name('臺灣海峽', 22.42, 120.38, 4); name('沿海地層下陷防治帶', 22.392, 120.545, 9, .7);
  M.anim.push(() => { s2.position.copy(M.cam.position); }); return M;
}
