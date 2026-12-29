import * as THREE from 'three';
import { Kit, hits, anim, solid } from './structures.js';
import { G, U } from './terrain.js';
import { PEOPLE } from './data.js';

const SKIN = 0xb98259, SKIN2 = 0xd8a67e;
const LOOK = {
  engineer: { top: 0xb8a57a, leg: 0x8d7d58, hat: 'pith', skin: SKIN2, boots: 0x3b2a1c, prop: 'plan', mus: 1 },
  worker: { top: 0x2c3340, leg: 0x3a3f46, hat: 'band', skin: SKIN, boots: SKIN, prop: 'basket' }, weaver: { top: 0x7d2b26, leg: 0x23262e, hat: 'band', skin: SKIN, boots: SKIN, prop: 'twigs' },
  helmet: { top: 0xe28a2b, leg: 0x2e4a5c, hat: 'helmet', skin: SKIN, boots: 0x223, prop: 'shovel' }, guide: { top: 0x1f7a6c, leg: 0x4a4a44, hat: 'cap', skin: SKIN, boots: 0x333333, vest: 1, prop: 'flag' },
  visitor: { top: 0xe9c7c0, leg: 0x3f6b8c, hat: 'sun', skin: SKIN2, boots: 0xffffff, long: 1 }, kid: { top: 0x2b86c5, leg: 0xe2632f, skin: SKIN2, boots: SKIN2, k: .66 }, kid2: { top: 0xf2b632, leg: 0xc93a56, skin: SKIN, boots: SKIN, k: .62, long: 1 },
  chief: { top: 0x1b1b1f, leg: 0x1b1b1f, hat: 'feather', skin: SKIN, boots: 0x2a1c14, emb: 1, skirt: 0x1b1b1f, prop: 'staff' }, woman: { top: 0x21304d, leg: 0x21304d, hat: 'wreath', skin: SKIN, boots: 0x2a1c14, emb: 1, skirt: 0x21304d, long: 1 },
  youth: { top: 0x20262e, leg: 0x5b6470, hat: 'band', skin: SKIN, boots: 0xffffff, emb: 1, prop: 'mic' }, farmer: { top: 0x6f8fa8, leg: 0x4a4335, hat: 'straw', skin: SKIN, boots: 0x1f3a2c, prop: 'hoe' }, student: { top: 0xf4f4ee, leg: 0x24407a, hat: 'cap2', skin: SKIN2, boots: 0xffffff, k: .8, pack: 1 }
};
function figure(name) {
  const o = LOOK[name], g = new THREE.Group(), b = new Kit(), hair = 0x1a1512; const RED = 0xb23a28, YEL = 0xe3a92b, GRN = 0x2f7d4f;
  if (o.skirt) { b.cyl(.2, .34, .82, 0, .55, 0, o.skirt, 12); for (let i = 0; i < 3; i++)b.cyl(.325 - i * .012, .335 - i * .012, .05, 0, .2 + i * .09, 0, [RED, YEL, GRN][i], 12); }
  b.cyl(.21, .17, .58, 0, 1.17, 0, o.top, 12).ball(.21, 0, 1.44, 0, o.top, 1.12, .5, .8).cyl(.07, .08, .14, 0, 1.54, 0, o.skin); b.ball(.155, 0, 1.72, 0, o.skin, .92, 1.12, .98, 2).ball(.165, 0, 1.77, -.025, hair, .95, .92, .95, 2).ball(.02, -.055, 1.73, .143, 0x111111).ball(.02, .055, 1.73, .143, 0x111111).ball(.024, 0, 1.69, .155, o.skin); if (o.mus) b.box(.1, .025, .03, 0, 1.655, .148, hair); b.box(.07, .014, .02, 0, 1.63, .145, 0x8d4a3c);
  if (o.long) b.ball(.15, 0, 1.6, -.1, hair, 1, 1.5, .55); if (o.vest) b.cyl(.225, .19, .48, 0, 1.18, -.01, 0xd8892b, 10); if (o.pack) b.box(.32, .42, .17, 0, 1.2, -.24, 0xd2452d);
  if (o.emb) { for (const s of [-1, 1]) for (let i = 0; i < 5; i++)b.box(.055, .055, .02, s * .075, 1.0 + i * .095, .198 - Math.abs(i - 2) * .004, [RED, YEL, GRN][i % 3], 0, 0, Math.PI / 4); for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI; b.ball(.026, Math.cos(a) * .14, 1.47 - Math.sin(a) * .13, .15, [YEL, RED, 0x2b7a9a, 0xe8e2cf][i % 4]); } }
  switch (o.hat) {
    case 'pith': b.ball(.19, 0, 1.84, 0, 0xe2d8b8, 1, .72, 1.08, 2).cyl(.27, .28, .03, 0, 1.8, 0, 0xd6caa5, 18).cyl(.193, .193, .04, 0, 1.83, 0, 0x6a5a3a, 16); break;
    case 'helmet': b.ball(.19, 0, 1.83, 0, 0xf2c230, 1, .85, 1.05, 2).cyl(.21, .21, .025, 0, 1.8, .03, 0xe0b020, 16).box(.07, .05, .05, 0, 1.87, .19, 0xffffee); break;
    case 'cap': case 'cap2': b.ball(.175, 0, 1.83, -.01, o.hat === 'cap' ? 0x1f7a6c : 0xf4d03a, 1, .7, 1.02, 2).box(.2, .02, .16, 0, 1.8, .19, o.hat === 'cap' ? 0x17594f : 0xe0b020); break;
    case 'straw': case 'sun': b.cyl(.02, .36, .19, 0, 1.92, 0, o.hat === 'straw' ? 0xd9bd78 : 0xf3e6c4, 18); break;
    case 'band': b.cyl(.163, .163, .05, 0, 1.8, -.01, RED, 16); for (let i = 0; i < 5; i++)b.ball(.02, (i - 2) * .05, 1.8, .15, YEL); break;
    case 'wreath': for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; b.ball(.047, Math.cos(a) * .165, 1.84, Math.sin(a) * .165, [0xd2452d, 0xe9a820, 0x3e8a4d, 0xf0e6d0][i % 4]); } break;
    case 'feather': b.cyl(.175, .17, .09, 0, 1.83, 0, RED, 16); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; b.ball(.03, Math.cos(a) * .175, 1.83, Math.sin(a) * .175, i % 2 ? YEL : 0xf4efe0); } for (const [x, r] of [[-.09, .3], [0, 0], [.09, -.3]]) b.box(.05, .46, .014, x * 1.6, 2.1, -.05, 0xe9e2d2, 0, -.15, r).box(.052, .09, .016, x * 1.6 - Math.sin(r) * .16, 2.26, -.075, 0x3a2a1d, 0, -.15, r); break;
  }
  const body = b.mesh(solid); g.add(body);
  const limb = (x, y, len, r, col, end, endR) => { const k = new Kit(); k.cyl(r, r * .8, len, 0, -len / 2, 0, col, 8).ball(endR, 0, -len, .01, end); const m = k.mesh(solid), p = new THREE.Group(); p.position.set(x, y, 0); p.add(m); g.add(p); return p; };
  const la = limb(-.255, 1.42, .56, .062, o.top, o.skin, .062), ra = limb(.255, 1.42, .56, .062, o.top, o.skin, .062); const ll = limb(-.1, .88, .82, .085, o.leg, o.boots, .085), rl = limb(.1, .88, .82, .085, o.leg, o.boots, .085); if (o.skirt) { ll.scale.set(.7, 1, .7); rl.scale.set(.7, 1, .7); }
  const pk = new Kit(); let hold = ra; switch (o.prop) { case 'plan': pk.box(.42, .3, .015, -.1, -.6, .14, 0xeadfbe, 0, -.6).box(.3, .012, .018, -.1, -.58, .152, 0x2f5d7a, 0, -.6); break; case 'staff': pk.cyl(.024, .024, 1.7, 0, -.35, .05, 0x5b3522).ball(.06, 0, .52, .05, RED); break; case 'shovel': pk.cyl(.02, .02, 1.3, 0, -.45, .06, 0x8d6a42).box(.2, .27, .03, 0, -1.16, .06, 0x6c7678); break; case 'hoe': pk.cyl(.02, .02, 1.5, 0, -.35, .06, 0x8d6a42).box(.2, .03, .24, 0, .38, .15, 0x6c7678); break; case 'basket': pk.cyl(.26, .19, .3, -.26, -.62, .24, 0x9b7a45, 12).ball(.11, -.3, -.46, .24, 0x8b8b84).ball(.1, -.18, -.47, .28, 0x9d9a90).ball(.1, -.26, -.45, .13, 0x7c7b74); break; case 'twigs': for (let i = 0; i < 9; i++)pk.cyl(.012, .012, 1.1, -.25 + (i % 3) * .03, -.55 + (i / 3 | 0) * .03, .2, i % 2 ? 0x6d5230 : 0x7f8a46, 5, 0, 1.45 + i * .02); break; case 'mic': pk.cyl(.02, .02, .16, 0, -.6, .1, 0x222222).ball(.04, 0, -.5, .1, 0x555555); break; case 'flag': pk.cyl(.012, .012, .9, 0, -.4, .05, 0xdddddd).box(.36, .22, .012, .18, -.04, .05, 0xe9a820); break; } if (pk.g.length) hold.add(pk.mesh(solid));
  g.scale.setScalar(2.2 * (o.k || 1)); return { g, la, ra, ll, rl, body, prop: o.prop };
}
function label(name, role) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d'), F = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'; x.font = `700 50px ${F}`; const w = Math.max(x.measureText(name).width, 120) + 60; x.fillStyle = 'rgba(247,251,249,.95)'; x.beginPath(); x.roundRect(256 - w / 2, 8, w, 100, 18); x.fill(); x.beginPath(); x.moveTo(236, 106); x.lineTo(276, 106); x.lineTo(256, 134); x.fill(); x.fillStyle = '#c23c26'; x.fillRect(256 - w / 2 + 18, 92, w - 36, 5); x.fillStyle = '#12302f'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 256, 52);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.scale.set(6.4, 2, 1); s.renderOrder = 20; return s;
}
export const people = [];
export function buildPeople(scene) {
  for (const p of PEOPLE) {
    const f = figure(p.look); let x, y, z; if (p.at[0] === 'w') { [x, z] = G.W(p.at[1], p.at[2]); y = G.ground(x, z) + (p.id === 'repair' ? 4.7 : 0); } else if (p.at[0] === 'c') { const c = G.C(p.at[1], p.at[2]); x = c.x; z = c.z; y = p.inWater ? c.y - 1.3 : c.y + .82; } else { [x, z] = p.at; y = G.ground(x, z) + (p.id === 'chief' || p.id === 'elder' ? .25 : p.id === 'farmer' ? .75 : 0); }
    f.g.position.set(x, y, z); f.g.rotation.y = p.face; scene.add(f.g); const h = f.g.scale.y; const lb = label(p.name, p.role); lb.position.set(x, y + 2.12 * h + 1.5, z); scene.add(lb);
    const hb = new THREE.Mesh(new THREE.CylinderGeometry(.62, .62, 2.3, 8).translate(0, 1.1, 0), new THREE.MeshBasicMaterial({ visible: false })); hb.userData.person = p.id; f.g.add(hb); hits.push(hb); lb.userData.person = p.id; hits.push(lb);
    const ph = x * .37; people.push({ ...p, pos: new THREE.Vector3(x, y, z), fig: f, label: lb });
    anim.push((t, dt, cam) => { const d = cam.position.distanceTo(f.g.position); const vis = d < 900; f.g.visible = vis; lb.visible = d < 190; if (!vis) return; const k = Math.min(3.4, Math.max(.62, d / 33)); if (p.at[0] === 'w') { const x2 = U.uX.value > .5 && p.id !== 'repair' ? 101.3 : y; f.g.position.y += (x2 - f.g.position.y) * Math.min(1, dt * 4); lb.position.y = f.g.position.y + 2.12 * h + .4 + k * 1.1; } else lb.position.y = y + 2.12 * h + .4 + k * 1.1; lb.scale.set(6.4 * k, 2 * k, 1); const s = Math.sin(t * 1.7 + ph); f.body.scale.y = 1 + s * .008; f.la.rotation.z = -.12 - s * .03; f.ra.rotation.z = .12 + s * .03;
      if (f.prop === 'plan') { f.ra.rotation.x = -.75; f.la.rotation.x = -.7 + s * .05; } else if (f.prop === 'staff' || f.prop === 'shovel' || f.prop === 'hoe') { f.ra.rotation.x = -.35; }
      if (p.act === 'wave') { f.la.rotation.z = -2.55 + Math.sin(t * 5 + ph) * .28; } else if (p.act === 'weave' || p.act === 'carry') { f.la.rotation.x = -.85 + Math.sin(t * 2.6) * .18; f.ra.rotation.x = -.85 - Math.sin(t * 2.6) * .18; f.la.rotation.z = .2; f.ra.rotation.z = -.2; } else if (p.act === 'splash') { const q = Math.sin(t * 4.4 + ph); f.la.rotation.x = -1 + q * .75; f.ra.rotation.x = -1 - q * .75; f.g.position.y = y + Math.abs(Math.sin(t * 2.2 + ph)) * .18; f.g.rotation.y = p.face + Math.sin(t * .6 + ph) * .7; } });
  }
  // 孩子的水花
  const src = people.filter(p => p.act === 'splash'), N = 70, P = new Float32Array(N * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xeafcff, size: .32, transparent: true, opacity: .85, depthWrite: false })); pts.frustumCulled = false; scene.add(pts); const sd = Array.from({ length: N * 3 }, Math.random); anim.push(t => { for (let i = 0; i < N; i++) { const s = src[i % src.length], f = (t * 1.5 + sd[i * 3]) % 1, a = sd[i * 3 + 1] * 6.28, r = f * (1 + sd[i * 3 + 2] * 1.6); P[i * 3] = s.pos.x + Math.cos(a) * (r + .6); P[i * 3 + 1] = s.pos.y + 1 + f * 3.2 * (1 - f) * 2; P[i * 3 + 2] = s.pos.z + Math.sin(a) * (r + .6); } g.attributes.position.needsUpdate = true; });
}
