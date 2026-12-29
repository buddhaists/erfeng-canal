// 音效（Tone.js 合成）與 zh-TW 語音導覽（Web Speech API）
const T = () => window.Tone;
export const sound = {
  ready: false, on: true, vol: .8, n: {},
  async start() {
    if (this.ready || !T()) return; const Tone = T();
    try { await Tone.start(); } catch { return; }
    const master = this.master = new Tone.Volume(-6), lim = new Tone.Limiter(-3).toDestination(); this.duck = new Tone.Gain(1); this.lp = new Tone.Filter(18000, 'lowpass'); const rev = this.rev = new Tone.Freeverb({ roomSize: .82, dampening: 2600, wet: .08 });
    master.chain(this.duck, this.lp, rev, lim);
    // 溪流：低頻水體＋中頻潺潺＋高頻水花，各自以 LFO 起伏
    const layer = (type, f, q, g, lf, lo, hi) => { const n = new Tone.Noise(type), b = new Tone.Filter(f, 'bandpass'), v = new Tone.Gain(g); b.Q.value = q; n.chain(b, v, master); const l = new Tone.LFO(lf, lo, hi).connect(b.frequency); l.start(); n.start(); return v; };
    this.n.body = layer('brown', 260, .6, .0, .07, 180, 380); this.n.mid = layer('pink', 900, .9, .0, .31, 620, 1300); this.n.high = layer('white', 3600, 1.1, .0, .53, 2700, 4600); this.n.wind = layer('pink', 420, .35, .03, .05, 240, 640);
    // 水泡聲
    const plv = new Tone.Volume(-23).connect(master), pl = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'sine' }, envelope: { attack: .004, decay: .09, sustain: 0, release: .05 } }).connect(plv);
    this.loops = [new Tone.Loop(t => { if (Math.random() < this.water * .8) { const f = 420 + Math.random() * 900; pl.triggerAttackRelease(f, .05, t, .3 + Math.random() * .5); pl.triggerAttackRelease(f * 1.5, .04, t + .045, .25); } }, .17).start(0)];
    // 鳥鳴、蟲聲
    const bp = new Tone.Panner(0).connect(master), bird = new Tone.FMSynth({ harmonicity: 1.4, modulationIndex: 3, envelope: { attack: .01, decay: .08, sustain: .1, release: .08 }, modulationEnvelope: { attack: .02, decay: .1, sustain: .2, release: .1 } }).connect(new Tone.Volume(-25).connect(bp));
    this.loops.push(new Tone.Loop(t => { if (this.under > .5 || Math.random() < .45) return; bp.pan.setValueAtTime(Math.random() * 1.6 - .8, t); const b = 1900 + Math.random() * 1400, n = 2 + Math.random() * 5 | 0; for (let i = 0; i < n; i++) { const q = t + i * .13; bird.triggerAttack(b * (1 + Math.random() * .3), q, .5); bird.frequency.exponentialRampToValueAtTime(b * (.8 + Math.random() * .6), q + .09); bird.triggerRelease(q + .1); } }, 2.9).start(1));
    const cic = new Tone.Noise('white'), cf = new Tone.Filter(6200, 'bandpass'), ca = new Tone.Gain(0), cv = this.n.cic = new Tone.Gain(.012); cf.Q.value = 9; cic.chain(cf, ca, cv, master); cic.start(); new Tone.LFO(17, 0, 1).connect(ca.gain).start();
    // 地下滴水
    const drip = new Tone.MembraneSynth({ pitchDecay: .03, octaves: 3, envelope: { attack: .001, decay: .18, sustain: 0, release: .1 } }).connect(new Tone.Volume(-17).connect(master));
    this.loops.push(new Tone.Loop(t => { if (this.under > .5 && Math.random() < .55) drip.triggerAttackRelease(500 + Math.random() * 500, .08, t, .5); }, .8).start(0));
    // 極輕的五聲音階背景
    const pad = this.pad = new Tone.PolySynth(Tone.AMSynth, { harmonicity: 1.5, envelope: { attack: 2.4, decay: 1, sustain: .5, release: 4 } }).connect(new Tone.Volume(-30).connect(master)); const sc = ['D3', 'A3', 'B3', 'D4', 'E4', 'F#4', 'A4', 'B4']; this.loops.push(new Tone.Loop(t => { pad.triggerAttackRelease([sc[Math.random() * 3 | 0], sc[3 + Math.random() * 5 | 0]], 4, t, .4); }, 7).start(2));
    Tone.getTransport().start(); this.ready = true; this.apply();
  },
  water: .5, under: 0,
  /** near 0..1 水域距離；season 0..1；under 0..1 剖面 */
  update(near, season, under) {
    this.water = near * (.35 + .65 * season); this.under = under; if (!this.ready) return; const w = this.water, r = (p, v) => p.rampTo(v, .4);
    r(this.n.body.gain, .10 + .55 * w * (.5 + season * .5)); r(this.n.mid.gain, .03 + .26 * w); r(this.n.high.gain, .004 + .055 * w * (1 - under)); r(this.n.wind.gain, .05 * (1 - under) * (1.2 - near)); r(this.n.cic.gain, .013 * (1 - under)); r(this.lp.frequency, under > .5 ? 1300 : 18000); r(this.rev.wet, under > .5 ? .5 : .08);
  },
  duckTo(v) { this.ready && this.duck.gain.rampTo(v, .35); },
  apply() { if (this.ready) { this.master.mute = !this.on || this.vol <= 0; this.master.volume.rampTo(this.vol > 0 ? -26 + this.vol * 24 : -80, .1); } },
  chime(ok = true) { if (!this.ready || !this.on) return; const t = T().now(); (ok ? ['D5', 'F#5', 'A5'] : ['E4', 'D4']).forEach((n, i) => this.pad.triggerAttackRelease(n, .25, t + i * .12, 1)); }
};

const synth = window.speechSynthesis;
export const voice = {
  on: true, rate: 1, vol: 1, name: '', list: [], token: 0, speaking: false,
  init() { const f = () => { this.list = (synth?.getVoices() || []).filter(v => /^(zh|cmn)/i.test(v.lang.replace('_', '-'))).sort((a, b) => this.score(b) - this.score(a)); this.onlist?.(); }; f(); synth?.addEventListener?.('voiceschanged', f); },
  score(v) { const l = v.lang.replace('_', '-').toLowerCase(), n = v.name; return (/zh-(hant-)?tw|cmn-hant-tw/.test(l) ? 100 : /tw|taiwan|臺|台灣/i.test(l + n) ? 80 : /hk|yue/.test(l) ? -50 : 0) + (/HsiaoChen|曉臻/i.test(n) ? 20 : /HsiaoYu|YunJhe/i.test(n) ? 16 : /natural|online/i.test(n) ? 10 : /Google/i.test(n) ? 8 : /Mei-?Jia|美佳/i.test(n) ? 7 : /Hanhan|Yating|Zhiwei/i.test(n) ? 4 : 0); },
  get voice() { return this.list.find(v => v.name === this.name) || this.list[0]; },
  norm(s) { return s.replace(/(\d),(?=\d{3})/g, '$1').replace(/m³/g, '立方公尺').replace(/Siljevavav/g, '喜樂發發吾').replace(/Kuljaljau/g, '古拉勞').replace(/Maljeveq/g, '馬勒夫克').replace(/Djavadjavai/g, '加法加法伊').replace(/vuvu/gi, '夫夫').replace(/1：1/g, '一比一'); },
  stop() { this.token++; this.speaking = false; synth?.cancel(); sound.duckTo(1); },
  /** 逐句播報；無語音或靜音時以字數計時，字幕照常推進 */
  async say(lines, from, onLine) {
    this.stop(); const my = this.token; await new Promise(r => setTimeout(r, 60));
    for (let i = from; i < lines.length; i++) { if (my !== this.token) return false; onLine?.(i); await this.one(lines[i], my); if (my !== this.token) return false; await new Promise(r => setTimeout(r, 260)); }
    if (my === this.token) { this.speaking = false; sound.duckTo(1); } return my === this.token;
  },
  one(text, my) {
    const est = text.length * 215 / this.rate + 700;
    return new Promise(res => {
      let done = false, tm; const end = () => { if (!done) { done = true; clearTimeout(tm); res(); } };
      const poll = () => { if (my !== this.token) return end(); if (!done) setTimeout(poll, 150); }; poll();
      if (!this.on || !synth || !this.list.length) { sound.duckTo(1); tm = setTimeout(end, est); return; }
      const u = this.u = new SpeechSynthesisUtterance(this.norm(text)); u.lang = 'zh-TW'; if (this.voice) u.voice = this.voice; u.rate = this.rate; u.volume = this.vol; let begun = 0; const t0 = performance.now();
      u.onstart = () => { begun = performance.now(); if (my === this.token) { this.speaking = true; sound.duckTo(.42); } }; // 有些瀏覽器不發聲就立刻回報結束：沒真正開始或短得不合理時，改用字數計時，字幕才不會飛快跳過
      const fin = () => { const el = performance.now() - t0; clearTimeout(tm); if (my !== this.token || (begun && el > est * .3)) return end(); sound.duckTo(1); tm = setTimeout(end, Math.max(0, est - el)); }; u.onend = u.onerror = fin;
      synth.resume(); synth.speak(u); tm = setTimeout(() => { if (!begun) synth.cancel(); end(); }, est * 2.6 + 5000);
    });
  }
};
addEventListener('pagehide', () => voice.stop());
