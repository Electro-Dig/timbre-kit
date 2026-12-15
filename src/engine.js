/* 音色合成器 · 合成引擎
 * 不碰 DOM；AudioContext 和 OfflineAudioContext 都能跑（导出 WAV 用后者）。
 * 普通脚本，挂在 window.TS 上。
 *
 * 每个音（声部）：振荡 A / B（齐奏、失谐、声像）+ 次低振荡 + 噪声 + FM（B 调制 A）
 *   → 两级双二阶滤波（24 dB = 两级串联）→ 音量包络 → 颤音 → 声像 → 声部总线
 * 总线：失真 → 合唱 → 乒乓延迟 → 混响 → 粘合压缩 → 限幅 → 软削波 → 输出
 * 调制：调制包络（→ 截止 / 音高 / FM）、LFO ×2（→ 截止 / 音高 / 音量 / 声像 / FM）、弯音、调制轮（→ 截止）
 * 音高和截止的调制都以「音分」加到 detune 上，所以扫起来按八度均匀，听着是音乐性的。
 */
(function (root) {
  'use strict';
  const TS = root.TS = root.TS || {};

  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const clone = o => JSON.parse(JSON.stringify(o));
  const FAR = 1e5;     // 「取消停止」：把停止时间推到很远
  const MAXV = 16;     // 最大复音数
  const LV = .63;      // 声部总线基准增益（单个音也够响；和弦靠母线压缩 + 限幅兜住）
  const GROUPS = ['A', 'B', 'sub', 'noise', 'fm'];

  const RANGE = TS.RANGE = {
    detCents: 50,    // 失谐 1 = 最外两个齐奏声部 ±50 音分
    envCut: 7200,    // 调制包络 → 截止：±6 个八度
    lfoCut: 4800,    // LFO → 截止：深度 1 = ±4 个八度
    lfoPitch: 2400,  // LFO → 音高：深度² × 2400 音分
    fmIndex: 8,      // FM 深度 1 = 调制指数 8（平方曲线，小值更细）
    wheel: 4800,     // 调制轮 → 截止：最多 +4 个八度
    bend: 200,       // 弯音 ±2 半音
    drift: 10,       // 漂移 1 = 每个振荡器随机 ±10 音分
  };
  TS.mtof = mtof; TS.clamp = clamp; TS.clone = clone;

  // ------------------------------------------------------------------ 默认音色
  const H0 = [1, .5, .33, .25, .2, .17, .14, .12, .11, .1, 0, 0, 0, 0, 0, 0];
  TS.INIT = {
    v: 1, name: '初始', cat: 'pad', phrase: 'pad', phraseOct: 0,
    oscA: { on: true, wave: 'saw', pw: .5, harm: H0.slice(), oct: 0, semi: 0, fine: 0, uni: 1, det: .2, spread: .5, level: .8 },
    oscB: { on: false, wave: 'saw', pw: .5, harm: H0.slice(), oct: 0, semi: 0, fine: 7, uni: 1, det: .2, spread: .5, level: .6 },
    sub: { wave: 'sine', oct: -1, level: 0 },
    noise: { color: 'white', level: 0 },
    fm: { amt: 0, env: 0 },
    filter: { type: 'lp24', cutoff: 6000, res: .1, env: 0, key: .3 },
    ampEnv: { a: .005, d: .4, s: .8, r: .35 },
    modEnv: { a: .005, d: .5, s: 0, r: .4, pitch: 0 },
    lfo1: { shape: 'sine', rate: 1.5, sync: false, beats: 1, dest: 'cutoff', depth: 0, fade: 0, retrig: false },
    lfo2: { shape: 'sine', rate: 5.5, sync: false, beats: .5, dest: 'pitch', depth: 0, fade: 0, retrig: true },
    voice: { mode: 'poly', glide: 0, vel: .5, level: .8, drift: 0 },
    fx: {
      dist: { on: false, drive: .35, tone: .6, mix: 1 },
      chorus: { on: false, rate: .5, depth: .5, mix: .5 },
      delay: { on: false, beats: .75, fb: .35, mix: .22, tone: .5 },
      reverb: { on: true, size: 2.2, damp: .5, mix: .18 },
    },
  };
  function merge(a, b) {
    for (const k in b) {
      const v = b[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) merge(a[k], v);
      else a[k] = Array.isArray(v) ? v.slice() : v;
    }
    return a;
  }
  TS.makePatch = p => merge(clone(TS.INIT), p ? clone(p) : {});
  TS.getPath = (o, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
  TS.setPath = (o, p, v) => { const ks = p.split('.'), last = ks.pop(); ks.reduce((x, k) => x[k], o)[last] = v; };

  // ------------------------------------------------------------------ 波形
  const OSCTYPE = { sine: 'sine', tri: 'triangle', saw: 'sawtooth', square: 'square' };
  const waveCache = new WeakMap();
  function cachedWave(ctx, key, build, opts) {
    let m = waveCache.get(ctx);
    if (!m) waveCache.set(ctx, m = new Map());
    let w = m.get(key);
    if (!w) {
      const [re, im] = build(); w = ctx.createPeriodicWave(re, im, opts); m.set(key, w);
      if (m.size > 40) m.delete(m.keys().next().value);   // 画泛音时会生成很多张表，只留最近的
    }
    return w;
  }
  // 脉冲波：0 ≤ 相位 < d 时为高（傅里叶级数，交给浏览器做限带）
  function pulseCoefs(d) {
    const N = 400, re = new Float32Array(N), im = new Float32Array(N);
    for (let k = 1; k < N; k++) {
      const a = 2 * Math.PI * k * d;
      re[k] = Math.sin(a) / (Math.PI * k);
      im[k] = (1 - Math.cos(a)) / (Math.PI * k);
    }
    return [re, im];
  }
  // 泛音：第 k 根拉杆 = 第 k 次泛音的幅度
  function harmCoefs(h) {
    const N = h.length + 1, re = new Float32Array(N), im = new Float32Array(N);
    for (let k = 1; k < N; k++) im[k] = h[k - 1];
    return [re, im];
  }
  const pwOf = o => Math.round(clamp(o.pw, .05, .5) * 100) / 100;
  const waveKey = o => (o.wave === 'pulse' ? 'p' + pwOf(o)
    : o.wave === 'harm' ? 'h' + o.harm.map(x => Math.round(x * 100)).join('.') : o.wave);
  function setWave(ctx, osc, o) {
    if (OSCTYPE[o.wave]) { osc.type = OSCTYPE[o.wave]; return; }
    if (o.wave === 'pulse') { const d = pwOf(o); osc.setPeriodicWave(cachedWave(ctx, waveKey(o), () => pulseCoefs(d))); return; }
    if (o.wave === 'harm') {
      const h = o.harm.some(x => x > 0) ? o.harm : [1];
      osc.setPeriodicWave(cachedWave(ctx, waveKey(o), () => harmCoefs(h)));
      return;
    }
    osc.type = 'sawtooth';
  }
  const ratioOf = o => Math.pow(2, o.oct + o.semi / 12);
  const SUBTYPE = { sine: 'sine', tri: 'triangle', square: 'square' };

  // 泵：相位 0（拍点）在最低处，然后像侧链压缩松开一样慢慢回到顶；最后 4% 的时间快速压下去，
  // 所以底鼓落下时音量已经让开了。曲线有直流分量，浏览器的周期波表会丢掉它，另外用一个常数源补回来。
  const PUMP_K = 4.5, PUMP_E = .04;
  function pumpVal(p) {
    p = ((p % 1) + 1) % 1;
    const q = 1 - PUMP_E;
    return p <= q ? -1 + 2 * (1 - Math.exp(-PUMP_K * p / q)) / (1 - Math.exp(-PUMP_K)) : 1 - 2 * (p - q) / PUMP_E;
  }
  const PUMP_M = 4096;
  const PUMP_DC = (() => { let s = 0; for (let j = 0; j < PUMP_M; j++) s += pumpVal((j + .5) / PUMP_M); return s / PUMP_M; })();
  function pumpCoefs() {
    const N = 64, re = new Float32Array(N), im = new Float32Array(N), g = new Float32Array(PUMP_M);
    for (let j = 0; j < PUMP_M; j++) g[j] = pumpVal((j + .5) / PUMP_M);
    for (let k = 1; k < N; k++) {
      let a = 0, b = 0;
      for (let j = 0; j < PUMP_M; j++) { const w = 2 * Math.PI * k * (j + .5) / PUMP_M; a += g[j] * Math.cos(w); b += g[j] * Math.sin(w); }
      const x = Math.PI * k / N, sig = Math.sin(x) / x;           // Lanczos σ：压住转折处的吉布斯纹波
      re[k] = 2 * a / PUMP_M * sig; im[k] = 2 * b / PUMP_M * sig;
    }
    return [re, im];
  }

  // 界面画波形用：给相位 p（0–1）返回这一点的值，和引擎里的相位约定一致（0 处从 0 往上走）
  TS.lfoShape = function (shape, p) {
    p = ((p % 1) + 1) % 1;
    switch (shape) {
      case 'tri': return p < .25 ? 4 * p : p < .75 ? 2 - 4 * p : 4 * p - 4;
      case 'saw': return p < .5 ? 2 * p : 2 * p - 2;
      case 'ramp': return -(p < .5 ? 2 * p : 2 * p - 2);
      case 'square': return p < .5 ? 1 : -1;
      case 'pump': return pumpVal(p);
      default: return Math.sin(2 * Math.PI * p);
    }
  };
  TS.oscShape = function (o, p) {
    p = ((p % 1) + 1) % 1;
    switch (o.wave) {
      case 'sine': return Math.sin(2 * Math.PI * p);
      case 'tri': case 'saw': case 'square': return TS.lfoShape(o.wave, p);
      case 'pulse': { const d = pwOf(o); return p < d ? 1 : -d / (1 - d); }
      case 'harm': { let s = 0; for (let k = 0; k < o.harm.length; k++) s += o.harm[k] * Math.sin(2 * Math.PI * (k + 1) * p); return s; }
    }
    return 0;
  };

  // ------------------------------------------------------------------ 噪声 / 混响 / 削波曲线
  const noiseCache = new WeakMap();
  function noiseBuf(ctx, color) {
    let m = noiseCache.get(ctx);
    if (!m) noiseCache.set(ctx, m = {});
    if (m[color]) return m[color];
    const sr = ctx.sampleRate, len = sr * 2, b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    if (color === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852;
        b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926;
      }
      let ss = 0; for (let i = 0; i < len; i++) ss += d[i] * d[i];
      const k = Math.sqrt(1 / 3) / Math.sqrt(ss / len);           // 和白噪声一样的有效值
      for (let i = 0; i < len; i++) d[i] *= k;
    } else for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return (m[color] = b);
  }
  // 自己生成的混响冲激：两声道各自的噪声，开头亮、越往后越暗（ORBIT 那套做法）
  function makeIR(ctx, sec, damp) {
    const sr = ctx.sampleRate, len = Math.max(256, Math.floor(sr * sec)), b = ctx.createBuffer(2, len, sr);
    const c0 = .92 - .5 * damp, c1 = .5 - .44 * damp, fin = sr * .004;
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const x = i / len;
        lp += ((Math.random() * 2 - 1) - lp) * (c0 + (c1 - c0) * x);
        d[i] = lp * Math.pow(1 - x, 2.4) * (i < fin ? i / fin : 1);
      }
    }
    return b;
  }
  function distCurve(drive) {
    const n = 2048, c = new Float32Array(n), k = 1 + drive * drive * 30, bias = .2 * drive;
    const off = Math.tanh(bias), norm = Math.max(Math.abs(Math.tanh(k + bias) - off), Math.abs(Math.tanh(-k + bias) - off));
    for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = (Math.tanh(k * x + bias) - off) / norm; }
    return c;
  }
  function safeCurve() {
    const n = 4096, c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i / (n - 1) * 2 - 1, a = Math.abs(x);
      c[i] = Math.sign(x) * (a < .85 ? a : .85 + .15 * Math.tanh((a - .85) / .15));
    }
    return c;
  }

  // ------------------------------------------------------------------ 滤波器
  // 低通/高通的 Q 在 Web Audio 里是 dB；带通是普通 Q。24 dB = 两级串联（巴特沃斯 0.54 / 1.31 起步）
  function filterSetup(type, res) {
    switch (type) {
      case 'lp12': return ['lowpass', 'allpass', -3.01 + 24 * res, .7];
      case 'hp12': return ['highpass', 'allpass', -3.01 + 24 * res, .7];
      case 'bp': return ['bandpass', 'allpass', .6 + 14 * res * res, .7];
      default: return ['lowpass', 'lowpass', -5.33, 2.32 + 20 * res];
    }
  }
  TS.filterSetup = filterSetup;

  // ------------------------------------------------------------------ 包络（自己记一份曲线模型，随时能算出某一刻的值）
  // 段：{ t 起点, v 起始值, tg 目标, tau 时间常数 }，值 = tg + (v - tg)·e^(-(x-t)/tau)
  function segVal(segs, t) {
    let s = null;
    for (let i = segs.length - 1; i >= 0; i--) if (segs[i].t <= t) { s = segs[i]; break; }
    if (!s) return 0;
    return s.tau > 0 ? s.tg + (s.v - s.tg) * Math.exp(-(t - s.t) / s.tau) : s.v;
  }
  TS.segVal = segVal;
  function segCut(segs, t) { while (segs.length && segs[segs.length - 1].t >= t) segs.pop(); }
  function segPush(param, segs, t, tg, tau) {     // 从当前曲线上的值出发，指数逼近 tg
    const v = segVal(segs, t);
    segCut(segs, t);
    param.cancelScheduledValues(t);
    param.setValueAtTime(v, t);
    param.setTargetAtTime(tg, t, tau);
    segs.push({ t, v, tg, tau });
    return v;
  }
  function segSet(param, segs, t, v, tg, tau) {   // 先跳到 v，再逼近 tg
    segCut(segs, t);
    param.cancelScheduledValues(t);
    param.setValueAtTime(v, t);
    if (tau > 0 && tg !== v) param.setTargetAtTime(tg, t, tau);
    segs.push({ t, v, tg, tau: tg !== v ? tau : 0 });
  }
  // 起音：冲向比峰值略高的目标（像模拟电路充电），到峰值那一刻转入衰减。重新触发时从当前值接着走，不咔哒
  function adsrOn(param, segs, t, peak, A, D, S) {
    const v0 = segVal(segs, t);
    let tD = t;
    if (v0 < peak * .999) {
      const a = Math.max(.0015, A * (1 - v0 / peak)), T = peak * 1.3;
      segPush(param, segs, t, T, a / Math.log((T - v0) / (T - peak)));
      tD = t + a;
    }
    segPush(param, segs, tD, S * peak, Math.max(.003, D / 4));
    return tD;
  }
  // 释放：指数落到 0，最后 12 ms 线性收尾；返回彻底安静的时间
  function adsrOff(param, segs, t, R) {
    const tau = Math.max(.003, R / 4.5);
    segPush(param, segs, t, 0, tau);
    const tz = t + tau * 6.5, vz = segVal(segs, tz);
    param.setValueAtTime(vz, tz);
    param.linearRampToValueAtTime(0, tz + .012);
    segs.push({ t: tz, v: vz, tg: 0, tau: .004 });
    return tz + .015;
  }
  const setp = (param, v, t, init, tau = .01) => (init ? param.setValueAtTime(v, t) : param.setTargetAtTime(v, t, tau));
  const hold = (param, t) => (param.cancelAndHoldAtTime ? param.cancelAndHoldAtTime(t) : param.cancelScheduledValues(t));

  const LFOTYPE = { sine: 'sine', tri: 'triangle', saw: 'sawtooth', ramp: 'sawtooth', square: 'square' };
  // dc：这一路 LFO 的直流补偿（只有泵形不是 0），整个合成器每个 LFO 一份
  function setShape(osc, sg, shape, t, dc) {
    if (shape === 'pump') osc.setPeriodicWave(cachedWave(osc.context, 'pump', pumpCoefs, { disableNormalization: true }));
    else osc.type = LFOTYPE[shape] || 'sine';
    sg.gain.setValueAtTime(shape === 'ramp' ? -1 : 1, t);
    if (dc) dc.offset.setValueAtTime(shape === 'pump' ? PUMP_DC : 0, t);
  }

  // ================================================================== 声部
  class Voice {
    constructor(syn, note, vel, t) {
      const ctx = this.ctx = syn.ctx, g = syn._g, P = syn.patch;
      this.syn = syn; this.note = note; this.vel = vel; this.tOn = t; this.t0 = t;
      this.released = false; this.killed = false; this.disposed = false; this.sustained = false;
      this.endTime = Infinity; this.relT = 0;
      this.ext = []; this.groups = {}; this.lfo = [null, null];
      this.ampSegs = []; this.e2Segs = []; this.glSegs = [];

      // 音高汇合点（音分）：滑音 + 弯音 + 调制包络 + LFO
      this.pitchSum = g(1);
      this.glide = ctx.createConstantSource(); this.glide.offset.value = 0; this.glide.connect(this.pitchSum);
      syn.bend.connect(this.pitchSum); this.ext.push([syn.bend, this.pitchSum]);
      // 调制包络（0–1），按各自的量送到截止、音高、FM
      this.env2 = ctx.createConstantSource(); this.env2.offset.value = 0;
      this.e2Pitch = g(P.modEnv.pitch * 100); this.env2.connect(this.e2Pitch); this.e2Pitch.connect(this.pitchSum);
      // 截止汇合点（音分）：调制包络 + LFO + 调制轮
      this.cutSum = g(1);
      this.e2Cut = g(0); this.env2.connect(this.e2Cut); this.e2Cut.connect(this.cutSum);
      syn.wheel.connect(this.cutSum); this.ext.push([syn.wheel, this.cutSum]);
      // 主链
      this.mix = g(1);
      this.f1 = ctx.createBiquadFilter(); this.f2 = ctx.createBiquadFilter();
      this.mix.connect(this.f1); this.f1.connect(this.f2);
      this.cutSum.connect(this.f1.detune); this.cutSum.connect(this.f2.detune);
      const dr = P.voice.drift || 0;
      if (dr > 0) this.f1.detune.value = this.f2.detune.value = dr * 150 * (Math.random() * 2 - 1);
      this.vca = g(0); this.f2.connect(this.vca);
      this.trem = g(1); this.vca.connect(this.trem);
      this.pan = ctx.createStereoPanner(); this.trem.connect(this.pan); this.pan.connect(syn.voiceBus);
      this.glide.start(t); this.env2.start(t);
      this.env2.onended = () => this.dispose();

      for (const k of GROUPS) this.groups[k] = this.build(k, t, false);
      this.wireFM();
      this.updFilter(t, true);
      for (let i = 0; i < 2; i++) this.setupLfo(i, t, true);
      this.attack(t);
    }
    get velF() { return 1 - this.syn.patch.voice.vel * (1 - this.vel); }
    pitchAt(t) { return this.note + segVal(this.glSegs, t) / 100; }

    // ---------- 发声组
    oscGain(o, n) { return o.level * .5 / Math.sqrt(n); }
    build(k, t, fade) {
      const syn = this.syn, ctx = this.ctx, P = syn.patch, g = syn._g;
      const lvl = (out, v) => { if (fade) { out.gain.setValueAtTime(0, t); out.gain.setTargetAtTime(v, t, .004); } else out.gain.value = v; };
      if (k === 'A' || k === 'B') {
        const o = P['osc' + k];
        if (!o.on) return null;
        const n = clamp(Math.round(o.uni), 1, 9), out = g(0);
        const grp = { k, n, out, oscs: [], pans: [], wave: waveKey(o), dr: [] };
        const drift = (P.voice.drift || 0) * RANGE.drift;
        const f = mtof(this.note) * ratioOf(o);
        for (let i = 0; i < n; i++) {
          const p = n === 1 ? 0 : -1 + 2 * i / (n - 1);
          const osc = ctx.createOscillator();
          setWave(ctx, osc, o);
          osc.frequency.value = f;
          const dr = drift * (Math.random() * 2 - 1);
          osc.detune.value = o.fine + p * o.det * RANGE.detCents + dr;
          this.pitchSum.connect(osc.detune);
          grp.dr.push(dr);
          const pn = ctx.createStereoPanner(); pn.pan.value = clamp(p * o.spread, -1, 1);
          osc.connect(pn); pn.connect(out);
          osc.start(i ? t + Math.random() / f : t);   // 错开不到一个周期起振 = 随机相位，齐奏不会一起「砰」
          grp.oscs.push(osc); grp.pans.push(pn);
        }
        lvl(out, this.oscGain(o, n));
        out.connect(this.mix);
        return grp;
      }
      if (k === 'sub') {
        const s = P.sub;
        if (!(s.level > 0)) return null;
        const osc = ctx.createOscillator(); osc.type = SUBTYPE[s.wave] || 'sine';
        osc.frequency.value = mtof(this.note) * Math.pow(2, s.oct);
        this.pitchSum.connect(osc.detune);
        const out = g(0); lvl(out, s.level * .5);
        osc.connect(out); out.connect(this.mix); osc.start(t);
        return { k, n: 1, out, oscs: [osc], pans: [] };
      }
      if (k === 'noise') {
        const s = P.noise;
        if (!(s.level > 0)) return null;
        const src = ctx.createBufferSource(); src.buffer = noiseBuf(ctx, s.color); src.loop = true;
        const out = g(0); lvl(out, s.level * .35);
        src.connect(out); out.connect(this.mix); src.start(t, Math.random() * 1.5);
        return { k, n: 1, out, oscs: [src], pans: [], color: s.color };
      }
      if (k === 'fm') {
        const F = P.fm;
        if (!(F.amt > 0 || F.env !== 0)) return null;
        const o = P.oscB, osc = ctx.createOscillator();
        setWave(ctx, osc, o);
        osc.frequency.value = mtof(this.note) * ratioOf(o);
        osc.detune.value = o.fine;
        this.pitchSum.connect(osc.detune);
        const mod = g(0), envG = g(0);
        osc.connect(mod); this.env2.connect(envG); envG.connect(mod.gain);
        osc.start(t);
        const grp = { k, n: 1, out: mod, oscs: [osc], pans: [], envG, wave: waveKey(o), fB: 0 };
        this.fmGains(grp, t, !fade);
        return grp;
      }
      return null;
    }
    fmGains(grp, t, init) {
      const P = this.syn.patch, F = P.fm;
      const fB = mtof(this.note) * ratioOf(P.oscB) * Math.pow(2, P.oscB.fine / 1200);
      const idx = RANGE.fmIndex * F.amt * F.amt;
      const ei = RANGE.fmIndex * Math.sign(F.env) * F.env * F.env * this.velF;
      setp(grp.out.gain, idx * fB, t, init);
      setp(grp.envG.gain, ei * fB, t, init);
      grp.fB = fB;
    }
    wireFM() {
      const fm = this.groups.fm, A = this.groups.A;
      if (!fm) return;
      try { fm.out.disconnect(); } catch (e) { /* 没连过 */ }
      if (A) for (const o of A.oscs) fm.out.connect(o.frequency);
    }
    rebuild(k) {
      const t = this.ctx.currentTime, old = this.groups[k];
      if (old) {
        old.out.gain.cancelScheduledValues(t);
        old.out.gain.setTargetAtTime(0, t, .004);
        for (const s of old.oscs) { try { s.stop(t + .04); } catch (e) { /* 已停 */ } }
        if (old.envG) { try { this.env2.disconnect(old.envG); } catch (e) { /* */ } }
        setTimeout(() => { try { old.out.disconnect(); } catch (e) { /* */ } }, 90);
      }
      const grp = this.groups[k] = this.build(k, t, true);
      if (grp && this.released) for (const s of grp.oscs) s.stop(this.endTime);
      if (k === 'A' || k === 'fm') this.wireFM();
      if (k === 'fm') for (let i = 0; i < 2; i++) if (this.lfo[i] && this.lfo[i].dest === 'fm') this.lfoRoute(i, t, false);
    }
    updOsc(k) {
      const grp = this.groups[k];
      if (k === 'B') this.updFM();
      if (!grp) return;
      const o = this.syn.patch['osc' + k], t = this.ctx.currentTime;
      const f = mtof(this.note) * ratioOf(o), wk = waveKey(o);
      grp.oscs.forEach((osc, i) => {
        const p = grp.n === 1 ? 0 : -1 + 2 * i / (grp.n - 1);
        osc.frequency.setTargetAtTime(f, t, .004);
        osc.detune.setTargetAtTime(o.fine + p * o.det * RANGE.detCents + (grp.dr[i] || 0), t, .01);
        if (wk !== grp.wave) setWave(this.ctx, osc, o);
        grp.pans[i].pan.setTargetAtTime(clamp(p * o.spread, -1, 1), t, .01);
      });
      grp.wave = wk;
      grp.out.gain.setTargetAtTime(this.oscGain(o, grp.n), t, .01);
    }
    updFM() {
      const grp = this.groups.fm;
      if (!grp) return;
      const o = this.syn.patch.oscB, t = this.ctx.currentTime, osc = grp.oscs[0], wk = waveKey(o);
      osc.frequency.setTargetAtTime(mtof(this.note) * ratioOf(o), t, .004);
      osc.detune.setTargetAtTime(o.fine, t, .01);
      if (wk !== grp.wave) { setWave(this.ctx, osc, o); grp.wave = wk; }
      this.fmGains(grp, t, false);
    }
    updSub() {
      const grp = this.groups.sub;
      if (!grp) return;
      const s = this.syn.patch.sub, t = this.ctx.currentTime, osc = grp.oscs[0];
      osc.type = SUBTYPE[s.wave] || 'sine';
      osc.frequency.setTargetAtTime(mtof(this.note) * Math.pow(2, s.oct), t, .004);
      grp.out.gain.setTargetAtTime(s.level * .5, t, .01);
    }
    updNoise() {
      const grp = this.groups.noise;
      if (grp) grp.out.gain.setTargetAtTime(this.syn.patch.noise.level * .35, this.ctx.currentTime, .01);
    }
    updFilter(t, init, tau = .008) {
      const F = this.syn.patch.filter;
      const fc = clamp(F.cutoff * Math.pow(2, (this.note - 60) / 12 * F.key), 16, 20000);
      const [t1, t2, q1, q2] = filterSetup(F.type, F.res);
      if (this.f1.type !== t1) this.f1.type = t1;
      if (this.f2.type !== t2) this.f2.type = t2;
      setp(this.f1.frequency, fc, t, init, tau);
      setp(this.f2.frequency, fc, t, init, tau);
      setp(this.f1.Q, q1, t, init);
      setp(this.f2.Q, q2, t, init);
      setp(this.e2Cut.gain, F.env * RANGE.envCut * this.velF, t, init);
    }

    // ---------- 包络
    attack(t) {
      const P = this.syn.patch, A = P.ampEnv, M = P.modEnv;
      this.peak = Math.pow(this.velF, 1.5);
      this.tD = adsrOn(this.vca.gain, this.ampSegs, t, this.peak, A.a, A.d, A.s);
      this.tD2 = adsrOn(this.env2.offset, this.e2Segs, t, 1, M.a, M.d, M.s);
      this.tOn = t;
    }
    updSustain(t) {
      if (this.released) return;
      const P = this.syn.patch;
      if (t >= this.tD) segPush(this.vca.gain, this.ampSegs, t, P.ampEnv.s * this.peak, .04);
      if (t >= this.tD2) segPush(this.env2.offset, this.e2Segs, t, P.modEnv.s, .04);
    }
    release(t) {
      if (this.released) return;
      const P = this.syn.patch;
      this.released = true; this.relT = t;
      const end = adsrOff(this.vca.gain, this.ampSegs, t, P.ampEnv.r);
      adsrOff(this.env2.offset, this.e2Segs, t, Math.min(P.modEnv.r, P.ampEnv.r * 1.5));
      this.endTime = end;
      this.stopAll(end);
    }
    kill(t) {
      if (this.killed) return;
      this.killed = true; this.released = true; this.relT = t;
      segPush(this.vca.gain, this.ampSegs, t, 0, .004);
      this.endTime = t + .03;
      this.stopAll(this.endTime);
    }
    // 同一个声部换到新音：基频跳过去，滑音偏移从旧音高慢慢回零 → 听到的是连续滑过去
    retrigger(note, vel, t, glideT, reEnv) {
      const P = this.syn.patch, prev = this.pitchAt(t);
      this.stopAll(t + FAR);
      this.released = false; this.sustained = false; this.killed = false; this.endTime = Infinity;
      this.note = note; this.vel = vel;
      for (const k of ['A', 'B', 'sub', 'fm']) {
        const grp = this.groups[k];
        if (!grp) continue;
        const r = k === 'sub' ? Math.pow(2, P.sub.oct) : ratioOf(k === 'fm' ? P.oscB : P['osc' + k]);
        for (const osc of grp.oscs) { osc.frequency.cancelScheduledValues(t); osc.frequency.setValueAtTime(mtof(note) * r, t); }
      }
      const gt = Math.max(.001, glideT / 3);
      segSet(this.glide.offset, this.glSegs, t, glideT > 0 ? (prev - note) * 100 : 0, 0, gt);
      if (this.groups.fm) this.fmGains(this.groups.fm, t, true);
      this.updFilter(t, false, glideT > 0 ? gt : .004);
      if (reEnv) {
        for (let i = 0; i < 2; i++) if (this.lfo[i] && this.lfo[i].osc) this.setupLfo(i, t, false);
        this.attack(t);
      }
    }
    sources() {
      const s = [this.glide, this.env2];
      for (const k of GROUPS) { const grp = this.groups[k]; if (grp) for (const o of grp.oscs) s.push(o); }
      for (const l of this.lfo) if (l && l.osc) s.push(l.osc);
      return s;
    }
    stopAll(time) { for (const s of this.sources()) { try { s.stop(time); } catch (e) { /* 已停 */ } } }
    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      for (const [a, b] of this.ext) { try { a.disconnect(b); } catch (e) { /* */ } }
      try { this.pan.disconnect(); } catch (e) { /* */ }
      this.syn._ended(this);
    }

    // ---------- LFO（每个音一份深度；自由模式接全局 LFO，重触发模式每个音自己起一个）
    setupLfo(i, t, fresh) {
      const syn = this.syn, ctx = this.ctx, L = syn.patch['lfo' + (i + 1)];
      this.dropLfo(i, t);
      const rec = { depth: syn._g(0), dest: null, osc: null, sg: null, t0: t };
      if (L.retrig) {
        const osc = ctx.createOscillator(), sg = syn._g(1);
        setShape(osc, sg, L.shape, t);
        osc.frequency.value = syn.lfoHz(L);
        osc.connect(sg); syn.lfoDC[i].connect(sg); sg.connect(rec.depth); osc.start(t);
        this.ext.push([syn.lfoDC[i], sg]);
        if (this.endTime < Infinity) osc.stop(this.endTime);
        rec.osc = osc; rec.sg = sg;
      } else {
        syn.lfoOut[i].connect(rec.depth);
        this.ext.push([syn.lfoOut[i], rec.depth]);
      }
      this.lfo[i] = rec;
      this.lfoRoute(i, t, fresh);
    }
    dropLfo(i, t) {
      const rec = this.lfo[i];
      if (!rec) return;
      try { rec.depth.disconnect(); } catch (e) { /* */ }
      if (rec.osc) {
        try { rec.osc.stop(t); } catch (e) { /* */ }
        try { this.syn.lfoDC[i].disconnect(rec.sg); } catch (e) { /* */ }
        this.ext = this.ext.filter(([, b]) => b !== rec.sg);
      } else { try { this.syn.lfoOut[i].disconnect(rec.depth); } catch (e) { /* */ } }
      this.lfo[i] = null;
    }
    lfoRoute(i, t, fresh) {
      const rec = this.lfo[i], L = this.syn.patch['lfo' + (i + 1)];
      try { rec.depth.disconnect(); } catch (e) { /* */ }
      rec.dest = L.dest;
      const target = this.lfoTarget(L.dest);
      if (target) rec.depth.connect(target);
      const amt = this.lfoAmt(L), gp = rec.depth.gain;
      if (fresh) {
        gp.cancelScheduledValues(t);
        if (L.fade > 0) { gp.setValueAtTime(0, t); gp.linearRampToValueAtTime(amt, t + L.fade); }
        else gp.setValueAtTime(amt, t);
      } else { hold(gp, t); gp.setTargetAtTime(amt, t, .012); }
      this.updTrem(t, fresh);
    }
    lfoTarget(d) {
      switch (d) {
        case 'cutoff': return this.cutSum;
        case 'pitch': return this.pitchSum;
        case 'amp': return this.trem.gain;
        case 'pan': return this.pan.pan;
        case 'fm': return this.groups.fm ? this.groups.fm.out.gain : null;
      }
      return null;
    }
    lfoAmt(L) {
      const d = L.depth;
      switch (L.dest) {
        case 'cutoff': return d * RANGE.lfoCut;
        case 'pitch': return d * d * RANGE.lfoPitch;
        case 'amp': return d / 2;
        case 'pan': return d;
        case 'fm': return this.groups.fm ? d * 4 * this.groups.fm.fB : 0;
      }
      return 0;
    }
    updTrem(t, init) {
      let a = 0;
      for (let i = 0; i < 2; i++) { const L = this.syn.patch['lfo' + (i + 1)]; if (L.dest === 'amp') a += L.depth / 2; }
      setp(this.trem.gain, 1 - Math.min(1, a), t, init);
    }
    updLfo(i, key) {
      const t = this.ctx.currentTime, rec = this.lfo[i], L = this.syn.patch['lfo' + (i + 1)];
      if (!rec) return;
      if (key === 'retrig') return this.setupLfo(i, t, false);
      if (key === 'dest') return this.lfoRoute(i, t, false);
      if (rec.osc) { rec.osc.frequency.setTargetAtTime(this.syn.lfoHz(L), t, .01); setShape(rec.osc, rec.sg, L.shape, t); }
      if (key === 'depth') { hold(rec.depth.gain, t); rec.depth.gain.setTargetAtTime(this.lfoAmt(L), t, .012); this.updTrem(t, false); }
    }
  }

  // ================================================================== 合成器
  class Synth {
    constructor(ctx, opt = {}) {
      this.ctx = ctx;
      this.offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
      this.patch = TS.makePatch(opt.patch);
      this.bpm = opt.bpm || 120;
      this.voices = []; this.held = []; this.mono = null; this.sustain = false; this.tapVoice = null;
      this._g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
      const t = ctx.currentTime;
      // 全局调制源
      this.bend = ctx.createConstantSource(); this.bend.offset.value = 0; this.bend.start();
      this.wheel = ctx.createConstantSource(); this.wheel.offset.value = 0; this.wheel.start();
      this.lfoOsc = []; this.lfoOut = []; this.lfoClock = []; this.lfoDC = []; this.lfoLive = [[], []];
      this.beat0 = null;      // 试听乐句第 0 拍的音频时间；设了以后，跟拍子的 LFO 相位对齐到拍点
      for (let i = 0; i < 2; i++) {
        const s = this._g(1), dc = ctx.createConstantSource();
        dc.offset.value = 0; dc.connect(s); dc.start();
        this.lfoOut.push(s); this.lfoDC.push(dc); this.lfoClock.push({ t, ph: 0, hz: 1 });
        this.lfoOsc.push(this._lfoOsc(i, 1, t));
      }
      this.voiceBus = this._g(0);
      this._buildFx(opt.destination || ctx.destination);
      if (!this.offline) {
        const an = () => { const a = ctx.createAnalyser(); a.fftSize = 4096; a.smoothingTimeConstant = .75; return a; };
        this.taps = { osc: an(), filt: an(), amp: an(), out: an() };
        this.safe.connect(this.taps.out);
      }
      this.applyAll(true);
    }

    _buildFx(dest) {
      const ctx = this.ctx, g = this._g;
      // 失真（并联干湿，湿路：推子 → tanh 削波 → 去直流 → 音色低通）
      this.dDry = g(1); this.dPre = g(1); this.dWet = g(0); this.dOut = g(1);
      this.dShape = ctx.createWaveShaper(); this.dShape.oversample = '4x';
      this.dHp = ctx.createBiquadFilter(); this.dHp.type = 'highpass'; this.dHp.frequency.value = 25; this.dHp.Q.value = -3;
      this.dTone = ctx.createBiquadFilter(); this.dTone.type = 'lowpass'; this.dTone.Q.value = -3;
      this.voiceBus.connect(this.dDry); this.dDry.connect(this.dOut);
      this.voiceBus.connect(this.dPre); this.dPre.connect(this.dShape); this.dShape.connect(this.dHp);
      this.dHp.connect(this.dTone); this.dTone.connect(this.dWet); this.dWet.connect(this.dOut);
      // 合唱（Juno 那种：左右两条 BBD 式短延迟，被同一个三角 LFO 反相调制）
      this.cDry = g(1); this.cWet = g(0); this.cOut = g(1);
      const sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2);
      this.cL = ctx.createDelay(.05); this.cR = ctx.createDelay(.05);
      this.cL.delayTime.value = this.cR.delayTime.value = .0038;
      this.cLfo = ctx.createOscillator(); this.cLfo.type = 'triangle'; this.cLfo.start();
      this.cDL = g(0); this.cDR = g(0);
      this.cLfo.connect(this.cDL); this.cLfo.connect(this.cDR);
      this.cDL.connect(this.cL.delayTime); this.cDR.connect(this.cR.delayTime);
      this.dOut.connect(this.cDry); this.cDry.connect(this.cOut);
      this.dOut.connect(sp); sp.connect(this.cL, 0); sp.connect(this.cR, 1);
      this.cL.connect(mg, 0, 0); this.cR.connect(mg, 0, 1); mg.connect(this.cWet); this.cWet.connect(this.cOut);
      // 乒乓延迟：输入并成单声道 → 左 → 右 → 回授（每圈再暗一点）
      this.yOut = g(1); this.cOut.connect(this.yOut);
      this.ySend = g(0); this.ySend.channelCount = 1; this.ySend.channelCountMode = 'explicit';
      this.yIn = g(1);
      this.yTone = ctx.createBiquadFilter(); this.yTone.type = 'lowpass'; this.yTone.Q.value = -3;
      this.yHp = ctx.createBiquadFilter(); this.yHp.type = 'highpass'; this.yHp.frequency.value = 160; this.yHp.Q.value = -3;
      this.y1 = ctx.createDelay(4); this.y2 = ctx.createDelay(4); this.yFb = g(0);
      const ym = ctx.createChannelMerger(2);
      this.cOut.connect(this.ySend); this.ySend.connect(this.yIn);
      this.yIn.connect(this.yTone); this.yTone.connect(this.yHp); this.yHp.connect(this.y1);
      this.y1.connect(this.y2); this.y2.connect(this.yFb); this.yFb.connect(this.yIn);
      this.y1.connect(ym, 0, 0); this.y2.connect(ym, 0, 1); ym.connect(this.yOut);
      // 混响
      this.rOut = g(1); this.yOut.connect(this.rOut);
      this.rSend = g(0); this.rPre = ctx.createDelay(.2); this.rPre.delayTime.value = .02;
      this.conv = ctx.createConvolver();
      this.yOut.connect(this.rSend); this.rSend.connect(this.rPre); this.rPre.connect(this.conv); this.conv.connect(this.rOut);
      // 母线：粘合压缩 → 限幅 → 软削波
      this.glue = ctx.createDynamicsCompressor();
      this.glue.threshold.value = -16; this.glue.knee.value = 10; this.glue.ratio.value = 2.5;
      this.glue.attack.value = .012; this.glue.release.value = .22;
      this.lim = ctx.createDynamicsCompressor();
      this.lim.threshold.value = -2.5; this.lim.knee.value = 0; this.lim.ratio.value = 20;
      this.lim.attack.value = .001; this.lim.release.value = .1;
      this.safe = ctx.createWaveShaper(); this.safe.curve = safeCurve();
      this.rOut.connect(this.glue); this.glue.connect(this.lim); this.lim.connect(this.safe);
      this.output = g(1); this.safe.connect(this.output); this.output.connect(dest);
    }

    applyAll(init) {
      const t = this.ctx.currentTime;
      this._fx(null, init);
      this._lfoGlobal(0); this._lfoGlobal(1);
      setp(this.voiceBus.gain, this.patch.voice.level * LV, t, init, .02);
    }
    _fx(which, init) {
      const F = this.patch.fx, ctx = this.ctx, t = ctx.currentTime;
      const S = (p, v) => setp(p, v, t, init, .02);
      if (!which || which === 'dist') {
        const d = F.dist;
        if (this._dKey !== d.drive) { this.dShape.curve = distCurve(d.drive); this._dKey = d.drive; }
        S(this.dTone.frequency, 500 * Math.pow(32, d.tone));
        const comp = 1 / (1 + d.drive * 1.6);
        S(this.dWet.gain, d.on ? d.mix * comp : 0);
        S(this.dDry.gain, d.on ? 1 - d.mix : 1);
      }
      if (!which || which === 'chorus') {
        const c = F.chorus, dep = .0026 * c.depth;
        S(this.cLfo.frequency, c.rate); S(this.cDL.gain, dep); S(this.cDR.gain, -dep);
        S(this.cWet.gain, c.on ? c.mix * .85 : 0);
        S(this.cDry.gain, c.on ? 1 - c.mix * .3 : 1);
      }
      if (!which || which === 'delay') {
        const y = F.delay, sec = clamp(y.beats * 60 / this.bpm, .01, 3.9);
        const SD = p => (init ? p.setValueAtTime(sec, t) : p.setTargetAtTime(sec, t, .06));
        SD(this.y1.delayTime); SD(this.y2.delayTime);
        S(this.yFb.gain, y.fb * .9);
        S(this.yTone.frequency, 1200 * Math.pow(12, y.tone));
        S(this.ySend.gain, y.on ? y.mix : 0);
      }
      if (!which || which === 'reverb') {
        const r = F.reverb, key = r.size.toFixed(2) + '|' + r.damp.toFixed(2);
        if (this._irKey !== key) { this.conv.buffer = makeIR(ctx, r.size, r.damp); this._irKey = key; }
        S(this.rSend.gain, r.on ? r.mix * 1.3 : 0);
      }
    }
    lfoHz(L) { return L.sync ? this.bpm / 60 / L.beats : L.rate; }
    lfoPhase(i, t) { const c = this.lfoClock[i]; return (((c.ph + (t - c.t) * c.hz) % 1) + 1) % 1; }
    _lfoGlobal(i) {
      const L = this.patch['lfo' + (i + 1)], t = this.ctx.currentTime, hz = this.lfoHz(L), c = this.lfoClock[i];
      if (L.sync && this.beat0 != null) {
        if (c.b0 === this.beat0 && Math.abs(c.hz - hz) < 1e-9) { setShape(this.lfoOsc[i], this.lfoOut[i], L.shape, t, this.lfoDC[i]); return; }
        // 换一只新振荡器，从拍子网格上下一个整周期起振（相位 0 = 拍点），旧的同一刻停
        // 之前排好、还没响完的振荡器都在 ts 停（只往前提，不把已经定好的停止时间往后推）
        const per = 1 / hz, ts = this.beat0 + Math.ceil((t + .01 - this.beat0) / per) * per;
        for (const x of this.lfoLive[i]) if (x._stop > ts) { try { x.stop(ts); x._stop = ts; } catch (e) { /* 已停 */ } }
        const o = this._lfoOsc(i, hz, ts);
        setShape(o, this.lfoOut[i], L.shape, ts, this.lfoDC[i]);
        this.lfoOsc[i] = o;
        Object.assign(c, { t: ts, ph: 0, hz, b0: this.beat0 });
        return;
      }
      c.ph = this.lfoPhase(i, t); c.t = t; c.hz = hz; c.b0 = null;
      this.lfoOsc[i].frequency.setValueAtTime(hz, t);
      setShape(this.lfoOsc[i], this.lfoOut[i], L.shape, t, this.lfoDC[i]);
    }
    _lfoOsc(i, hz, ts) {
      const o = this.ctx.createOscillator();
      o.frequency.value = hz; o._stop = Infinity;
      o.connect(this.lfoOut[i]); o.start(ts);
      o.onended = () => { this.lfoLive[i] = this.lfoLive[i].filter(y => y !== o); try { o.disconnect(); } catch (e) { /* */ } };
      this.lfoLive[i].push(o);
      return o;
    }
    // 告诉合成器第 0 拍在什么时候（试听开始、改速度时调用）
    alignLfo(beat0) { this.beat0 = beat0; this._lfoGlobal(0); this._lfoGlobal(1); }

    // ---------------------------------------------------------- 演奏
    time(when) { const now = this.ctx.currentTime; return when == null ? now : Math.max(now, when); }
    prune(t) { this.voices = this.voices.filter(v => !v.disposed && v.endTime > t); }
    noteOn(note, vel = .8, when) {
      const t = this.time(when), P = this.patch;
      vel = clamp(vel, .05, 1);
      this.prune(t);
      if (P.voice.mode !== 'poly') return this.monoOn(note, vel, t);
      let v = this.voices.find(x => x.note === note && !x.released);
      if (v) { v.retrigger(note, vel, t, 0, true); return v; }
      if (P.voice.glide > 0) {        // 复音滑音：借用刚松开、音高最近的那个声部
        let best = null, bd = 1e9;
        for (const x of this.voices) if (x.released && !x.killed) { const d = Math.abs(x.pitchAt(t) - note); if (d < bd) { bd = d; best = x; } }
        if (best && bd <= 12) { best.retrigger(note, vel, t, P.voice.glide, true); return best; }
      }
      const live = this.voices.filter(x => !x.killed);
      if (live.length >= MAXV) {
        const rel = live.filter(x => x.released).sort((a, b) => a.relT - b.relT);
        (rel[0] || live.sort((a, b) => a.tOn - b.tOn)[0]).kill(t);
      }
      v = new Voice(this, note, vel, t);
      this.voices.push(v);
      return v;
    }
    noteOff(note, when) {
      const t = this.time(when);
      if (this.patch.voice.mode !== 'poly') return this.monoOff(note, t);
      for (const v of this.voices) if (v.note === note && !v.released) { if (this.sustain) v.sustained = true; else v.release(t); }
    }
    monoOn(note, vel, t) {
      const P = this.patch;
      this.held = this.held.filter(n => n !== note); this.held.push(note);
      const v = this.mono && !this.mono.killed && this.mono.endTime > t ? this.mono : null;
      if (v) {
        if (P.voice.mode === 'legato') {
          if (!v.released) v.retrigger(note, vel, t, P.voice.glide, false);   // 连奏：叠着按才滑、不重新起音
          else v.retrigger(note, vel, t, 0, true);
        } else v.retrigger(note, vel, t, P.voice.glide, true);
        return v;
      }
      for (const x of this.voices) x.kill(t);
      this.mono = new Voice(this, note, vel, t);
      this.voices.push(this.mono);
      return this.mono;
    }
    monoOff(note, t) {
      this.held = this.held.filter(n => n !== note);
      const v = this.mono;
      if (!v || v.released || v.note !== note) return;
      if (this.held.length) v.retrigger(this.held[this.held.length - 1], v.vel, t, this.patch.voice.glide, false);
      else if (this.sustain) v.sustained = true;
      else v.release(t);
    }
    setSustain(on, when) {
      const t = this.time(when);
      this.sustain = on;
      if (!on) for (const v of this.voices) if (v.sustained && !v.released) { v.sustained = false; if (!(this.mono === v && this.held.length)) v.release(t); }
    }
    allOff(when) { const t = this.time(when); this.held = []; for (const v of this.voices) { v.sustained = false; v.release(t); } }
    panic() { const t = this.ctx.currentTime; this.held = []; this.mono = null; for (const v of this.voices) v.kill(t); }
    setBend(semi) { this.bend.offset.setTargetAtTime(semi * 100, this.ctx.currentTime, .008); }
    setWheel(x) { this.wheel.offset.setTargetAtTime(x * RANGE.wheel, this.ctx.currentTime, .02); }
    setBpm(bpm) { this.bpm = bpm; this._fx('delay'); for (let i = 0; i < 2; i++) { const L = this.patch['lfo' + (i + 1)]; if (L.sync) { this._lfoGlobal(i); this.voices.forEach(v => v.updLfo(i, 'rate')); } } }

    // ---------------------------------------------------------- 改参数（按下的音也跟着变）
    set(path, value) {
      const prev = TS.getPath(this.patch, path);
      TS.setPath(this.patch, path, value);
      const [sec, key] = path.split('.');
      const t = this.ctx.currentTime, live = this.voices.filter(v => !v.killed && !v.disposed && v.endTime > t);
      switch (sec) {
        case 'oscA': case 'oscB': {
          const k = sec[3];
          if (key === 'on' || key === 'uni') live.forEach(v => v.rebuild(k));
          else live.forEach(v => v.updOsc(k));
          break;
        }
        case 'sub':
          if (key === 'level' && (prev > 0) !== (value > 0)) live.forEach(v => v.rebuild('sub'));
          else live.forEach(v => v.updSub());
          break;
        case 'noise':
          if (key === 'color' || (key === 'level' && (prev > 0) !== (value > 0))) live.forEach(v => v.rebuild('noise'));
          else live.forEach(v => v.updNoise());
          break;
        case 'fm': {
          const need = this.patch.fm.amt > 0 || this.patch.fm.env !== 0;
          live.forEach(v => (need !== !!v.groups.fm ? v.rebuild('fm') : v.updFM()));
          break;
        }
        case 'filter': live.forEach(v => v.updFilter(t, false)); break;
        case 'ampEnv': case 'modEnv':
          if (key === 's') live.forEach(v => v.updSustain(t));
          if (key === 'pitch') live.forEach(v => v.e2Pitch.gain.setTargetAtTime(value * 100, t, .01));
          break;
        case 'lfo1': case 'lfo2': {
          const i = +sec[3] - 1;
          if (key === 'rate' || key === 'sync' || key === 'beats' || key === 'shape') this._lfoGlobal(i);
          live.forEach(v => v.updLfo(i, key));
          break;
        }
        case 'voice':
          if (key === 'level') this.voiceBus.gain.setTargetAtTime(value * LV, t, .02);
          if (key === 'mode') { this.held = []; this.mono = null; for (const v of live) v.release(t); }
          break;
        case 'fx': this._fx(key); break;
      }
    }
    setPatch(p) { this.patch = TS.makePatch(p); this.panic(); this.applyAll(false); }

    // ---------------------------------------------------------- 示波器探头（界面每帧挑「正在响的最新那个音」接上）
    tapTo(v) {
      if (!this.taps || this.tapVoice === v) return;
      const T = this.taps, old = this.tapVoice;
      if (old && !old.disposed) {
        for (const [n, a] of [[old.mix, T.osc], [old.f2, T.filt], [old.pan, T.amp]]) { try { n.disconnect(a); } catch (e) { /* */ } }
        old.ext = old.ext.filter(([, b]) => b !== T.osc && b !== T.filt && b !== T.amp);
      }
      v.mix.connect(T.osc); v.f2.connect(T.filt); v.pan.connect(T.amp);
      v.ext.push([v.mix, T.osc], [v.f2, T.filt], [v.pan, T.amp]);
      this.tapVoice = v;
    }
    _ended(v) {
      this.voices = this.voices.filter(x => x !== v);
      if (this.tapVoice === v) this.tapVoice = null;
      if (this.mono === v) this.mono = null;
    }
  }
  TS.Synth = Synth;

  // ================================================================== 离线渲染 / WAV
  // events：[{ t 秒, d 秒, n MIDI, v 力度 }]
  TS.render = async function (patch, events, { bpm = 120, seconds = 4, sr = 48000 } = {}) {
    const off = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr);
    const s = new Synth(off, { patch, bpm });
    const acts = [];
    for (const e of events) { acts.push([e.t, 1, e]); acts.push([e.t + e.d, 0, e]); }
    acts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);     // 同一时刻先松再按，复音滑音才接得上
    for (const [t, on, e] of acts) (on ? s.noteOn(e.n, e.v, t) : s.noteOff(e.n, t));
    return off.startRendering();
  };
  TS.encodeWav = function (buf, bits = 24) {
    const ch = buf.numberOfChannels, sr = buf.sampleRate, len = buf.length, bps = bits / 8;
    const ab = new ArrayBuffer(44 + len * ch * bps), v = new DataView(ab);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + len * ch * bps, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * ch * bps, true); v.setUint16(32, ch * bps, true); v.setUint16(34, bits, true);
    str(36, 'data'); v.setUint32(40, len * ch * bps, true);
    const data = []; for (let c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    let o = 44;
    for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) {
      const s = clamp(data[c][i], -1, 1);
      if (bits === 16) { v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
      else { const x = Math.round(s < 0 ? s * 0x800000 : s * 0x7fffff); v.setUint8(o, x & 255); v.setUint8(o + 1, (x >> 8) & 255); v.setUint8(o + 2, (x >> 16) & 255); o += 3; }
    }
    return new Blob([ab], { type: 'audio/wav' });
  };
})(typeof window !== 'undefined' ? window : globalThis);
