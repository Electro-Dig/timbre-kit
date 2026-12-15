/* 音色包：选音色、出声、菜单栏、收 MIDI。
 * tools/build.mjs 把 engine.js（引擎）+ presets.js（音色表）+ 这个文件拼成根目录的 timbre-kit.js。
 * 拼好的文件里 window 是个空壳，引擎只挂在它上面，不会碰引用方页面的全局变量；要用真的 window 一律走 G。
 */
(function () {
  'use strict';
  const G = globalThis, D = G.document, TS = window.TS;
  if (G.Timbre && G.Timbre.version) return;              // 同一页引入两次，只算一次

  const clamp = TS.clamp;
  const KEY = 'timbre-kit';
  const store = (() => { try { return JSON.parse(G.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  const save = () => { try { G.localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* 存不了就算了 */ } };
  if (!Array.isArray(store.fav)) store.fav = [];

  // ================================================================ 音色表
  // 中文名 → 不变的英文 ID。新增预设时在这里补一行（漏了打包会报错）
  const IDS = {
    'ORBIT Pad': 'orbit-pad', '天光': 'skylight', '云层': 'clouds', '圣咏': 'choir', '雾中玻璃': 'misty-glass', '极光': 'aurora',
    '微光': 'shimmer', '深空': 'deep-space', '暖弦': 'warm-strings', '夜行': 'night-drive', '星河': 'starfield', '雨夜号角': 'rain-horn',
    '玻璃铺底': 'glass-pad',
    '呼麦': 'throat-singing', '颂钵': 'singing-bowl', '风箱琴': 'harmonium', '风弦': 'wind-harp', '磁带长音': 'tape-drone',
    '深海': 'deep-sea', '玻璃琴': 'glass-harp',
    '合成波拨弦': 'synthwave-pluck', '黑夜琶音': 'night-arp', '琉璃拨': 'glass-pluck',
    '合成波低音': 'synthwave-bass', '滚动低音': 'rolling-bass', '303 酸': 'acid-303', 'Reese 低音': 'reese-bass', '正弦低音': 'sine-bass', 'FM 低音': 'fm-bass',
    '80s 主音': 'lead-80s', '午夜主音': 'midnight-lead', '超级锯齿': 'supersaw', '口哨': 'whistle',
    'DX 电钢': 'dx-piano', '梦境电钢': 'dream-piano', '磁带琴': 'tape-piano', '水晶琴': 'crystal-piano', '月光琴': 'moonlight-piano',
    '80s 和弦': 'chord-80s', '80s 铜管': 'brass-80s', 'Dub 和弦': 'dub-chord', '风琴': 'organ',
    '钟': 'bell', '玻璃钟': 'glass-bell', '铜钵': 'bronze-bowl', '冰铃': 'ice-bell', '甘美兰': 'gamelan', '风铃': 'wind-chime', '音乐盒': 'music-box',
    '激光': 'laser', '合成底鼓': 'kick', '电子通鼓': 'tom', '80s 军鼓': 'snare-80s',
    '鸟鸣': 'bird', '猫叫': 'cat', '蛙鸣': 'frog', '水滴': 'water-drop', '海浪': 'ocean', '风声': 'wind', '蟋蟀': 'cricket', '鲸歌': 'whale',
  };
  const COLOR = { pad: '#3d9a62', drone: '#7a5ec4', pluck: '#18979f', bass: '#d1495b', lead: '#e2862a', keys: '#3a7cc3', bell: '#c2559c', fx: '#8a8376', nature: '#6f8f2e' };
  // 这个音色是在哪个音区调的（看 presets.js 里的 phrase），单位：八度
  const HOME = { arp: 1, bell: 1, melody: 1, chirp: 1, drops: 1, meow: 1, hold: -1, fifth: -1, drone: -1, whale: -1, croak: -1, tom: -1, bass8: -2, bass16: -2, bassLong: -2, subline: -2, funk: -2, acid: -2, kick: -2, cricket: 2 };
  // 在菜单里点一下时试听什么：铺底、键盘听和弦，延长音听五度，其余一个音
  const DEMO = { pad: [57, 60, 64, 71], keys: [57, 60, 64, 71], drone: [57, 64] };

  const LEVELS = __LEVELS__;                             // 每个音色的响度补偿（dB），tools/levels.html 量出来的

  const libs = [], byId = new Map();
  let cur = null, only = null, from = '';               // 当前音色 / 菜单只列哪些 / 上一个、下一个在哪个库里走

  function addLib(L) {
    const lib = { id: String(L.id || 'lib-' + (libs.length + 1)), name: String(L.name || L.id || '我的'), color: L.color || '#55504a', sounds: [] };
    for (const x of L.sounds || []) lib.sounds.push(makeSound(x, lib));
    const i = libs.findIndex(l => l.id === lib.id);
    if (i >= 0) libs[i] = lib; else libs.push(lib);      // 同一个 id 再加一次 = 换掉
    for (const s of lib.sounds) byId.set(s.id, s);
    return lib;
  }
  function makeSound(x, lib) {
    const patch = x.patch || (x.oscA ? x : null);        // 音色合成器网站导出的 .json 可以直接放进来
    const s = { lib, id: String(x.id || x.name), name: String(x.name || x.id), tip: x.tip || '', demo: x.demo || DEMO[lib.id] || [57], oct: x.octave || 0, trim: x.trim || 0 };
    if (patch) {
      const p = TS.makePatch(patch), e = p.ampEnv;
      s.patch = patch; s.env = e;
      if (x.octave == null) s.oct = (HOME[p.phrase] || 0) + (p.phraseOct || 0);
      s.hold = x.hold != null ? !!x.hold : e.s > .05;    // 不按住也会自己响完的 = 点一下型
      s.sec = e.s <= .3 ? clamp(e.a + e.d, .3, 8) : e.a < .05 ? .6 : e.a * 1.2 + 1;
    } else if (x.url) {
      Object.assign(s, { url: x.url, root: toNote(x.note == null ? 60 : x.note), loop: !!x.loop, hold: !!x.loop, sec: x.loop ? 2 : null });
    } else if (typeof x.on === 'function') {
      Object.assign(s, { on: x.on, offFn: x.off, hold: typeof x.off === 'function', sec: typeof x.off === 'function' ? 1 : null });
    } else throw new Error(`音色「${s.name}」缺少 patch、url 或 on，三样要有一样`);
    return s;
  }
  for (const c of TS.CATS) {
    addLib({ id: c.id, name: c.name, color: COLOR[c.id], sounds: TS.PRESETS.filter(p => p.cat === c.id).map(p => ({ id: IDS[p.name], name: p.name, tip: p.tip, patch: p, trim: LEVELS[IDS[p.name]] })) });
  }

  const info = s => s && { id: s.id, name: s.name, lib: s.lib.id, libName: s.lib.name, color: s.lib.color, hold: s.hold, sec: s.sec, octave: s.oct, tip: s.tip };
  function find(x) {
    if (x && typeof x === 'object') x = x.id;
    const k = String(x).trim(), s = byId.get(k) || byId.get(k.toLowerCase().replace(/[\s_]+/g, '-'));
    if (s) return s;
    const all = [...byId.values()], hit = all.find(y => y.name === k) || all.find(y => y.name.toLowerCase() === k.toLowerCase());
    if (hit) return hit;
    const near = all.filter(y => y.id.includes(k.toLowerCase()) || y.name.includes(k)).map(y => y.id).slice(0, 5);
    throw new Error(`没有音色「${k}」。${near.length ? '是不是：' + near.join('、') : '全部 ID 见 Timbre.list()'}`);
  }

  // 60、'C4'、'F#3'、'Bb2' 都行
  function toNote(n) {
    if (typeof n === 'number' && isFinite(n)) return n;
    const m = /^\s*([A-Ga-g])([#♯b♭]?)(-?\d)\s*$/.exec(String(n));
    if (m) return { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0) + (+m[3] + 1) * 12;
    if (String(n).trim() !== '' && isFinite(+n)) return +n;
    throw new Error(`看不懂音高「${n}」：用 MIDI 编号（60 = 中央 C）或 'C4' 这种写法`);
  }
  const toVel = v => { v = +v; return !(v > 0) ? .8 : clamp(v > 1 ? v / 127 : v, .05, 1); };   // 0–1 或 MIDI 的 1–127

  // ================================================================ 声音出口
  let ctx = null, own = true, bus = null, vol = null, bpm = 120, volume = store.vol >= 0 && store.vol <= 1 ? store.vol : .8, autoOctave = true;
  let locked = false;
  const wait = [], fns = new Set();
  const emit = e => { for (const f of fns) { try { f(e); } catch (err) { console.error(err); } } };

  // 几个音色的尾音叠在一起可能超过满刻度：0.9 以下不动，往上软着陆。不用压缩器，免得多几毫秒延迟
  function softCurve() {
    const n = 4096, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < .9 ? a : .9 + .1 * Math.tanh((a - .9) / .1)); }
    return c;
  }
  function boot(c, dest) {
    if (ctx) return;
    own = !c;
    ctx = c || new (G.AudioContext || G.webkitAudioContext)({ latencyHint: 'interactive' });
    bus = ctx.createGain(); vol = ctx.createGain(); vol.gain.value = volume;
    const half = ctx.createGain(); half.gain.value = .5;
    const soft = ctx.createWaveShaper(); soft.curve = softCurve();
    bus.connect(vol); vol.connect(half); half.connect(soft); soft.connect(dest || ctx.destination);
    ctx.addEventListener('statechange', onState);
  }
  function onState() {
    if (!ctx || ctx.state !== 'running') return;
    const now = performance.now();
    for (const [t, fn] of wait.splice(0)) if (now - t < 600) fn();      // 太久以前的触发不补，免得一开声全部一起响
    if (locked) { locked = false; paint(); }
  }
  // 浏览器规定：页面被点过一次以后才能出声。没开的时候先记下来，一开就补上刚才那一下
  function ready(fn) {
    boot();
    if (ctx.state === 'running') return fn();
    wait.push([performance.now(), fn]);
    if (wait.length > 32) wait.shift();
    ctx.resume().catch(() => {});
    setTimeout(() => { if (ctx.state !== 'running' && !locked) { locked = true; paint(); } }, 350);
  }
  function unlock() {
    boot();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (cur) player(cur);                                // 第一次点页面时先把当前音色建好
  }
  if (D) for (const e of ['pointerdown', 'touchend', 'click', 'keydown']) G.addEventListener(e, () => { if (!ctx || ctx.state !== 'running') unlock(); }, { capture: true, passive: true });

  // ================================================================ 三种音色：合成的、录音、引用方自己的代码
  // 浏览器的压缩器刚建好的头 0.2 秒会把声音压低（最多 8 dB），第一下就软了。
  // 所以总备着一台热好的空合成器，要用时换上音色直接响；来不及热的就把第一下往后挪一点。
  const WARM = .22;
  let spare = null;
  function rig() {
    const out = ctx.createGain(), s = new TS.Synth(ctx, { bpm, destination: out });
    out.connect(bus);
    try { s.safe.disconnect(s.taps.out); } catch (e) { /* 示波器探头用不上 */ }
    return { s, out, warm: ctx.currentTime + WARM };
  }
  function takeRig(patch) {
    const c = ctx, r = spare && ctx.currentTime >= spare.warm ? spare : rig();
    if (r === spare) spare = null;
    r.out.connect(bus);
    r.s.bpm = bpm; r.s.patch = TS.makePatch(patch); r.s.applyAll(true);
    setTimeout(() => {
      if (ctx !== c || spare) return;
      const x = spare = rig();
      setTimeout(() => { if (spare === x) x.out.disconnect(); }, 600);   // 热好就摘下来，不占处理器
    }, 350);
    return r;
  }
  function synthVoice(snd) {
    const { s, out, warm } = takeRig(snd.patch), at = t => Math.max(t == null ? 0 : t, ctx.currentTime, warm);
    return {
      out,
      on: (n, v, t) => s.noteOn(n, v, at(t)), off: (n, t) => s.noteOff(n, at(t)), panic: () => s.panic(),
      busy: () => s.voices.length > 0, bpm: b => s.setBpm(b),
      dispose() {
        s.panic();
        for (const x of [s.bend, s.wheel, s.cLfo, ...s.lfoDC, ...s.lfoLive.flat()]) { try { x.stop(); } catch (e) { /* 已停 */ } }
        s.safe.disconnect(); s.output.disconnect(); s.yFb.disconnect();
      },
    };
  }
  const files = new Map();
  function sampleVoice(snd, out) {
    const live = new Map();
    let buf = null;
    if (!files.has(snd.url)) files.set(snd.url, G.fetch(snd.url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }));
    files.get(snd.url).then(a => ctx.decodeAudioData(a.slice(0))).then(b => { buf = b; }, e => console.warn(`录音「${snd.name}」读不到：${snd.url}`, e));
    const off = (n, t = ctx.currentTime) => {
      const x = live.get(n);
      if (!x) return;
      live.delete(n); x.g.gain.cancelScheduledValues(t); x.g.gain.setTargetAtTime(0, t, .06); try { x.src.stop(t + .5); } catch (e) { /* 已停 */ }
    };
    return {
      on(n, v, t = ctx.currentTime) {
        if (!buf) return;
        off(n, t);
        const src = ctx.createBufferSource(), g = ctx.createGain(), x = { src, g };
        src.buffer = buf; src.loop = snd.loop; src.playbackRate.value = Math.pow(2, (n - snd.root) / 12);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004);
        src.connect(g); g.connect(out); src.start(t); live.set(n, x);
        src.onended = () => { g.disconnect(); if (live.get(n) === x) live.delete(n); };
      },
      off, panic: () => { for (const n of [...live.keys()]) off(n); }, busy: () => live.size > 0, bpm() {}, dispose() { for (const n of [...live.keys()]) off(n); },
    };
  }
  function codeVoice(snd) {
    const down = new Set(), off = (n, t) => { down.delete(n); if (snd.offFn) snd.offFn(n, t); };
    return { on: (n, v, t) => { down.add(n); snd.on(n, v, t); }, off, panic: () => [...down].forEach(n => off(n)), busy: () => false, bpm() {}, dispose() {} };
  }

  // 用到哪个音色才建哪个；换走以后等尾音响完再拆（代码里用 sound 指名要的一直留着）。
  // 一台合成器空转也要占一个核的 5% 左右，所以响完就从总线上摘下来，下次触发再接回去；连着换音色时，只让上一个把尾音响完，再早的快速收掉
  const pool = new Map(), TAILS = 1, MAX = 12;
  function player(snd) {
    let p = pool.get(snd);
    if (!p) {
      let out = null, v;
      if (snd.patch) { v = synthVoice(snd); out = v.out; } else { out = ctx.createGain(); out.connect(bus); v = snd.url ? sampleVoice(snd, out) : codeVoice(snd); }
      out.gain.value = Math.pow(10, snd.trim / 20);
      p = { snd, out, cnt: new Map(), idle: 0, used: 0, keep: false, asleep: false, v };
      pool.set(snd, p);
      const old = [...pool.values()].filter(x => x !== p && x.snd !== cur && !x.cnt.size).sort((x, y) => x.used - y.used), tails = old.filter(x => !x.keep);
      for (const x of tails.slice(0, Math.max(0, tails.length - TAILS))) drop(x, .08);
      if (pool.size > MAX && old.length && pool.has(old[0].snd)) drop(old[0], .08);
    }
    p.used = performance.now();
    return p;
  }
  function drop(p, fade = .03) {
    pool.delete(p.snd);
    p.out.gain.setTargetAtTime(0, ctx.currentTime, fade);
    setTimeout(() => { p.v.dispose(); p.out.disconnect(); }, fade * 6000 + 50);
  }
  const wake = p => { p.idle = 0; if (p.asleep) { p.asleep = false; p.out.connect(bus); } };
  const tick = setInterval(() => {
    if (!ctx) return;
    for (const p of [...pool.values()]) {
      if (p.cnt.size || p.v.busy() || performance.now() < p.used) { p.idle = 0; continue; }
      if (++p.idle < 4 || p.asleep) continue;            // 声部都停了以后再等 15 秒左右，混响和回声也响完了
      if (p.snd === cur || p.keep) { p.asleep = true; p.out.disconnect(); } else drop(p);
    }
  }, 5000);
  if (tick && tick.unref) tick.unref();

  // 同一个音被几处同时按着：最后一处松开才停
  function pOn(p, n, v) { wake(p); p.cnt.set(n, (p.cnt.get(n) || 0) + 1); p.v.on(n, v); }
  function pOff(p, n) {
    if (pool.get(p.snd) !== p) return;                   // 已经拆掉了
    const c = (p.cnt.get(n) || 0) - 1;
    p.used = performance.now();
    if (c > 0) p.cnt.set(n, c); else if (p.cnt.delete(n)) p.v.off(n);
  }
  const fit = (w, snd) => clamp(w + (autoOctave ? 12 * snd.oct : 0), 0, 127);
  function hit(snd, w, vel, sec) {                       // 响一下：到时间自己松开
    const p = player(snd), n = fit(w, snd);
    pOn(p, n, vel);
    const s = sec != null ? sec : snd.sec;
    const end = () => pOff(p, n);
    if (s == null) { setTimeout(end, 50); return { end }; }
    const t = setTimeout(end, s * 1000);
    return { end() { clearTimeout(t); end(); } };
  }

  // ================================================================ 演奏
  const held = new Map();                                // 「指定音色:音」→ 正按着的
  const hkey = (w, snd) => (snd ? snd.id : '') + ':' + w;
  const each = (note, fn) => { for (const x of Array.isArray(note) ? note : [note]) fn(toNote(x)); };
  const optVel = v => (v && typeof v === 'object' ? v : { vel: v });

  function play(note, o) {
    o = optVel(o);
    const snd = o.sound ? find(o.sound) : null, vel = toVel(o.vel);
    each(note == null ? 60 : note, w => {
      ready(() => {
        const s = snd || cur;
        if (snd) player(snd).keep = true;
        if (o.at == null) { hit(s, w, vel, o.sec); return; }
        const p = player(s), n = fit(w, s), t = Math.max(o.at, ctx.currentTime), d = o.sec != null ? o.sec : s.sec;   // 排在以后的某一刻，用音频时钟，准
        wake(p); p.v.on(n, vel, t); if (d != null) p.v.off(n, t + d);
        p.used = performance.now() + (t - ctx.currentTime) * 1000;
      });
      emit({ type: 'on', note: w, vel, sound: info(snd || cur), once: true });
    });
  }
  function start(h) {
    const q = h.q = (h.q || 0) + 1;
    ready(() => {
      const list = held.get(h.k);
      if (q !== h.q || !list || !list.includes(h)) return;   // 声音打开之前已经松手，或者又换了音色
      const s = h.s = h.snd || cur;
      if (h.snd) player(s).keep = true;
      if (!s.hold) { hit(s, h.w, h.vel); return; }       // 点一下型：松不松手都让它自己响完
      h.p = player(s); h.n = fit(h.w, s); pOn(h.p, h.n, h.vel);
    });
  }
  function on(note, v) {
    const o = optVel(v), snd = o.sound ? find(o.sound) : null, vel = toVel(o.vel);
    each(note == null ? 60 : note, w => {
      const k = hkey(w, snd), h = { k, w, vel, snd, s: null, p: null, n: 0, q: 0 };
      if (!held.has(k)) held.set(k, []);
      held.get(k).push(h);
      start(h);
      emit({ type: 'on', note: w, vel, sound: info(snd || cur), once: false });
    });
  }
  function off(note, o) {
    const snd = o && o.sound ? find(o.sound) : null;
    each(note == null ? 60 : note, w => {
      const k = hkey(w, snd), list = held.get(k);
      if (!list) return;
      const h = list.shift();
      if (!list.length) held.delete(k);
      if (h.p) pOff(h.p, h.n);
      emit({ type: 'off', note: w, sound: info(snd || cur) });
    });
  }
  function stop() {
    held.clear(); wait.length = 0; aud = null; clearTimeout(audT);
    const keep = [...pool.values()].filter(p => p.keep).map(p => p.snd);
    for (const p of [...pool.values()]) { p.cnt.clear(); p.v.panic(); drop(p, .1); }     // 混响和回声也一起收掉
    if (ctx) { player(cur); for (const s of keep) player(s).keep = true; }
    emit({ type: 'stop' });
  }

  // 换音色：之前的尾音自然收完；正按着的音换成新音色接着响。
  // 拧旋钮那样一路飞快地换，中间的只换名字不出声，停下来才真的换过去，免得一路建一路拆卡住
  let swapAt = -1e9, swapT = 0;
  function settle() {
    if (!ctx) return;
    player(cur);                                         // 先建好，等会儿触发时不用等
    for (const list of held.values()) for (const h of list) if (!h.snd && h.s !== cur) { if (h.p) { pOff(h.p, h.n); h.p = null; } start(h); }
  }
  function use(x, where, byDefault) {
    const s = find(x);
    from = where || (from === 'fav' && store.fav.includes(s.id) ? 'fav' : s.lib.id);
    if (!byDefault) { store.sound = s.id; save(); }
    if (s === cur) { paint(); return info(s); }
    cur = s;
    const now = performance.now(), fast = now - swapAt < 250;
    swapAt = now; clearTimeout(swapT);
    if (fast) swapT = setTimeout(settle, 140); else settle();
    paint();
    emit({ type: 'use', sound: info(s) });
    return info(s);
  }
  const shown = s => !only || only.has(s.id) || only.has(s.lib.id);
  function view() {                                      // 菜单里要列的库
    return [{ id: 'fav', name: '常用', color: '', sounds: store.fav.map(id => byId.get(id)).filter(s => s && shown(s)) },
      ...libs.map(l => ({ id: l.id, name: l.name, color: l.color, sounds: l.sounds.filter(shown) })).filter(l => l.sounds.length)];
  }
  function next(step = 1) {
    const v = view(), l = v.find(y => y.id === from && y.sounds.includes(cur)) || v.find(y => y.id === cur.lib.id) || v[1];
    if (!l) return info(cur);
    const i = l.sounds.indexOf(cur);
    return use(l.sounds[(i + step + l.sounds.length * 99) % l.sounds.length].id, l.id);
  }
  let aud = null, audAt = -1e9, audT = 0;
  function audition() {                                  // 试听当前音色；连着点时上一下先收掉，点得飞快时只响最后一个
    const now = performance.now(), fast = now - audAt < 250;
    audAt = now; clearTimeout(audT);
    if (aud) aud.forEach(x => x.end());
    aud = null;
    const go = () => ready(() => { aud = cur.demo.map(w => hit(cur, toNote(w), cur.demo.length > 1 ? .7 : .85)); });
    if (fast) audT = setTimeout(go, 140); else go();
  }

  // ================================================================ MIDI 输入
  let midiAcc = null, midiOn = false, midiWord = '', midiMap = null;
  const midiDown = new Map();                            // 设备、通道、音符 → 按下时实际弹了什么
  const midiPorts = () => (midiAcc ? [...midiAcc.inputs.values()].filter(p => p.state !== 'disconnected' && (!midiWord || (p.name || '').toLowerCase().includes(midiWord))) : []);
  function midiBind() {
    if (!midiAcc) return;
    const ok = new Set(midiOn ? midiPorts() : []);
    for (const p of midiAcc.inputs.values()) p.onmidimessage = ok.has(p) ? midiMsg : null;
    paint();
  }
  function midiMsg(e) {
    const [st, note, v] = e.data, kind = st & 0xf0, channel = (st & 15) + 1, port = (e.target && e.target.name) || '';
    if (kind === 0xb0 && (note === 120 || note === 123)) { midiDown.clear(); stop(); return; }
    if (kind !== 0x90 && kind !== 0x80) return;
    const down = kind === 0x90 && v > 0, k = port + '|' + channel + '|' + note;   // 力度 0 的「按下」就是松开
    let to = note;
    if (midiMap) { try { to = midiMap({ note, vel: v / 127, on: down, channel, port }); } catch (err) { console.error(err); to = null; } }
    const was = midiDown.get(k);
    if (was != null) { midiDown.delete(k); off(was); }                            // 松开的永远是按下时弹的那个，不管换算结果变没变
    if (down && to != null && to !== false) { midiDown.set(k, to); on(to, v / 127); }
  }
  async function midi(x = true) {
    if (typeof x === 'string') x = { port: x };
    if (typeof x === 'function') x = { map: x };
    if (x && typeof x === 'object') { if (x.port != null) midiWord = String(x.port).toLowerCase(); if (x.map !== undefined) midiMap = x.map; x = true; }
    if (!x) { midiOn = false; store.midi = false; save(); for (const n of midiDown.values()) off(n); midiDown.clear(); midiBind(); return []; }
    if (!G.navigator || !G.navigator.requestMIDIAccess) throw new Error('这个浏览器不支持网页收 MIDI，换电脑或安卓上的 Chrome / Edge');
    midiAcc = midiAcc || await G.navigator.requestMIDIAccess();
    midiAcc.onstatechange = midiBind;
    midiOn = true; store.midi = true; save(); midiBind();
    return midiPorts().map(p => p.name);
  }

  // ================================================================ 菜单栏（放在 Shadow DOM 里，和引用方页面的样式互不影响）
  const svg = (d, s = 1.6) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="${s}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    prev: svg('<path d="M12 5l-5 5 5 5"/>', 1.8), next: svg('<path d="M8 5l5 5-5 5"/>', 1.8),
    vol: svg('<path d="M3.5 8v4h2.6L10 15V5L6.1 8zM13 7.6a3.6 3.6 0 010 4.8M15.2 5.4a6.6 6.6 0 010 9.2"/>'),
    mute: svg('<path d="M3.5 8v4h2.6L10 15V5L6.1 8zM13.2 8l3.6 4M16.8 8l-3.6 4"/>'),
    midi: svg('<path d="M7 3v4M13 3v4M5 7h10v3a5 5 0 01-10 0zM10 15v3"/>'),
    fold: svg('<path d="M5 12l5-5 5 5"/>', 1.8),
    note: svg('<path d="M8 14.5V4.5l7-1.5v10M8 14.5a2 2 0 11-4 0 2 2 0 014 0zM15 13a2 2 0 11-4 0 2 2 0 014 0z"/>'),
    star: '<svg viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5L10 14.2l-4.5 2.4.9-5L2.8 8.1l5-.7z"/></svg>',
  };
  const CSS = `
:host{all:initial;display:block;position:fixed;left:0;right:0;top:0;z-index:2147483000;--bg:#fffdf9;--ink:#1d1c1a;--sub:#6b655b;--line:#e3dccf;--soft:#f3eee4;--shadow:0 10px 30px rgba(60,45,20,.16)}
:host(.dark){--bg:#1c1c1e;--ink:#f4f2ed;--sub:#a19c92;--line:#37373b;--soft:#2b2b2f;--shadow:0 10px 30px rgba(0,0,0,.5)}
:host(.in){position:relative;z-index:20}
:host(.folded){left:auto;right:8px;top:8px}
:host(.folded) .bar,:host(.folded) .pop,:host(:not(.folded)) .mini{display:none}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
button{all:unset;box-sizing:border-box;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation}
button:focus-visible,input:focus-visible{outline:2px solid var(--ink);outline-offset:-2px}
svg{display:block;width:20px;height:20px}
.bar{display:flex;align-items:center;gap:4px;height:46px;padding:0 6px;background:var(--bg);color:var(--ink);border-bottom:1px solid var(--line);font:14px/1 system-ui,-apple-system,"PingFang SC","Microsoft YaHei UI","Microsoft YaHei",sans-serif}
:host(.in) .bar{border:1px solid var(--line);border-radius:12px}
.libs{display:flex;gap:2px;flex:1 1 0;min-width:0;overflow-x:auto;scrollbar-width:none}
.libs::-webkit-scrollbar{display:none}
.libs button{flex:none;position:relative;height:34px;padding:0 12px;border-radius:8px;line-height:34px;white-space:nowrap}
.libs button:hover{background:var(--soft)}
.libs [data-lib=fav]{width:36px;padding:0;display:grid;place-items:center}
.libs [data-lib=fav] svg{width:17px;height:17px;fill:none}
.libs [data-lib=fav].cur svg{fill:currentColor}
.libs [data-lib=fav].cur::after{left:9px;right:9px}
.pop p{display:flex;align-items:center;gap:5px;margin:0;padding:10px 12px;color:var(--sub);white-space:nowrap}
.pop p svg{width:16px;height:16px;fill:none}
.libs button.cur::after{content:"";position:absolute;left:12px;right:12px;bottom:3px;height:3px;border-radius:2px;background:var(--c,var(--ink))}
.libs button[aria-expanded=true]{background:var(--ink);color:var(--bg)}
.now{display:flex;align-items:center;flex:none}
.i{width:34px;height:34px;display:grid;place-items:center;border-radius:8px;color:var(--sub);position:relative}
.i:hover{background:var(--soft);color:var(--ink)}
.i.lit{color:var(--ink)}
.i.lit::after{content:"";position:absolute;right:6px;top:6px;width:7px;height:7px;border-radius:50%;background:#2f9e5b;border:1.5px solid var(--bg)}
.i.none::after{background:#d58a1c}
.name{display:flex;align-items:center;justify-content:center;gap:8px;height:34px;width:148px;padding:0 8px;border-radius:8px;font-weight:600}
.name:hover{background:var(--soft)}
.name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.4}
.name.locked{background:#d1495b;color:#fff}
.env{width:40px;height:16px;flex:none}
.env path{fill:var(--c,var(--ink))}
.vol{display:flex;align-items:center;color:var(--sub)}
.vol input{width:84px;margin:0 6px 0 0;accent-color:var(--ink);cursor:pointer}
.pop{position:absolute;display:grid;grid-auto-flow:column;gap:0 4px;max-width:calc(100% - 12px);padding:6px;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow);font:14px/1.2 system-ui,-apple-system,"PingFang SC","Microsoft YaHei UI","Microsoft YaHei",sans-serif}
.pop[hidden]{display:none}
.row{display:flex;align-items:center;min-width:0;height:38px;border-radius:8px}
.row:hover{background:var(--soft)}
.row.cur{background:color-mix(in srgb,var(--c,var(--ink)) 18%,var(--bg));font-weight:600}
.pick{display:flex;align-items:center;gap:10px;flex:1;min-width:0;height:100%;padding-left:10px}
.pick span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:5.5em;line-height:1.4}
.star{width:32px;height:38px;flex:none;display:grid;place-items:center;color:var(--sub);opacity:0}
.star svg{width:17px;height:17px;fill:none}
.star.on svg{fill:currentColor}
.star.on{color:#d58a1c}
.row:hover .star,.star.on,.star:focus-visible{opacity:1}
@media (hover:none){.star{opacity:1}}
.mini{width:40px;height:40px;display:grid;place-items:center;border-radius:50%;background:var(--bg);color:var(--ink);border:1px solid var(--line);box-shadow:0 3px 12px rgba(0,0,0,.14)}
:host(.slim) .vol input{display:none}
:host(.slim) .name{width:auto;max-width:112px}
:host(.slim) .name .env{display:none}
:host(.slim) .bar{gap:0;padding:0 2px}
:host(.slim) .libs button{padding:0 9px}
:host(.slim) .libs [data-lib=fav]{padding:0}
:host(.narrow) .bar{flex-wrap:wrap;align-content:center;height:84px}
:host(.narrow) .libs{order:1;flex:1 0 100%}
:host(.narrow) .libs button{padding:0 8px}
:host(.narrow) .libs [data-lib=fav]{width:32px;padding:0}
:host(.narrow) .now{flex:1;min-width:0}
:host(.narrow) .name{flex:1;max-width:none}
:host(.narrow) .name .env{display:block}
:host(.narrow) .pop{left:6px!important;right:6px}
:host(.narrow) .row .env{width:30px}
:host(.narrow) .pick{gap:8px;padding-left:8px}
`;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // 音量包络的小图：起音快慢、能不能一直按着、余音长短，一眼能看出来。横轴开平方，短音和长音都放得下
  function envIcon(s) {
    const e = s.env;
    if (!e) return '<svg class="env" viewBox="0 0 40 16"><path d="M2 7h36v2H2z"/></svg>';
    const T = 9, X = t => 40 * Math.sqrt(Math.min(t, T) / T), gate = s.hold ? e.a + Math.max(.6, e.d * .6) : 1e9;
    const at = t => (t < e.a ? t / e.a : e.s + (1 - e.s) * Math.exp(-(t - e.a) / Math.max(.01, e.d / 4)));
    const val = t => (t <= gate ? at(t) : at(gate) * Math.exp(-(t - gate) / Math.max(.02, e.r / 4.5)));
    let d = 'M0 15';
    for (let i = 0; i <= 80; i++) { const x = i / 2, t = T * (x / 40) * (x / 40); d += `L${x} ${(15 - 13.5 * val(t)).toFixed(1)}`; }
    const p = X(e.a); if (e.a < .02) d = d.replace('M0 15', `M0 15L0 1.5L${Math.max(.6, p).toFixed(1)} 1.5`);
    return `<svg class="env" viewBox="0 0 40 16"><path d="${d}L40 15z"/></svg>`;
  }

  let ui = null;
  const paint = () => { if (ui) ui.paint(); };
  function menu(o) {
    if (!D) return null;
    o = o || {};
    if (o.nodeType === 1) o = { at: o };
    if (!D.body) { D.addEventListener('DOMContentLoaded', () => menu(o), { once: true }); return null; }
    if (o.only) only = new Set([].concat(o.only).map(String));
    const mine = byId.get(store.sound);
    if (o.sound && !(mine && shown(mine))) use(o.sound, '', true);        // 这台机器上还没选过才用它
    if (!shown(cur)) { const v = view(); if (v[1]) use(v[1].sounds[0].id, '', true); }
    if (!ui) ui = buildMenu(o);
    ui.paint();
    if (store.midi && o.midi !== false) midi().catch(() => {});
    return ui.host;
  }
  function buildMenu(o) {
    const host = D.createElement('timbre-menu'), root = host.attachShadow({ mode: 'open' });
    const inEl = o.at && o.at.nodeType === 1 ? o.at : typeof o.at === 'string' && o.at !== 'top' && o.at !== 'float' ? D.querySelector(o.at) : null;
    host.classList.toggle('dark', !!o.dark); host.classList.toggle('in', !!inEl);
    root.innerHTML = `<style>${CSS}</style>
<div class="bar"><div class="libs" role="menubar" aria-label="音色库"></div>
<div class="now"><button class="i" data-do="prev" title="上一个" aria-label="上一个音色">${ICON.prev}</button><button class="name" data-do="try" title="试听"></button><button class="i" data-do="next" title="下一个" aria-label="下一个音色">${ICON.next}</button></div>
<div class="vol"><button class="i" data-do="mute" title="静音" aria-label="静音"></button><input type="range" min="0" max="1" step="0.01" aria-label="音量"></div>
<button class="i" data-do="midi" aria-label="收 MIDI"></button><button class="i" data-do="fold" title="收起" aria-label="收起菜单栏">${ICON.fold}</button></div>
<div class="pop" role="menu" hidden></div><button class="mini" data-do="fold" title="选音色" aria-label="展开菜单栏">${ICON.note}</button>`;
    const $ = q => root.querySelector(q), libsEl = $('.libs'), pop = $('.pop'), name = $('.name'), range = $('input'), mB = $('[data-do=midi]'), vB = $('[data-do=mute]');
    let open = '', slid = '', lastVol = volume || .8;   // slid：鼠标滑过去自动展开的那个库，接着点它一下不算关

    (inEl || D.body).prepend(host);
    const html = D.documentElement, pad0 = html.style.paddingTop, box0 = html.style.boxSizing, push = !inEl && o.at !== 'float';
    let cut = [];
    // 正常页面整体往下让一条。本来正好一屏高的（100vh）也收短一条，不然会多出滚动条
    const room = on => {
      for (const [el, k, v] of cut.splice(0)) el.style[k] = v;
      html.style.paddingTop = pad0; html.style.boxSizing = box0;
      if (!on) return;
      const H = G.innerHeight, full = v => Math.abs(parseFloat(v) - H) < 1.5;
      for (const el of [D.body, ...D.body.children]) {
        const c = G.getComputedStyle(el);
        if (el === host || c.position === 'fixed' || c.position === 'absolute') continue;
        for (const k of ['minHeight', 'height']) if (full(c[k])) cut.push([el, k, el.style[k]]);
      }
      const h = (host.classList.contains('narrow') ? 84 : 46) + 'px';
      for (const [el, k] of cut) el.style[k] = `calc(100dvh - ${h})`;
      html.style.paddingTop = h; html.style.boxSizing = 'border-box';
    };
    const slim = () => {
      if (host.classList.contains('folded')) return;
      const w = host.clientWidth, was = host.classList.contains('narrow');
      host.classList.toggle('slim', w < 760); host.classList.toggle('narrow', w < 560);
      if (push && was !== w < 560) room(true);
    };
    const fold = f => {
      store.fold = f; save(); open = '';
      host.classList.toggle('folded', f && !inEl);
      slim();
      if (push) room(!f);
    };
    if (inEl) $('[data-do=fold]').style.display = 'none';
    if (o.midi === false) mB.style.display = 'none';
    fold(!inEl && !!store.fold);

    if (G.ResizeObserver) new ResizeObserver(() => { slim(); place(); }).observe(inEl ? host : D.documentElement);

    function place() {
      if (!open) return;
      const b = libsEl.querySelector(`[data-lib="${G.CSS.escape(open)}"]`);
      if (!b) return;
      const hr = host.getBoundingClientRect(), br = b.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
      pop.style.left = clamp(br.left - hr.left, 6, Math.max(6, hr.width - w - 6)) + 'px';
      const up = hr.bottom + h + 8 > G.innerHeight && hr.top > h + 8;    // 菜单栏放在页面下面时往上展开
      pop.style.top = up ? 'auto' : 'calc(100% + 4px)'; pop.style.bottom = up ? 'calc(100% + 4px)' : 'auto';
    }
    function paintAll() {
      slim();
      const v = view(), keep = libsEl.scrollLeft, L = v.find(l => l.id === open);
      if (!L) open = '';
      const fc = root.activeElement, fk = fc && (fc.dataset.lib ? `[data-lib="${G.CSS.escape(fc.dataset.lib)}"]` : fc.dataset.id ? `.pick[data-id="${G.CSS.escape(fc.dataset.id)}"]` : fc.dataset.star ? `[data-star="${G.CSS.escape(fc.dataset.star)}"]` : '');
      const inList = v.some(l => l.id === from && l.sounds.includes(cur)) ? from : cur.lib.id;
      libsEl.innerHTML = v.map(l => `<button role="menuitem" aria-haspopup="true" aria-expanded="${l.id === open}" data-lib="${esc(l.id)}"${l.id === inList ? ' class="cur"' : ''} style="--c:${esc(l.color || cur.lib.color)}"${l.id === 'fav' ? ` title="常用" aria-label="常用">${ICON.star}` : `>${esc(l.name)}`}</button>`).join('');
      libsEl.scrollLeft = keep;
      pop.hidden = !L;
      if (L) {
        if (!L.sounds.length) { pop.style.gridTemplateRows = ''; pop.innerHTML = `<p>点音色右边的 ${ICON.star} 放到这里</p>`; }
        else {
        const narrow = host.classList.contains('narrow'), rows = narrow ? Math.ceil(L.sounds.length / 2) : Math.min(7, L.sounds.length);
        pop.style.gridTemplateRows = `repeat(${rows}, 38px)`;
        pop.style.gridAutoColumns = narrow ? 'minmax(0,1fr)' : 'auto';
        pop.innerHTML = L.sounds.map(s => `<div class="row${s === cur ? ' cur' : ''}" style="--c:${esc(s.lib.color)}"><button class="pick" role="menuitemradio" aria-checked="${s === cur}" data-id="${esc(s.id)}" title="${esc(s.tip)}">${envIcon(s)}<span>${esc(s.name)}</span></button><button class="star${store.fav.includes(s.id) ? ' on' : ''}" data-star="${esc(s.id)}" title="${store.fav.includes(s.id) ? '从常用里拿掉' : '放进常用'}" aria-label="常用">${ICON.star}</button></div>`).join('');
        }
        place();
      }
      name.classList.toggle('locked', locked);
      name.style.setProperty('--c', cur.lib.color);
      name.innerHTML = locked ? '<span>点一下开声音</span>' : `${envIcon(cur)}<span>${esc(cur.name)}</span>`;
      range.value = volume; vB.innerHTML = volume > 0 ? ICON.vol : ICON.mute;
      mB.innerHTML = ICON.midi;
      const ports = midiOn ? midiPorts() : [];
      mB.className = 'i' + (midiOn ? ' lit' : '') + (midiOn && !ports.length ? ' none' : '');
      mB.title = !midiOn ? '收 MIDI' : ports.length ? '正在收：' + ports.map(p => p.name).join('、') : '没有找到 MIDI 设备';
      if (fk) { const b = $(fk); if (b) b.focus({ preventScroll: true }); }
    }
    const toggle = id => { open = open === id && slid !== id ? '' : id; slid = ''; paintAll(); };

    root.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (e.detail && root.activeElement) root.activeElement.blur();       // 鼠标、手指点的：焦点还给页面，页面自己的按键马上能用
      const d = b.dataset;
      if (d.lib) return toggle(d.lib);
      if (d.id) { const busy = held.size > 0; use(d.id, open); if (!busy) audition(); return; }
      if (d.star) {
        const i = store.fav.indexOf(d.star);
        if (i >= 0) store.fav.splice(i, 1); else store.fav.push(d.star);
        save(); paintAll(); return;
      }
      switch (d.do) {
        case 'prev': case 'next': next(d.do === 'next' ? 1 : -1); if (!held.size) audition(); break;
        case 'try': audition(); break;
        case 'mute': if (volume > 0) { lastVol = volume; api.volume = 0; } else api.volume = lastVol; break;
        case 'midi': midi(!midiOn).catch(err => { mB.title = err.message; console.warn(err); }); break;
        case 'fold': fold(!host.classList.contains('folded')); paintAll(); break;
      }
    });
    range.addEventListener('input', () => { api.volume = +range.value; });
    range.addEventListener('pointerup', () => range.blur());
    // 已经展开一个库时，鼠标移到旁边的库直接切过去，和普通菜单栏一样
    libsEl.addEventListener('pointermove', e => { const b = e.target.closest('[data-lib]'); if (open && b && e.pointerType === 'mouse' && (e.movementX || e.movementY) && b.dataset.lib !== open) { toggle(b.dataset.lib); slid = open; } });
    libsEl.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) libsEl.scrollLeft += e.deltaY; }, { passive: true });
    root.addEventListener('keydown', e => {
      const f = root.activeElement;
      if (e.key === 'Escape' && open) { const id = open; open = ''; paintAll(); libsEl.querySelector(`[data-lib="${G.CSS.escape(id)}"]`)?.focus(); return; }
      if (!f || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) || f === range) return;
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
      if (f.dataset.lib) {
        e.preventDefault();
        if (e.key === 'ArrowDown') { if (!open) toggle(f.dataset.lib); pop.querySelector('.pick')?.focus(); return; }
        const bs = [...libsEl.children], b = bs[(bs.indexOf(f) + step + bs.length) % bs.length];
        b.focus(); if (open) toggle(b.dataset.lib);
      } else if (f.classList.contains('pick')) {
        e.preventDefault();
        const ps = [...pop.querySelectorAll('.pick')]; ps[(ps.indexOf(f) + step + ps.length) % ps.length].focus();
      }
    });
    D.addEventListener('pointerdown', e => { if (open && !e.composedPath().includes(host)) { open = ''; paintAll(); } }, true);
    D.addEventListener('keydown', e => { if (open && e.key === 'Escape' && !e.composedPath().includes(host)) { open = ''; paintAll(); } }, true);
    // 在菜单栏上的点击、菜单自己要用的键不传给页面，免得同时触发页面自己的动作；别的键照样传
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend']) host.addEventListener(t, e => e.stopPropagation(), { passive: true });
    for (const t of ['keydown', 'keyup']) host.addEventListener(t, e => { if (/^(Arrow|Enter$|Escape$|Tab$| $)/.test(e.key)) e.stopPropagation(); });
    return { host, paint: paintAll };
  }

  // ================================================================ 对外的接口
  const api = {
    version: '0.1.0',
    menu, play, on, off, stop, use: x => use(x), next, audition, midi,
    list: () => libs.flatMap(l => l.sounds).map(info),
    add(lib) {
      const l = addLib(lib), was = l.sounds.find(s => s.id === store.sound || s.id === cur.id);
      if (was && was !== cur) use(was.id, '', true);     // 上次选的就是这个库里的
      paint();
      return l.sounds.map(info);
    },
    listen(fn) { fns.add(fn); return () => fns.delete(fn); },
    unlock,
    init({ context, destination } = {}) {                // 页面已经有 AudioContext 时，让音色包用它
      for (const p of pool.values()) { try { p.v.dispose(); } catch (e) { /* */ } }
      pool.clear(); held.clear(); wait.length = 0; spare = null;
      if (ctx) { ctx.removeEventListener('statechange', onState); if (own) ctx.close().catch(() => {}); ctx = null; }
      boot(context, destination);
    },
    get current() { return info(cur); },
    get context() { boot(); return ctx; },
    get output() { boot(); return bus; },
    get now() { boot(); return ctx.currentTime; },
    get volume() { return volume; },
    set volume(v) { volume = clamp(+v || 0, 0, 1); store.vol = volume; save(); if (vol) vol.gain.setTargetAtTime(volume, ctx.currentTime, .02); paint(); },
    get bpm() { return bpm; },
    set bpm(b) { bpm = clamp(+b || 120, 20, 300); for (const p of pool.values()) p.v.bpm(bpm); },
    get autoOctave() { return autoOctave; },
    set autoOctave(b) { autoOctave = !!b; },
  };
  cur = byId.get(store.sound) || byId.get('glass-pluck');
  from = cur.lib.id;
  G.Timbre = api;
})();
