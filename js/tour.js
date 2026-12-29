import * as THREE from 'three';
import { G, clamp, lerp, smooth } from './terrain.js';
import { STATIONS } from './data.js';
import { CUT } from './lake.js';
const V = THREE.Vector3;
/** 飛行控制：站點間沿渠道內插，抵達後交還 OrbitControls */
export class Flight {
  constructor(cam, ctl) { this.cam = cam; this.ctl = ctl; this.busy = false; this.drift = 0; this.base = null; }
  /** 目前場景的地表高度（流域沙盤啟用時改用沙盤） */
  H(x, z) { return this.world ? this.world.H(x, z) : G.H(x, z); }
  pt(p) { if (p[0] === 'w') { const [x, z] = G.W(p[1], p[3]); return new V(x, p[2], z); } if (p[0] === 'c') { const c = G.C(p[1], p[3]); return new V(c.x, p[2], c.z); } return new V(...p); }
  station(i) { const s = STATIONS[i], c = this.pt(s.cam), t = this.pt(s.tgt); if (innerWidth / innerHeight < .8) { c.sub(t).multiplyScalar(1.38).add(t); } else if (innerWidth / innerHeight < 1.25) c.sub(t).multiplyScalar(1.15).add(t); return { c, t }; }
  sOf(p) { let d = 1e9, k = 0; G.canal.forEach((q, i) => { const e = (q[0] - p.x) ** 2 + (q[1] - p.z) ** 2; if (e < d) { d = e; k = i; } }); return k * G.step; }
  to(c1, t1, done, fast, slow) {
    this.stop(); const c0 = this.cam.position.clone(), t0 = this.ctl.target.clone(), D = c0.distanceTo(c1), P = [c0], T = [t0], s0 = this.sOf(c0), s1 = this.sOf(c1);
    if (!this.world && t1.x > -1800 && Math.abs(s1 - s0) > 520 && D < 4200 && c0.y < 700 && s1 > s0) { const n = Math.min(5, Math.ceil(Math.abs(s1 - s0) / 420)); for (let i = 1; i <= n; i++) { const s = lerp(s0, s1, i / (n + 1)), q = G.C(s, -34 - 16 * Math.sin(i)), h = G.C(Math.min(s + 210, G.canalLen)); P.push(new V(q.x, Math.max(q.y, G.H(q.x, q.z)) + 52, q.z)); T.push(new V(h.x, h.y, h.z)); } }
    else if (D > 60 && !slow) { const m = c0.clone().lerp(c1, .5); m.y = Math.max(m.y, this.H(m.x, m.z) + (this.world ? 12 : 40)) + Math.min(260, D * .14); P.push(m); T.push(t0.clone().lerp(t1, .72)); }
    P.push(c1); T.push(t1); const cp = new THREE.CatmullRomCurve3(P, false, 'centripetal'), ct = new THREE.CatmullRomCurve3(T, false, 'centripetal'), o = { t: 0 }; const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
    let dur = clamp(1.6 + Math.sqrt(D) * .15 + P.length * .55, 2.4, 11); if (fast) dur *= .7; if (slow) dur = 5.5; if (reduce) dur = .05; this.busy = true; this.ctl.enabled = false; this.base = null; this.from = c0; this.dest = c1;
    this.tw = window.gsap.to(o, { t: 1, duration: dur, ease: 'power2.inOut', onUpdate: () => { cp.getPoint(o.t, this.cam.position); const g = this.H(this.cam.position.x, this.cam.position.z) + (this.world ? 5 : 12); const w = smooth(1, .9, o.t); if (this.cam.position.y < g) this.cam.position.y = lerp(this.cam.position.y, g, w); this.ctl.target.copy(ct.getPoint(o.t)); this.cam.lookAt(this.ctl.target); }, onComplete: () => { this.busy = false; this.ctl.enabled = true; this.arrive(); done?.(); } });
  }
  arrive() { const o = this.cam.position.clone().sub(this.ctl.target); this.base = new THREE.Spherical().setFromVector3(o); this.dt = 0; }
  stop() { this.tw?.kill(); this.busy = false; this.ctl.enabled = true; }
  update(dt, drifting) {
    if (this.busy) return; if (drifting && this.base) { this.dt += dt; const s = this.base.clone(); s.theta += Math.sin(this.dt * .11) * .13; s.radius *= 1 - .05 * Math.sin(this.dt * .08); this.cam.position.setFromSpherical(s).add(this.ctl.target); this.cam.lookAt(this.ctl.target); } else this.ctl.update();
    const p = this.cam.position, g = this.H(p.x, p.z) + 3; if (p.y < g && !this.inPit(p)) p.y = g;
  }
  inPit(p) { if (this.world) return false; if (this.under && p.x > CUT.x0 && p.x < CUT.x1 && p.z > CUT.z0 && p.z < CUT.z1) return true; return this.under && (([u, v]) => u > -30 && u < 348 && v > -58 && v < 56)(G.toW(p.x, p.z)); }
}
