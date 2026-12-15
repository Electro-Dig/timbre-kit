/*! Timbre Kit 0.1.0 | MIT | https://github.com/Electro-Dig/timbre-kit

# Timbre Kit 音色包 0.1.0

给 AI 和开发者看的接入说明。要用到的都在这一页，不需要读源码。仓库：https://github.com/Electro-Dig/timbre-kit

`timbre-kit.js` 一个文件，里面有 61 个合成音色和一条选音色的菜单栏。在浏览器里用，没有依赖，不用构建。

分工：你的代码只管「什么时候响、响哪个音」，用哪个音色由人在菜单栏里选。

## 接入

1. 引入：`<script src="https://electro-dig.github.io/timbre-kit/timbre-kit.js"></script>`。是普通脚本，不要加 `type="module"`，双击打开的本地网页也能用。要断网也能响，或者现场网络不稳（工作坊、展台），就把这个文件下载到网页旁边，写成 `src="timbre-kit.js"`。
2. 调一次 `Timbre.menu()`，页面最上面出现菜单栏。
3. 要出声的地方：有按下和松开的，调 `Timbre.on(音高)` 和 `Timbre.off(音高)`；只有「触发」没有「松开」的，调 `Timbre.play(音高)`。

完整例子，六个触发点：

```html
<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>六个触发点</title>
<style>
  body { margin: 0; background: #f2ede4; }
  main { display: flex; gap: 12px; padding: 24px; }
  main button { flex: 1; height: 220px; border: 0; border-radius: 16px; background: #fffdf9; font-size: 24px; touch-action: none; }
  main button.on { background: #1d1c1a; color: #fff; }
</style>
</head>
<body>
<main></main>
<script src="https://electro-dig.github.io/timbre-kit/timbre-kit.js"></script>
<script>
  Timbre.menu({ sound: 'glass-pluck' });

  const notes = [57, 60, 62, 64, 67, 69];   // 音高给 57–72；这几个音怎么一起按都和谐
  const pads = notes.map((note, i) => {
    const b = document.createElement('button');
    b.textContent = i + 1;
    document.querySelector('main').append(b);
    return b;
  });

  // 传感器、串口、手势识别都调这两个函数：i 是第几个触发点。画面要跟着音色变颜色，用 Timbre.current.color
  function press(i) { pads[i].classList.add('on'); Timbre.on(notes[i]); }
  function release(i) { pads[i].classList.remove('on'); Timbre.off(notes[i]); }

  pads.forEach((b, i) => {
    let down = false;
    b.onpointerdown = () => { down = true; press(i); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = () => { if (down) { down = false; release(i); } };
  });
</script>
</body>
</html>
```

## 盒子用 MIDI 发消息时

`Timbre.midi()` 会直接收，不用自己写 Web MIDI。盒子发来的音符号常常不是想要的音，用 `map` 换算。盒子每发来一次按下或松开，`map` 就被调一次，拿到这几样：

- `note`：盒子发来的音符号
- `on`：按下是 `true`，松开是 `false`（有的盒子用力度 0 的「按下」表示松开，这里已经算成 `false`）
- `vel`：力度，0–1；`channel`：通道，1–16；`port`：设备名

返回一个音高，包就替你按下、松开这个音，不要再自己调 `Timbre.on`；返回 `null` 就不响。灯、画面、实体按钮也写在这里。接着上面的例子：

```js
Timbre.midi({ port: 'Aladdin', map({ note, vel, on, channel }) {
  if (note === 70) { if (on) Timbre.next(); return null; }           // 70 号是实体按钮：换下一个音色
  const i = note - 60;                                               // 60、61、62… 是第 1、2、3… 个传感器
  if (!(i in notes)) return null;
  pads[i].classList.toggle('on', on);
  return notes[i];
} });
```

`port` 写设备名里的几个字就行，不分大小写；不写就是所有设备都收。浏览器会问一次要不要允许 MIDI，要点允许。设备后插上也能自动接上。菜单栏右边的插头图标是它的开关。如果你坚持自己处理 MIDI，写 `Timbre.menu({ midi: false })` 把插头去掉，免得一个音响两遍。

## 接口

凡是写音色的地方，ID 和中文名都行。

| 写法 | 作用 |
| --- | --- |
| `Timbre.menu({ sound, at, only, dark, midi })` | 放菜单栏，参数都可以不写。`sound`：第一次打开时用哪个音色，之后记住人选的。`at: 'float'`：浮在页面上面，不把内容往下推，画布用 `innerHeight` 铺满整屏的要写这个；也可以传一个元素，菜单栏就放进去。不写 `at`，就占住页面最上面一条（46 像素，手机上 84），内容自动往下让。`only: ['bell', 'glass-pluck']`：只列这几个库或音色，`next()` 也只在它们里面转。`dark: true`：深色 |
| `Timbre.on(note, { vel, sound })`、`Timbre.off(note, { sound })` | 按下、松开。`vel` 力度 0–1。按着的时候换了音色不用处理，声音会自己接过去，照样 `off` 就行 |
| `Timbre.play(note, { vel, sec, sound, at })` | 响一下，到时间自己松开。`sec` 是按住几秒，一般不用写，每个音色会用自己合适的长度；`at` 排在以后的某一刻，写 `Timbre.now + 秒数`，适合写音序器 |
| `sound` 参数 | 只在某个触发点要固定用一个音色、不跟菜单走时才写。`on` 写了，`off` 也要写同一个 |
| `Timbre.use(sound)` | 用代码换音色 |
| `Timbre.next()`、`Timbre.next(-1)` | 换成下一个、上一个，适合接实体按钮。在当前这个库里转圈；人在菜单栏里点了 ★ 收藏、又是从 ★ 里选的，就只在收藏的几个里转 |
| `Timbre.current` | 现在的音色，一开始就有值：`{ id, name, lib, libName, color, hold, sec, tip }`。`color` 是这个库的颜色，写成 `'#3d9a62'` 这样；`hold` 是 `true` 就是「按」，`false` 就是「点」；`sec` 是响一下大约几秒 |
| `Timbre.list()` | 全部音色，每个都是上面这种对象 |
| `Timbre.stop()` | 全部停下 |
| `Timbre.volume = 0.8` | 总音量 0–1 |
| `Timbre.bpm = 120` | 速度，音色自带的延迟回声和跟拍起伏会跟着走 |
| `Timbre.listen(fn)` | 换音色、按下、松开时通知 `fn({ type, sound, note, vel })`，`type` 是 `'use'`、`'on'`、`'off'`、`'stop'`，适合让画面跟着走；收到 `'use'` 时 `Timbre.current` 已经是新的音色 |
| `Timbre.context`、`Timbre.output` | 包用的 AudioContext 和总音量之前的 AudioNode。接 AnalyserNode 可以画波形；自己的声音也接到 `Timbre.output`，总音量才管得到 |
| `Timbre.init({ context, destination })` | 页面里已经有自己的 AudioContext 时，先调这个 |
| `Timbre.midi(...)`、`Timbre.add(...)` | 收 MIDI、加自己的音色库，各有一节说明 |

`note` 写 MIDI 编号或 `'C4'`，60 就是 C4；写成数组就是和弦，例如 `Timbre.play([57, 60, 64])`。

## 要注意的

- **第一次出声前，页面要被人点过一下或按过一个键**，这是浏览器的规定，点哪里都行。没人点的展台，用 `chrome.exe --autoplay-policy=no-user-gesture-required` 启动 Chrome。
- **音高都按 57–72 给**，不用管现在是低音还是钟，每个音色会自己挪到合适的八度。要严格按原来的音高出声，写 `Timbre.autoOctave = false`。
- **拿不准用哪几个音**，就用 57 60 62 64 67 69 72（A 小调五声），一起按也和谐。位置、距离这种连续的量，也从这几个音里挑，不要按比例直接算成音高，不然会落到不和谐的音上：`const scale = [57, 60, 62, 64, 67, 69, 72]; const note = scale[Math.min(6, Math.floor(p * 7))];`，`p` 是 0–1。
- 音色分两种，清单里标了。「点」：触发一下自己响完，松不松手都一样。「按」：按多久响多久。两种都可以成对调 `on` 和 `off`，不用分开写。
- 不要自己再写振荡器、滤波器、混响；各个音色的响度已经拉平，换音色不用调音量。
- 上面的网址一直是最新版。想固定在现在这一版，用 `https://cdn.jsdelivr.net/gh/Electro-Dig/timbre-kit@v0.1.0/timbre-kit.js`。

## 加自己的音色库

```js
Timbre.add({ id: 'mine', name: '我的', sounds: [
  { id: 'door', name: '门铃', url: 'door.wav', note: 60 },      // 录音，note 是录音本来的音高；加 loop: true 就能一直按着
  { id: 'soft', name: '自己调的', patch: presetJson },           // 在 https://timbre-synth-lab.netlify.app 调好，点「下载预设 .json」得到的内容
  { id: 'old', name: '原来的声音', on(note, vel) { }, off(note) { } },   // 页面里已有的发声代码，note 就是你传给 Timbre.on 的音高
] });
```

会出现在菜单栏里，写在 `Timbre.menu()` 前面后面都行。录音要通过网址读取，双击打开的本地网页读不了旁边的录音文件。

## 音色清单

格式：`ID` 名字（点 / 按）。写了起音秒数的，触发以后要过这么久才到最响，不适合要马上有反应的地方；没写的一碰就响。

**铺底**（库 ID `pad`）：`orbit-pad` ORBIT Pad（按，起音 0.6 秒），`skylight` 天光（按，起音 1.8 秒），`clouds` 云层（按，起音 2.2 秒），`choir` 圣咏（按，起音 0.9 秒），`misty-glass` 雾中玻璃（按，起音 1.4 秒），`aurora` 极光（按，起音 1.2 秒），`shimmer` 微光（按，起音 2.4 秒），`deep-space` 深空（按，起音 2.5 秒），`warm-strings` 暖弦（按，起音 0.5 秒），`night-drive` 夜行（按），`starfield` 星河（按，起音 0.9 秒），`rain-horn` 雨夜号角（按，起音 0.3 秒），`glass-pad` 玻璃铺底（按，起音 1.2 秒）。

**延长音**（库 ID `drone`）：`throat-singing` 呼麦（按，起音 1.2 秒），`singing-bowl` 颂钵（按，起音 2.5 秒），`harmonium` 风箱琴（按，起音 0.7 秒），`wind-harp` 风弦（按，起音 2 秒），`tape-drone` 磁带长音（按，起音 1.5 秒），`deep-sea` 深海（按，起音 3 秒），`glass-harp` 玻璃琴（按，起音 0.9 秒）。

**拨弦**（库 ID `pluck`）：`synthwave-pluck` 合成波拨弦（点），`night-arp` 黑夜琶音（按），`glass-pluck` 琉璃拨（点）。

**低音**（库 ID `bass`）：`synthwave-bass` 合成波低音（按），`rolling-bass` 滚动低音（按），`acid-303` 303 酸（按），`reese-bass` Reese 低音（按），`sine-bass` 正弦低音（按），`fm-bass` FM 低音（按）。

**主音**（库 ID `lead`）：`lead-80s` 80s 主音（按），`midnight-lead` 午夜主音（按），`supersaw` 超级锯齿（按），`whistle` 口哨（按）。

**键盘**（库 ID `keys`）：`dx-piano` DX 电钢（点），`dream-piano` 梦境电钢（点），`tape-piano` 磁带琴（按），`crystal-piano` 水晶琴（点），`moonlight-piano` 月光琴（按），`chord-80s` 80s 和弦（按），`brass-80s` 80s 铜管（按），`dub-chord` Dub 和弦（点），`organ` 风琴（按）。

**钟铃**（库 ID `bell`）：`bell` 钟（点），`glass-bell` 玻璃钟（点），`bronze-bowl` 铜钵（点），`ice-bell` 冰铃（点），`gamelan` 甘美兰（点），`wind-chime` 风铃（点），`music-box` 音乐盒（点）。

**效果**（库 ID `fx`）：`laser` 激光（点），`kick` 合成底鼓（点），`tom` 电子通鼓（点），`snare-80s` 80s 军鼓（点）。

**自然**（库 ID `nature`）：`bird` 鸟鸣（按），`cat` 猫叫（按），`frog` 蛙鸣（按），`water-drop` 水滴（点），`ocean` 海浪（按，起音 2 秒），`wind` 风声（按，起音 1.5 秒），`cricket` 蟋蟀（按），`whale` 鲸歌（按，起音 0.3 秒）。
*/
(function () {
var window = {};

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

/* 音色表，和音色合成器网站 https://timbre-synth-lab.netlify.app 的预设是同一份。
 * 只写和 TS.INIT 不同的地方。phrase = 网站上的试听乐句，这个包用它判断音色在哪个音区；phraseOct = 乐句整体移几个八度。
 * tip = 配方说明（Timbre.current.tip）；sw = 网站上归进「合成波」筛选。
 * 按分类顺序排，菜单栏里也是这个顺序。voice.level 是网站按整段乐句校的响度，这个包另外用 levels.json 按单个音再拉平。
 */
(function (root) {
  'use strict';
  const TS = root.TS;

  TS.CATS = [
    { id: 'pad', name: '铺底' }, { id: 'drone', name: '延长音' }, { id: 'pluck', name: '拨弦' }, { id: 'bass', name: '低音' },
    { id: 'lead', name: '主音' }, { id: 'keys', name: '键盘' }, { id: 'bell', name: '钟铃' }, { id: 'fx', name: '效果' },
    { id: 'nature', name: '自然' },
  ];
  const H16 = a => { const h = a.slice(0, 16); while (h.length < 16) h.push(0); return h; };

  TS.PRESETS = [
    // ================================================================ 铺底
    {
      name: 'ORBIT Pad', cat: 'pad', phrase: 'pad', sw: 1,
      tip: '两只锯齿 ±8 音分 + 次低正弦，24 dB 低通压在 800 Hz，LFO 按八度扫截止',
      oscA: { wave: 'saw', uni: 2, det: .16, spread: .55, level: .8 },
      sub: { wave: 'sine', oct: -1, level: .14 },
      filter: { type: 'lp24', cutoff: 800, res: .19, env: 0, key: 0 },
      ampEnv: { a: .6, d: .5, s: 1, r: 1 },
      lfo1: { shape: 'sine', rate: 1, dest: 'cutoff', depth: .375 },
      voice: { mode: 'poly', glide: .12, vel: .2, level: .38 },
      fx: { reverb: { on: true, size: 3.4, damp: .55, mix: .34 } },
    },
    {
      name: '天光', cat: 'pad', phrase: 'pad', phraseOct: 1,
      tip: '五只三角波齐奏 + 高八度锯齿当亮边，一点粉噪当空气；起音 1.8 秒，混响 7 秒',
      oscA: { wave: 'tri', uni: 5, det: .14, spread: .9, level: .85 },
      oscB: { on: true, wave: 'saw', oct: 1, fine: 6, level: .22 },
      noise: { color: 'pink', level: .05 },
      filter: { type: 'lp12', cutoff: 2600, res: .08, env: 0, key: .4 },
      ampEnv: { a: 1.8, d: 2, s: .9, r: 3.5 },
      lfo1: { shape: 'sine', rate: .11, dest: 'cutoff', depth: .12 },
      lfo2: { shape: 'sine', rate: .07, dest: 'pan', depth: .2, retrig: false },
      voice: { vel: .2, level: 0.29, drift: .25 },
      fx: { chorus: { on: true, rate: .4, depth: .6, mix: .45 }, delay: { on: true, beats: 1.5, fb: .45, mix: .16, tone: .45 }, reverb: { on: true, size: 7, damp: .35, mix: .5 } },
    },
    {
      name: '云层', cat: 'pad', phrase: 'pad',
      tip: '五只锯齿 + 高八度一只；调制包络起音 4 秒，按住时滤波被慢慢推开，越按越亮',
      oscA: { wave: 'saw', uni: 5, det: .2, spread: 1, level: .8 },
      oscB: { on: true, wave: 'saw', oct: 1, fine: -5, level: .28 },
      sub: { wave: 'sine', oct: -1, level: .12 },
      filter: { type: 'lp24', cutoff: 420, res: .15, env: .32, key: .3 },
      ampEnv: { a: 2.2, d: 2, s: 1, r: 3.2 },
      modEnv: { a: 4, d: 3, s: .7, r: 3 },
      lfo1: { shape: 'tri', rate: .09, dest: 'cutoff', depth: .08 },
      voice: { vel: .2, level: 0.38, drift: .35 },
      fx: { chorus: { on: true, rate: .3, depth: .5, mix: .35 }, reverb: { on: true, size: 6, damp: .45, mix: .45 } },
    },
    {
      name: '圣咏', cat: 'pad', phrase: 'pad',
      tip: '锯齿 + 脉冲过高共振 12 dB 低通，峰压在 1.1 kHz 附近像「啊」的共振峰；揉音晚一点进来，合唱拉宽',
      oscA: { wave: 'saw', uni: 3, det: .12, spread: .8, level: .8 },
      oscB: { on: true, wave: 'pulse', pw: .3, fine: 7, level: .3 },
      noise: { color: 'pink', level: .08 },
      filter: { type: 'lp12', cutoff: 1100, res: .55, env: 0, key: .15 },
      ampEnv: { a: .9, d: 1.5, s: .9, r: 2.2 },
      lfo1: { shape: 'sine', rate: .23, dest: 'cutoff', depth: .05 },
      lfo2: { shape: 'sine', rate: 5.2, dest: 'pitch', depth: .07, fade: 1.4, retrig: true },
      voice: { vel: .25, level: 0.32, drift: .4 },
      fx: { chorus: { on: true, rate: .7, depth: .65, mix: .55 }, reverb: { on: true, size: 5.5, damp: .4, mix: .45 } },
    },
    {
      name: '雾中玻璃', cat: 'pad', phrase: 'pad', phraseOct: 1,
      tip: '泛音拉杆只留 1、3、5、8、12、16 次，空心的玻璃感；附点八分延迟 + 8 秒混响当雾',
      oscA: { wave: 'harm', harm: H16([1, 0, .45, 0, .3, 0, 0, .35, 0, 0, 0, .22, 0, 0, 0, .12]), uni: 2, det: .08, spread: .7, level: .8 },
      filter: { type: 'lp12', cutoff: 5200, res: .05, key: .2 },
      ampEnv: { a: 1.4, d: 2, s: .85, r: 4 },
      lfo1: { shape: 'sine', rate: .17, dest: 'cutoff', depth: .2 },
      lfo2: { shape: 'tri', rate: .12, dest: 'pan', depth: .4, retrig: true },
      voice: { vel: .2, level: 0.29, drift: .2 },
      fx: { chorus: { on: true, rate: .35, depth: .7, mix: .5 }, delay: { on: true, beats: .75, fb: .55, mix: .22, tone: .35 }, reverb: { on: true, size: 8, damp: .3, mix: .55 } },
    },
    {
      name: '极光', cat: 'pad', phrase: 'pad',
      tip: '四只锯齿 + 高共振低通，12 秒一圈的 LFO 推着截止在泛音里慢慢扫，像光带在飘',
      oscA: { wave: 'saw', uni: 4, det: .18, spread: .9, level: .8 },
      oscB: { on: true, wave: 'saw', oct: -1, fine: 4, level: .3 },
      filter: { type: 'lp24', cutoff: 700, res: .55, env: 0, key: .3 },
      ampEnv: { a: 1.2, d: 1, s: 1, r: 3 },
      lfo1: { shape: 'tri', rate: .085, dest: 'cutoff', depth: .38 },
      voice: { vel: .2, level: 0.3, drift: .3 },
      fx: { chorus: { on: true, rate: .5, depth: .45, mix: .35 }, delay: { on: true, beats: 1.5, fb: .5, mix: .18, tone: .4 }, reverb: { on: true, size: 6.5, damp: .4, mix: .48 } },
    },
    {
      name: '微光', cat: 'pad', phrase: 'pad',
      tip: '泛音只留八度和五度（2、3、4、6、8 次），像混响里往上长的闪光；起音 2.4 秒，混响 9 秒',
      oscA: { wave: 'harm', harm: H16([1, .7, .35, .5, 0, .25, 0, .3, 0, 0, 0, .14, 0, 0, 0, .1]), uni: 3, det: .1, spread: 1, level: .8 },
      filter: { type: 'lp12', cutoff: 1800, res: .1, env: .25, key: .3 },
      ampEnv: { a: 2.4, d: 3, s: .9, r: 5 },
      modEnv: { a: 3.5, d: 4, s: .6, r: 4 },
      lfo1: { shape: 'sine', rate: .14, dest: 'cutoff', depth: .1 },
      voice: { vel: .2, level: 0.32, drift: .2 },
      fx: { chorus: { on: true, rate: .3, depth: .55, mix: .4 }, delay: { on: true, beats: 2, fb: .55, mix: .2, tone: .55 }, reverb: { on: true, size: 9, damp: .25, mix: .58 } },
    },
    {
      name: '深空', cat: 'pad', phrase: 'pad', phraseOct: -1,
      tip: '锯齿 + 次低压在 300 Hz 附近，粉噪过同一个低通当远处的轰鸣；低一个八度弹，9 秒暗混响',
      oscA: { wave: 'saw', uni: 3, det: .22, spread: .8, level: .8 },
      oscB: { on: true, wave: 'tri', oct: 1, fine: 3, level: .3 },
      sub: { wave: 'sine', oct: -1, level: .3 },
      noise: { color: 'pink', level: .12 },
      filter: { type: 'lp24', cutoff: 320, res: .22, env: .12, key: .2 },
      ampEnv: { a: 2.5, d: 2, s: 1, r: 4 },
      modEnv: { a: 5, d: 4, s: .5, r: 4 },
      lfo1: { shape: 'sine', rate: .05, dest: 'cutoff', depth: .15 },
      voice: { vel: .2, level: 0.24, drift: .3 },
      fx: { reverb: { on: true, size: 9, damp: .72, mix: .55 } },
    },
    {
      name: '暖弦', cat: 'pad', phrase: 'pad', sw: 1,
      tip: 'Juno 式弦乐：锯齿 + 脉冲，合唱打开，揉弦慢慢进来',
      oscA: { wave: 'saw', level: .75 },
      oscB: { on: true, wave: 'pulse', pw: .32, fine: -6, level: .45 },
      sub: { wave: 'square', oct: -1, level: .08 },
      filter: { type: 'lp24', cutoff: 2200, res: .08, env: .08, key: .45 },
      ampEnv: { a: .45, d: 1, s: .9, r: 1.1 },
      modEnv: { a: .6, d: 1.5, s: .6, r: 1 },
      lfo2: { shape: 'tri', rate: 4.8, dest: 'pitch', depth: .07, fade: 1.2, retrig: true },
      voice: { vel: .3, level: .41 },
      fx: { chorus: { on: true, rate: .86, depth: .55, mix: .55 }, reverb: { on: true, size: 2.6, damp: .45, mix: .26 } },
    },
    {
      name: '夜行', cat: 'pad', phrase: 'pad', sw: 1,
      tip: '四只锯齿 + 低八度一只；LFO 用「泵」形跟拍子压音量，每拍被压下去再回来，合成波最常见的呼吸感',
      oscA: { wave: 'saw', uni: 4, det: .2, spread: .85, level: .8 },
      oscB: { on: true, wave: 'saw', oct: -1, fine: 5, level: .3 },
      filter: { type: 'lp24', cutoff: 1900, res: .12, env: 0, key: .3 },
      ampEnv: { a: .08, d: 1, s: 1, r: .6 },
      lfo1: { shape: 'pump', sync: true, beats: 1, dest: 'amp', depth: .75 },
      lfo2: { shape: 'sine', rate: .12, dest: 'cutoff', depth: .1, retrig: false },
      voice: { vel: .2, level: 0.45, drift: .35 },
      fx: { chorus: { on: true, rate: .8, depth: .5, mix: .45 }, reverb: { on: true, size: 2.8, damp: .45, mix: .25 } },
    },
    {
      name: '星河', cat: 'pad', phrase: 'pad', sw: 1,
      tip: '七只锯齿齐奏铺满左右 + 高八度三角，起音慢、滤波慢慢开合；比「超级锯齿」柔，当背景合唱',
      oscA: { wave: 'saw', uni: 7, det: .32, spread: 1, level: .8 },
      oscB: { on: true, wave: 'tri', oct: 1, fine: 0, level: .25 },
      filter: { type: 'lp24', cutoff: 1500, res: .1, env: .15, key: .3 },
      ampEnv: { a: .9, d: 2, s: 1, r: 2 },
      modEnv: { a: 2, d: 3, s: .6, r: 2 },
      lfo1: { shape: 'tri', sync: true, beats: 16, dest: 'cutoff', depth: .12 },
      voice: { vel: .2, level: 0.37, drift: .3 },
      fx: { chorus: { on: true, rate: .4, depth: .4, mix: .3 }, delay: { on: true, beats: 1.5, fb: .35, mix: .14, tone: .45 }, reverb: { on: true, size: 4.5, damp: .4, mix: .38 } },
    },
    {
      name: '雨夜号角', cat: 'pad', phrase: 'pad', sw: 1,
      tip: '两只锯齿差 9 音分，滤波包络慢慢「呜」地打开再落一半，揉音晚到，6 秒混响：雨夜霓虹里的铜管铺底',
      oscA: { wave: 'saw', level: .8 },
      oscB: { on: true, wave: 'saw', fine: 9, level: .65 },
      filter: { type: 'lp24', cutoff: 420, res: .3, env: .38, key: .5 },
      ampEnv: { a: .35, d: 1.5, s: .9, r: 2.2 },
      modEnv: { a: .5, d: 2, s: .45, r: 1.8 },
      lfo2: { shape: 'sine', rate: 5.6, dest: 'pitch', depth: .08, fade: 1.2, retrig: true },
      voice: { vel: .5, level: 0.37, drift: .35 },
      fx: { chorus: { on: true, rate: .3, depth: .3, mix: .2 }, delay: { on: true, beats: 1.5, fb: .38, mix: .15, tone: .4 }, reverb: { on: true, size: 6, damp: .35, mix: .45 } },
    },
    {
      name: '玻璃铺底', cat: 'pad', phrase: 'pad',
      tip: 'FM 2:1，调制量被 LFO 慢慢推着走，一层会发光的玻璃',
      oscA: { wave: 'sine', level: .85 },
      oscB: { on: false, wave: 'sine', oct: 1, fine: 4 },
      fm: { amt: .32, env: .3 },
      filter: { type: 'lp12', cutoff: 9000, res: 0, key: 0 },
      ampEnv: { a: 1.2, d: 2, s: .8, r: 2 },
      modEnv: { a: 1.5, d: 3, s: .35, r: 2 },
      lfo1: { shape: 'sine', rate: .3, dest: 'fm', depth: .25 },
      voice: { vel: .3, level: .35 },
      fx: { chorus: { on: true, rate: .45, depth: .7, mix: .6 }, delay: { on: true, beats: 1.5, fb: .4, mix: .18, tone: .4 }, reverb: { on: true, size: 5, damp: .3, mix: .42 } },
    },

    // ================================================================ 延长音
    {
      name: '呼麦', cat: 'drone', phrase: 'hold',
      tip: '一个低音锯齿不动，高共振低通在第 5–25 次泛音之间慢慢来回扫，一次只亮一根泛音，像呼麦',
      oscA: { wave: 'saw', level: .85 },
      oscB: { on: true, wave: 'saw', fine: 3, level: .5 },
      sub: { wave: 'sine', oct: -1, level: .25 },
      filter: { type: 'lp24', cutoff: 1300, res: .78, env: 0, key: 0 },
      ampEnv: { a: 1.2, d: 1, s: 1, r: 2.5 },
      lfo1: { shape: 'tri', rate: .07, dest: 'cutoff', depth: .27 },
      voice: { vel: 0, level: 0.58 },
      fx: { reverb: { on: true, size: 4.5, damp: .45, mix: .32 } },
    },
    {
      name: '颂钵', cat: 'drone', phrase: 'hold', phraseOct: 1,
      tip: '正弦被 2.76 倍的正弦调频（颂钵的泛音比），调制量被慢 LFO 推着起伏，音量轻轻地「哇哇」拍',
      oscA: { wave: 'sine', level: .9 },
      oscB: { on: false, wave: 'sine', oct: 1, semi: 5, fine: 58 },
      fm: { amt: .16, env: 0 },
      filter: { type: 'lp12', cutoff: 8000, res: 0, key: 0 },
      ampEnv: { a: 2.5, d: 1, s: 1, r: 5 },
      lfo1: { shape: 'sine', rate: .18, dest: 'fm', depth: .05 },
      lfo2: { shape: 'sine', rate: 1.6, dest: 'amp', depth: .3, retrig: false },
      voice: { vel: 0, level: 0.6 },
      fx: { chorus: { on: true, rate: .25, depth: .4, mix: .3 }, reverb: { on: true, size: 7, damp: .3, mix: .45 } },
    },
    {
      name: '风箱琴', cat: 'drone', phrase: 'fifth',
      tip: '簧片：泛音很满、越往上越弱；两只差 5 音分互相拍，音量随风箱一推一拉起伏。按根音 + 五度',
      oscA: { wave: 'harm', harm: [1, .85, .7, .62, .55, .48, .42, .37, .32, .28, .25, .22, .19, .16, .14, .12], level: .8 },
      oscB: { on: true, wave: 'harm', harm: [1, .85, .7, .62, .55, .48, .42, .37, .32, .28, .25, .22, .19, .16, .14, .12], fine: 5, level: .55 },
      filter: { type: 'lp12', cutoff: 2400, res: .12, key: .3 },
      ampEnv: { a: .7, d: 1, s: 1, r: 1.2 },
      lfo1: { shape: 'sine', rate: .2, dest: 'cutoff', depth: .06 },
      lfo2: { shape: 'tri', rate: .21, dest: 'amp', depth: .2, retrig: false },
      voice: { vel: 0, level: 0.69 },
      fx: { reverb: { on: true, size: 3.5, damp: .5, mix: .28 } },
    },
    {
      name: '风弦', cat: 'drone', phrase: 'fifth', phraseOct: 1,
      tip: '粉噪过很窄的带通，中心频率 100% 跟琴键走，就成了有音高的风；垫一点正弦定住音',
      oscA: { wave: 'sine', level: .25 },
      noise: { color: 'pink', level: 1 },
      filter: { type: 'bp', cutoff: 261.6, res: .92, env: 0, key: 1 },
      ampEnv: { a: 2, d: 1, s: 1, r: 3 },
      lfo1: { shape: 'sine', rate: .15, dest: 'amp', depth: .35, retrig: true },
      lfo2: { shape: 'sine', rate: .09, dest: 'pan', depth: .5, retrig: false },
      voice: { vel: 0, level: 1 },
      fx: { reverb: { on: true, size: 6, damp: .35, mix: .45 } },
    },
    {
      name: '磁带长音', cat: 'drone', phrase: 'fifth', phraseOct: 1,
      tip: '三角 + 锯齿压暗，0.4 Hz 的 LFO 推音高十几音分当磁带抖动，轻失真当磁带饱和，一点嘶声',
      oscA: { wave: 'tri', uni: 2, det: .1, spread: .6, level: .8 },
      oscB: { on: true, wave: 'saw', fine: -4, level: .35 },
      noise: { color: 'white', level: .03 },
      filter: { type: 'lp12', cutoff: 1500, res: .05, key: .3 },
      ampEnv: { a: 1.5, d: 1, s: 1, r: 3 },
      lfo1: { shape: 'sine', rate: .42, dest: 'pitch', depth: .07 },
      lfo2: { shape: 'tri', rate: .13, dest: 'cutoff', depth: .1, retrig: false },
      voice: { vel: 0, level: 0.42, drift: .3 },
      fx: { dist: { on: true, drive: .25, tone: .35, mix: .45 }, chorus: { on: true, rate: .25, depth: .5, mix: .3 }, reverb: { on: true, size: 4, damp: .6, mix: .3 } },
    },
    {
      name: '深海', cat: 'drone', phrase: 'hold',
      tip: '正弦 + 低八度三角，音高被 20 秒一圈的 LFO 慢慢拖上拖下两个半音，像深海里的长鸣；9 秒混响 + 长延迟',
      oscA: { wave: 'sine', level: .85 },
      oscB: { on: true, wave: 'tri', oct: -1, fine: 2, level: .5 },
      fm: { amt: .1, env: 0 },
      filter: { type: 'lp24', cutoff: 900, res: .2, key: .3 },
      ampEnv: { a: 3, d: 1, s: 1, r: 5 },
      lfo1: { shape: 'sine', rate: .05, dest: 'pitch', depth: .28 },
      lfo2: { shape: 'sine', rate: .11, dest: 'fm', depth: .06, retrig: false },
      voice: { vel: 0, level: 0.38 },
      fx: { delay: { on: true, beats: 3, fb: .5, mix: .25, tone: .3 }, reverb: { on: true, size: 9, damp: .55, mix: .55 } },
    },
    {
      name: '玻璃琴', cat: 'drone', phrase: 'fifth', phraseOct: 1,
      tip: '湿手指摩擦玻璃碗：几乎是正弦，带一点 2、3 次泛音；两只差 4 音分慢慢拍，起音软、余音长',
      oscA: { wave: 'harm', harm: H16([1, .18, .1, .04, .02]), level: .85 },
      oscB: { on: true, wave: 'sine', fine: 4, level: .45 },
      filter: { type: 'lp12', cutoff: 5000, res: 0, key: 0 },
      ampEnv: { a: .9, d: 1, s: 1, r: 3 },
      lfo2: { shape: 'sine', rate: 3.2, dest: 'amp', depth: .1, retrig: true },
      voice: { vel: .2, level: 0.35 },
      fx: { reverb: { on: true, size: 5, damp: .3, mix: .42 } },
    },

    // ================================================================ 拨弦
    {
      name: '合成波拨弦', cat: 'pluck', phrase: 'arp', sw: 1,
      tip: '三只锯齿齐奏 + 低八度方波，滤波包络一下子打开再合上，3/16 拍延迟',
      oscA: { wave: 'saw', uni: 3, det: .22, spread: .7, level: .8 },
      oscB: { on: true, wave: 'square', oct: -1, fine: 0, level: .3 },
      filter: { type: 'lp24', cutoff: 320, res: .22, env: .55, key: .5 },
      ampEnv: { a: .002, d: .55, s: 0, r: .4 },
      modEnv: { a: .001, d: .3, s: 0, r: .25 },
      voice: { vel: .5, level: 1.16 },
      fx: { chorus: { on: true, rate: .7, depth: .4, mix: .3 }, delay: { on: true, beats: .75, fb: .38, mix: .26, tone: .45 }, reverb: { on: true, size: 2, damp: .5, mix: .2 } },
    },
    {
      name: '黑夜琶音', cat: 'pluck', phrase: 'arp', sw: 1,
      tip: '锯齿 + 低八度方波，共振稍高的低通配很短的包络，一粒一粒的；3/16 拍延迟让琶音自己长出第二层',
      oscA: { wave: 'saw', level: .8 },
      oscB: { on: true, wave: 'square', oct: -1, fine: 0, level: .45 },
      filter: { type: 'lp24', cutoff: 230, res: .38, env: .48, key: .5 },
      ampEnv: { a: .002, d: .35, s: .1, r: .2 },
      modEnv: { a: .001, d: .17, s: 0, r: .15 },
      voice: { vel: .55, level: 1.13, drift: .25 },
      fx: { delay: { on: true, beats: .75, fb: .45, mix: .3, tone: .45 }, reverb: { on: true, size: 2.4, damp: .45, mix: .22 } },
    },
    {
      name: '琉璃拨', cat: 'pluck', phrase: 'arp',
      tip: 'FM 3:1，调制量只在起音那一下，敲击感的琉璃 / 拇指琴',
      oscA: { wave: 'sine', level: .9 },
      oscB: { on: false, wave: 'sine', oct: 1, semi: 7, fine: 0 },
      fm: { amt: 0, env: .55 },
      filter: { type: 'lp12', cutoff: 12000, res: 0, key: 0 },
      ampEnv: { a: .001, d: 1.1, s: 0, r: .5 },
      modEnv: { a: .001, d: .2, s: 0, r: .2 },
      voice: { vel: .5, level: .58 },
      fx: { delay: { on: true, beats: .75, fb: .3, mix: .2, tone: .55 }, reverb: { on: true, size: 2.4, damp: .4, mix: .25 } },
    },

    // ================================================================ 低音
    {
      name: '合成波低音', cat: 'bass', phrase: 'bass8', sw: 1,
      tip: '八分音符八度低音：锯齿 + 脉冲 + 次低，单音',
      oscA: { wave: 'saw', level: .75 },
      oscB: { on: true, wave: 'pulse', pw: .4, fine: 8, level: .4 },
      sub: { wave: 'sine', oct: -1, level: .4 },
      filter: { type: 'lp24', cutoff: 190, res: .2, env: .42, key: .35 },
      ampEnv: { a: .002, d: .3, s: .55, r: .08 },
      modEnv: { a: .001, d: .2, s: .1, r: .1 },
      voice: { mode: 'mono', vel: .45, level: 1.13 },
      fx: { dist: { on: true, drive: .2, tone: .5, mix: .4 }, reverb: { on: false } },
    },
    {
      name: '滚动低音', cat: 'bass', phrase: 'bass16', sw: 1,
      tip: '锯齿 + 方波 + 次低，十六分音符一直滚；滤波包络很短，每下都「嘟」一声，跟着底鼓跑',
      oscA: { wave: 'saw', level: .8 },
      oscB: { on: true, wave: 'square', fine: 6, level: .35 },
      sub: { wave: 'sine', oct: -1, level: .35 },
      filter: { type: 'lp24', cutoff: 170, res: .25, env: .38, key: .35 },
      ampEnv: { a: .002, d: .18, s: .4, r: .05 },
      modEnv: { a: .001, d: .1, s: 0, r: .08 },
      voice: { mode: 'mono', vel: .55, level: 1.32, drift: .2 },
      fx: { dist: { on: true, drive: .22, tone: .45, mix: .35 }, reverb: { on: false } },
    },
    {
      name: '303 酸', cat: 'bass', phrase: 'acid',
      tip: '303：一只锯齿、高共振、短包络；叠着按才滑音（连奏），重音 = 力度',
      oscA: { wave: 'saw', level: .85 },
      filter: { type: 'lp24', cutoff: 260, res: .82, env: .62, key: .25 },
      ampEnv: { a: .002, d: .5, s: .55, r: .05 },
      modEnv: { a: .001, d: .26, s: 0, r: .12 },
      voice: { mode: 'legato', glide: .07, vel: .75, level: .63 },
      fx: { dist: { on: true, drive: .42, tone: .55, mix: .6 }, delay: { on: true, beats: .75, fb: .32, mix: .16, tone: .4 }, reverb: { on: true, size: 1.4, damp: .6, mix: .1 } },
    },
    {
      name: 'Reese 低音', cat: 'bass', phrase: 'bassLong',
      tip: '两组锯齿差十几音分，缓慢相位旋转的 Reese',
      oscA: { wave: 'saw', uni: 2, det: .3, spread: .3, level: .7 },
      oscB: { on: true, wave: 'saw', fine: -11, level: .55 },
      sub: { wave: 'sine', oct: -1, level: .45 },
      filter: { type: 'lp24', cutoff: 520, res: .18, env: .12, key: .3 },
      ampEnv: { a: .008, d: .4, s: .9, r: .2 },
      modEnv: { a: .05, d: .8, s: .3, r: .3 },
      lfo1: { shape: 'sine', sync: true, beats: 4, dest: 'cutoff', depth: .18 },
      voice: { mode: 'legato', glide: .06, vel: .3, level: .64 },
      fx: { dist: { on: true, drive: .3, tone: .45, mix: .35 }, reverb: { on: true, size: 1.2, damp: .7, mix: .08 } },
    },
    {
      name: '正弦低音', cat: 'bass', phrase: 'subline',
      tip: '正弦 + 起音一点点音高下滑 + 失真补泛音（小喇叭也听得见）',
      oscA: { wave: 'sine', level: .95 },
      filter: { type: 'lp12', cutoff: 1500, res: 0, key: 0 },
      ampEnv: { a: .004, d: .8, s: .8, r: .15 },
      modEnv: { a: .001, d: .06, s: 0, r: .05, pitch: 3 },
      voice: { mode: 'mono', glide: .035, vel: .3, level: .44 },
      fx: { dist: { on: true, drive: .3, tone: .3, mix: .55 }, reverb: { on: false } },
    },
    {
      name: 'FM 低音', cat: 'bass', phrase: 'funk',
      tip: 'FM 1:1，起音时调制量很大再迅速回落，80 年代那种会「啵」的贝斯',
      oscA: { wave: 'sine', level: .9 },
      oscB: { on: false, wave: 'sine', fine: 0 },
      fm: { amt: .18, env: .6 },
      filter: { type: 'lp12', cutoff: 5000, res: 0, key: .2 },
      ampEnv: { a: .001, d: .45, s: .35, r: .06 },
      modEnv: { a: .001, d: .16, s: .08, r: .08 },
      voice: { mode: 'mono', vel: .7, level: 1.24 },
      fx: { reverb: { on: false } },
    },

    // ================================================================ 主音
    {
      name: '80s 主音', cat: 'lead', phrase: 'melody', sw: 1,
      tip: '方波 + 锯齿，连奏滑音，揉音晚一点出来',
      oscA: { wave: 'square', level: .6 },
      oscB: { on: true, wave: 'saw', fine: 9, level: .5 },
      filter: { type: 'lp12', cutoff: 2600, res: .15, env: .18, key: .4 },
      ampEnv: { a: .012, d: .3, s: .85, r: .25 },
      modEnv: { a: .01, d: .35, s: .3, r: .3 },
      lfo2: { shape: 'sine', rate: 5.6, dest: 'pitch', depth: .1, fade: .5, retrig: true },
      voice: { mode: 'legato', glide: .06, vel: .4, level: .67 },
      fx: { chorus: { on: true, rate: .6, depth: .3, mix: .25 }, delay: { on: true, beats: .75, fb: .35, mix: .24, tone: .5 }, reverb: { on: true, size: 2.4, damp: .45, mix: .22 } },
    },
    {
      name: '午夜主音', cat: 'lead', phrase: 'melody', sw: 1,
      tip: '25% 窄脉冲（有点鼻音）+ 高八度锯齿，连奏滑音，揉音晚到，附点八分延迟：霓虹灯下的主旋律',
      oscA: { wave: 'pulse', pw: .25, level: .7 },
      oscB: { on: true, wave: 'saw', oct: 1, fine: 6, level: .3 },
      filter: { type: 'lp24', cutoff: 1500, res: .2, env: .25, key: .5 },
      ampEnv: { a: .01, d: .4, s: .8, r: .3 },
      modEnv: { a: .005, d: .3, s: .35, r: .3 },
      lfo2: { shape: 'sine', rate: 5.4, dest: 'pitch', depth: .11, fade: .7, retrig: true },
      voice: { mode: 'legato', glide: .07, vel: .4, level: 1.03, drift: .2 },
      fx: { chorus: { on: true, rate: .6, depth: .35, mix: .3 }, delay: { on: true, beats: .75, fb: .42, mix: .26, tone: .45 }, reverb: { on: true, size: 3, damp: .4, mix: .28 } },
    },
    {
      name: '超级锯齿', cat: 'lead', phrase: 'stab', sw: 1,
      tip: '七只锯齿齐奏 + 低八度三只，左右拉满',
      oscA: { wave: 'saw', uni: 7, det: .42, spread: 1, level: .8 },
      oscB: { on: true, wave: 'saw', oct: -1, uni: 3, det: .25, spread: .6, fine: 0, level: .35 },
      filter: { type: 'lp12', cutoff: 5200, res: .05, env: .1, key: .2 },
      ampEnv: { a: .006, d: .5, s: .85, r: .35 },
      modEnv: { a: .001, d: .4, s: .2, r: .3 },
      voice: { vel: .35, level: .47 },
      fx: { delay: { on: true, beats: .75, fb: .3, mix: .15, tone: .5 }, reverb: { on: true, size: 2.6, damp: .4, mix: .25 } },
    },
    {
      name: '口哨', cat: 'lead', phrase: 'melody', phraseOct: 1,
      tip: '正弦 + 一点粉噪当气声，滑音慢一点',
      oscA: { wave: 'sine', level: .9 },
      noise: { color: 'pink', level: .05 },
      filter: { type: 'lp12', cutoff: 5000, res: 0, key: .5 },
      ampEnv: { a: .06, d: .2, s: .9, r: .2 },
      lfo2: { shape: 'sine', rate: 5, dest: 'pitch', depth: .1, fade: .35, retrig: true },
      voice: { mode: 'legato', glide: .09, vel: .3, level: .5 },
      fx: { delay: { on: true, beats: .75, fb: .3, mix: .2, tone: .5 }, reverb: { on: true, size: 3, damp: .4, mix: .3 } },
    },

    // ================================================================ 键盘
    {
      name: 'DX 电钢', cat: 'keys', phrase: 'keys', sw: 1,
      tip: 'FM 1:1 + 合唱：DX 电钢那种亮晶晶的起音，越弹越重越亮',
      oscA: { wave: 'sine', level: .9 },
      oscB: { on: false, wave: 'sine', fine: 3 },
      fm: { amt: .12, env: .55 },
      filter: { type: 'lp12', cutoff: 9000, res: 0, key: 0 },
      ampEnv: { a: .002, d: 2.8, s: 0, r: .5 },
      modEnv: { a: .001, d: 1, s: 0, r: .5 },
      voice: { vel: .65, level: .62 },
      fx: { chorus: { on: true, rate: .55, depth: .5, mix: .45 }, reverb: { on: true, size: 2.2, damp: .45, mix: .2 } },
    },
    {
      name: '梦境电钢', cat: 'keys', phrase: 'keys',
      tip: 'FM 1:1 的电钢起音放轻，声像 LFO 3.6 Hz 当老电钢音箱的立体声颤音，合唱 + 附点八分延迟',
      oscA: { wave: 'sine', level: .9 },
      oscB: { on: false, wave: 'sine', fine: 2 },
      fm: { amt: .08, env: .42 },
      filter: { type: 'lp12', cutoff: 6000, res: 0, key: .2 },
      ampEnv: { a: .002, d: 3.5, s: 0, r: .8 },
      modEnv: { a: .001, d: 1.2, s: 0, r: .6 },
      lfo1: { shape: 'sine', rate: 3.6, dest: 'pan', depth: .55 },
      voice: { vel: .6, level: 0.43, drift: .15 },
      fx: { chorus: { on: true, rate: .5, depth: .55, mix: .5 }, delay: { on: true, beats: .75, fb: .38, mix: .2, tone: .4 }, reverb: { on: true, size: 3.5, damp: .45, mix: .32 } },
    },
    {
      name: '磁带琴', cat: 'keys', phrase: 'keys',
      tip: '三角 + 锯齿压得很暗的琴，0.5 Hz 音高 LFO 当磁带抖动，饱和 + 一点嘶声，像旧录音里的琴',
      oscA: { wave: 'tri', level: .85 },
      oscB: { on: true, wave: 'saw', fine: -5, level: .25 },
      noise: { color: 'white', level: .025 },
      filter: { type: 'lp24', cutoff: 900, res: .05, env: .3, key: .55 },
      ampEnv: { a: .003, d: 2.2, s: .15, r: .6 },
      modEnv: { a: .001, d: .5, s: .1, r: .4 },
      lfo1: { shape: 'sine', rate: .5, dest: 'pitch', depth: .065 },
      voice: { vel: .55, level: 0.52, drift: .35 },
      fx: { dist: { on: true, drive: .22, tone: .35, mix: .5 }, chorus: { on: true, rate: .3, depth: .35, mix: .25 }, reverb: { on: true, size: 2.2, damp: .65, mix: .22 } },
    },
    {
      name: '水晶琴', cat: 'keys', phrase: 'keys',
      tip: '泛音拉杆突出 4、8 次（高两三个八度的亮点）+ 滤波包络「叮」一下合上，像水晶杯被轻敲',
      oscA: { wave: 'harm', harm: H16([1, .2, 0, .55, 0, 0, 0, .35, 0, 0, 0, .15, 0, 0, 0, .1]), level: .85 },
      oscB: { on: true, wave: 'sine', oct: 1, fine: 7, level: .3 },
      filter: { type: 'lp12', cutoff: 1800, res: .1, env: .4, key: .5 },
      ampEnv: { a: .002, d: 2.6, s: .05, r: 1.2 },
      modEnv: { a: .001, d: .4, s: 0, r: .3 },
      voice: { vel: .5, level: 0.6, drift: .1 },
      fx: { chorus: { on: true, rate: .45, depth: .4, mix: .3 }, delay: { on: true, beats: .75, fb: .42, mix: .22, tone: .6 }, reverb: { on: true, size: 4.5, damp: .3, mix: .4 } },
    },
    {
      name: '月光琴', cat: 'keys', phrase: 'keys',
      tip: '三角 + 高两个八度的轻正弦（像槌敲出来的泛音），滤波慢慢合上，长延迟和混响把每个音拖成光晕',
      oscA: { wave: 'tri', level: .85 },
      oscB: { on: true, wave: 'sine', oct: 2, fine: 3, level: .18 },
      filter: { type: 'lp12', cutoff: 1600, res: .08, env: .28, key: .5 },
      ampEnv: { a: .004, d: 2.4, s: .12, r: 1.6 },
      modEnv: { a: .001, d: .6, s: 0, r: .5 },
      lfo2: { shape: 'sine', rate: 4.5, dest: 'pitch', depth: .04, fade: 1, retrig: true },
      voice: { vel: .5, level: 0.49, drift: .2 },
      fx: { chorus: { on: true, rate: .35, depth: .5, mix: .35 }, delay: { on: true, beats: 1.5, fb: .45, mix: .25, tone: .4 }, reverb: { on: true, size: 6, damp: .35, mix: .45 } },
    },
    {
      name: '80s 和弦', cat: 'keys', phrase: 'stab', sw: 1,
      tip: '锯齿 + 低八度脉冲，24 dB 低通跟一个短滤波包络，Juno 那种合唱拉宽：合成波的和弦切分',
      oscA: { wave: 'saw', level: .8 },
      oscB: { on: true, wave: 'pulse', pw: .38, oct: -1, fine: 0, level: .3 },
      filter: { type: 'lp24', cutoff: 700, res: .18, env: .32, key: .45 },
      ampEnv: { a: .003, d: .7, s: .55, r: .3 },
      modEnv: { a: .001, d: .45, s: .15, r: .3 },
      voice: { vel: .45, level: 0.64, drift: .3 },
      fx: { chorus: { on: true, rate: .95, depth: .6, mix: .5 }, delay: { on: true, beats: .75, fb: .3, mix: .14, tone: .45 }, reverb: { on: true, size: 2.4, damp: .45, mix: .2 } },
    },
    {
      name: '80s 铜管', cat: 'keys', phrase: 'stab', sw: 1,
      tip: '滤波包络带一点起音，铜管「噗」地打开',
      oscA: { wave: 'saw', uni: 2, det: .12, spread: .4, level: .75 },
      oscB: { on: true, wave: 'saw', fine: -7, level: .5 },
      filter: { type: 'lp24', cutoff: 650, res: .1, env: .42, key: .5 },
      ampEnv: { a: .025, d: .4, s: .85, r: .28 },
      modEnv: { a: .07, d: .55, s: .45, r: .3 },
      lfo2: { shape: 'sine', rate: 5, dest: 'pitch', depth: .06, fade: .6, retrig: true },
      voice: { vel: .5, level: .45 },
      fx: { chorus: { on: true, rate: .8, depth: .45, mix: .4 }, reverb: { on: true, size: 2.4, damp: .4, mix: .22 } },
    },
    {
      name: 'Dub 和弦', cat: 'keys', phrase: 'dub',
      tip: '两组锯齿 + 很短的滤波包络，一下就收的和弦「嗒」；靠 3/16 拍延迟高回授 + 暗混响铺开（Dub Techno）',
      oscA: { wave: 'saw', uni: 2, det: .1, spread: .5, level: .8 },
      oscB: { on: true, wave: 'saw', fine: -8, level: .5 },
      filter: { type: 'lp24', cutoff: 520, res: .25, env: .3, key: .3 },
      ampEnv: { a: .002, d: .28, s: 0, r: .2 },
      modEnv: { a: .001, d: .16, s: 0, r: .15 },
      voice: { vel: .4, level: 1.26 },
      fx: { delay: { on: true, beats: .75, fb: .62, mix: .4, tone: .3 }, reverb: { on: true, size: 4, damp: .65, mix: .35 } },
    },
    {
      name: '风琴', cat: 'keys', phrase: 'keys',
      tip: '泛音拉杆 + 次低 = 音栓；快合唱 + 颤音当旋转音箱',
      oscA: { wave: 'harm', harm: [1, .8, .6, .5, 0, .4, 0, .3, 0, 0, 0, .2, 0, 0, 0, .15], level: .7 },
      sub: { wave: 'sine', oct: -1, level: .35 },
      filter: { type: 'lp12', cutoff: 9000, res: 0, key: 0 },
      ampEnv: { a: .004, d: .1, s: 1, r: .06 },
      lfo1: { shape: 'sine', rate: 6.6, dest: 'pitch', depth: .045 },
      lfo2: { shape: 'sine', rate: 6.6, dest: 'amp', depth: .12, retrig: false },
      voice: { vel: 0, level: .41 },
      fx: { dist: { on: true, drive: .18, tone: .55, mix: .3 }, chorus: { on: true, rate: 6.2, depth: .25, mix: .35 }, reverb: { on: true, size: 1.8, damp: .5, mix: .15 } },
    },

    // ================================================================ 钟铃
    {
      name: '钟', cat: 'bell', phrase: 'bell',
      tip: 'FM 约 3.5:1，泛音不成整数倍，就是钟',
      oscA: { wave: 'sine', level: .85 },
      oscB: { on: false, wave: 'sine', oct: 1, semi: 9, fine: 68 },
      fm: { amt: .2, env: .55 },
      filter: { type: 'lp12', cutoff: 14000, res: 0, key: 0 },
      ampEnv: { a: .001, d: 4, s: 0, r: 2.5 },
      modEnv: { a: .001, d: 2, s: 0, r: 2 },
      voice: { vel: .4, level: .63 },
      fx: { delay: { on: true, beats: 1.5, fb: .35, mix: .18, tone: .4 }, reverb: { on: true, size: 4.5, damp: .35, mix: .35 } },
    },
    {
      name: '玻璃钟', cat: 'bell', phrase: 'bell',
      tip: 'FM 7:1，泛音都在很高的地方，起音那一下最亮，2 秒左右收掉；附点八分乒乓延迟',
      oscA: { wave: 'sine', level: .85 },
      oscB: { on: false, wave: 'sine', oct: 2, semi: 10, fine: -31 },
      fm: { amt: .08, env: .4 },
      filter: { type: 'lp12', cutoff: 14000, res: 0, key: 0 },
      ampEnv: { a: .001, d: 2.6, s: 0, r: 1.6 },
      modEnv: { a: .001, d: .9, s: 0, r: .8 },
      voice: { vel: .5, level: 0.87 },
      fx: { delay: { on: true, beats: .75, fb: .4, mix: .22, tone: .55 }, reverb: { on: true, size: 5, damp: .3, mix: .38 } },
    },
    {
      name: '铜钵', cat: 'bell', phrase: 'bell', phraseOct: -1,
      tip: 'FM 2.76:1 的颂钵泛音 + 8 秒长衰减，音量 LFO 1.8 Hz 让余音「哇哇」地拍',
      oscA: { wave: 'sine', level: .9 },
      oscB: { on: false, wave: 'sine', oct: 1, semi: 5, fine: 58 },
      fm: { amt: .1, env: .38 },
      filter: { type: 'lp12', cutoff: 9000, res: 0, key: 0 },
      ampEnv: { a: .002, d: 8, s: 0, r: 4 },
      modEnv: { a: .001, d: 1.6, s: .1, r: 2 },
      lfo2: { shape: 'sine', rate: 1.8, dest: 'amp', depth: .28, retrig: true },
      voice: { vel: .4, level: 0.63 },
      fx: { reverb: { on: true, size: 6, damp: .35, mix: .38 } },
    },
    {
      name: '冰铃', cat: 'bell', phrase: 'bell', phraseOct: 1,
      tip: 'FM 5.19:1（不成整数倍）+ 很短的衰减，高一个八度弹，八分乒乓延迟把它撒开',
      oscA: { wave: 'sine', level: .85 },
      oscB: { on: false, wave: 'sine', oct: 2, semi: 4, fine: 51 },
      fm: { amt: .05, env: .32 },
      filter: { type: 'hp12', cutoff: 400, res: 0, key: 0 },
      ampEnv: { a: .001, d: .9, s: 0, r: .7 },
      modEnv: { a: .001, d: .25, s: 0, r: .2 },
      voice: { vel: .5, level: 1.23 },
      fx: { delay: { on: true, beats: .5, fb: .5, mix: .28, tone: .65 }, reverb: { on: true, size: 4, damp: .2, mix: .4 } },
    },
    {
      name: '甘美兰', cat: 'bell', phrase: 'bell', phraseOct: -1,
      tip: '两只正弦差 30 音分（甘美兰成对调音的「呼吸」拍频）+ 轻 FM 加金属味，衰减 3 秒',
      oscA: { wave: 'sine', level: .8 },
      oscB: { on: true, wave: 'sine', fine: 30, level: .6 },
      fm: { amt: .06, env: .34 },
      filter: { type: 'lp12', cutoff: 9000, res: 0, key: 0 },
      ampEnv: { a: .001, d: 3.2, s: 0, r: 1.8 },
      modEnv: { a: .001, d: .35, s: 0, r: .3 },
      voice: { vel: .5, level: 0.82 },
      fx: { reverb: { on: true, size: 3.5, damp: .4, mix: .3 } },
    },
    {
      name: '风铃', cat: 'bell', phrase: 'bell', phraseOct: 1,
      tip: '正弦 + 2.76 倍的第二根正弦（铝管自由振动的泛音比）；高泛音被滤波包络先收掉，余音轻轻拍',
      oscA: { wave: 'sine', level: .8 },
      oscB: { on: true, wave: 'sine', oct: 1, semi: 5, fine: 56, level: .45 },
      filter: { type: 'lp12', cutoff: 1500, res: 0, env: .45, key: .6 },
      ampEnv: { a: .001, d: 5, s: 0, r: 3 },
      modEnv: { a: .001, d: 1.5, s: 0, r: 1 },
      lfo2: { shape: 'sine', rate: 3.1, dest: 'amp', depth: .12, retrig: true },
      voice: { vel: .5, level: 0.63 },
      fx: { delay: { on: true, beats: 1.5, fb: .3, mix: .12, tone: .5 }, reverb: { on: true, size: 5, damp: .3, mix: .4 } },
    },
    {
      name: '音乐盒', cat: 'bell', phrase: 'bell', phraseOct: 1,
      tip: 'FM 4:1，高一个八度弹',
      oscA: { wave: 'sine', level: .8 },
      oscB: { on: false, wave: 'sine', oct: 2, fine: 0 },
      fm: { amt: .1, env: .4 },
      filter: { type: 'lp12', cutoff: 12000, res: 0, key: 0 },
      ampEnv: { a: .001, d: 1.6, s: 0, r: 1 },
      modEnv: { a: .001, d: .5, s: 0, r: .5 },
      voice: { vel: .4, level: 1.13 },
      fx: { delay: { on: true, beats: .75, fb: .25, mix: .12, tone: .6 }, reverb: { on: true, size: 2.8, damp: .35, mix: .3 } },
    },

    // ================================================================ 效果
    {
      name: '激光', cat: 'fx', phrase: 'fx',
      tip: '调制包络把音高从高处甩下来',
      oscA: { wave: 'square', level: .6 },
      oscB: { on: true, wave: 'saw', oct: 1, fine: 15, level: .4 },
      filter: { type: 'lp12', cutoff: 3000, res: .35, env: .3, key: .5 },
      ampEnv: { a: .001, d: .35, s: 0, r: .1 },
      modEnv: { a: .001, d: .25, s: 0, r: .1, pitch: 30 },
      voice: { vel: .3, level: 1.45 },
      fx: { delay: { on: true, beats: .75, fb: .45, mix: .3, tone: .5 }, reverb: { on: true, size: 2, damp: .5, mix: .2 } },
    },
    {
      name: '合成底鼓', cat: 'fx', phrase: 'kick', sw: 1,
      tip: '正弦从 +40 半音一下子掉下来 = 底鼓',
      oscA: { wave: 'sine', level: .95 },
      filter: { type: 'lp12', cutoff: 3000, res: 0, key: 0 },
      ampEnv: { a: .001, d: .45, s: 0, r: .08 },
      modEnv: { a: .001, d: .05, s: 0, r: .05, pitch: 40 },
      voice: { mode: 'mono', vel: .4, level: 1.19 },
      fx: { dist: { on: true, drive: .3, tone: .5, mix: .5 }, reverb: { on: false } },
    },
    {
      name: '电子通鼓', cat: 'fx', phrase: 'tom', sw: 1,
      tip: '三角波 + 一点白噪，音高从 +12 半音快速掉回来，0.4 秒收掉：80 年代电子鼓的「嘟——」',
      oscA: { wave: 'tri', level: .9 },
      noise: { color: 'white', level: .12 },
      filter: { type: 'lp12', cutoff: 2500, res: .1, env: .2, key: .5 },
      ampEnv: { a: .001, d: .45, s: 0, r: .2 },
      modEnv: { a: .001, d: .22, s: 0, r: .15, pitch: 12 },
      voice: { vel: .5, level: 1.15 },
      fx: { reverb: { on: true, size: 1.6, damp: .5, mix: .28 } },
    },
    {
      name: '80s 军鼓', cat: 'fx', phrase: 'snare', sw: 1,
      tip: '白噪 + 三角波的鼓身，很短的包络，再配一个短而密的大混响，听着像 80 年代的门限混响军鼓',
      oscA: { wave: 'tri', level: .7 },
      noise: { color: 'white', level: 1 },
      filter: { type: 'lp12', cutoff: 7000, res: .05, env: 0, key: 0 },
      ampEnv: { a: .001, d: .27, s: 0, r: .12 },
      modEnv: { a: .001, d: .05, s: 0, r: .05, pitch: 7 },
      voice: { vel: .5, level: 1.5 },
      fx: { reverb: { on: true, size: .9, damp: .3, mix: .55 } },
    },

    // ================================================================ 自然
    {
      name: '鸟鸣', cat: 'nature', phrase: 'chirp',
      tip: '正弦高两个八度；调制包络把音高往上挑再落回（啾），28 Hz 的 LFO 推音高 = 颤音。短按是啾，长按是一声哨',
      oscA: { wave: 'sine', oct: 2, level: .9 },
      filter: { type: 'hp12', cutoff: 800, res: 0, key: 0 },
      ampEnv: { a: .006, d: .12, s: .35, r: .06 },
      modEnv: { a: .025, d: .09, s: 0, r: .05, pitch: 7 },
      lfo2: { shape: 'sine', rate: 28, dest: 'pitch', depth: .18, retrig: true },
      voice: { vel: .4, level: 0.81 },
      fx: { delay: { on: true, beats: .5, fb: .2, mix: .1, tone: .6 }, reverb: { on: true, size: 2.5, damp: .3, mix: .25 } },
    },
    {
      name: '猫叫', cat: 'nature', phrase: 'meow',
      tip: '「喵」是嘴从闭到张再收：调制包络同时推截止（共振峰 560 Hz → 2 kHz 多）和音高（拱形 +5 半音），截止不跟琴键',
      oscA: { wave: 'saw', level: .85 },
      noise: { color: 'pink', level: .04 },
      filter: { type: 'lp24', cutoff: 560, res: .6, env: .4, key: 0 },
      ampEnv: { a: .05, d: .7, s: .55, r: .18 },
      modEnv: { a: .26, d: .5, s: 0, r: .2, pitch: 5 },
      lfo2: { shape: 'sine', rate: 6, dest: 'pitch', depth: .07, fade: .2, retrig: true },
      voice: { mode: 'mono', vel: .4, level: 0.96 },
      fx: { dist: { on: true, drive: .3, tone: .5, mix: .35 }, reverb: { on: true, size: 1.6, damp: .5, mix: .14 } },
    },
    {
      name: '蛙鸣', cat: 'nature', phrase: 'croak',
      tip: '锯齿 + 低八度方波过共振低通，30 Hz 的方波 LFO 把音量切成一串小脉冲 =「咕呱」；音高往下掉一点',
      oscA: { wave: 'saw', level: .9 },
      oscB: { on: true, wave: 'square', oct: -1, fine: 0, level: .4 },
      filter: { type: 'lp24', cutoff: 900, res: .45, env: .12, key: .3 },
      ampEnv: { a: .008, d: .22, s: .45, r: .06 },
      modEnv: { a: .001, d: .15, s: 0, r: .1, pitch: 3 },
      lfo2: { shape: 'square', rate: 30, dest: 'amp', depth: .85, retrig: true },
      voice: { vel: .4, level: 1.5 },
      fx: { reverb: { on: true, size: 2.2, damp: .5, mix: .22 } },
    },
    {
      name: '水滴', cat: 'nature', phrase: 'drops',
      tip: '正弦，起音时音高在下面十个半音、几十毫秒内滑上来（水里的气泡在缩小），「咚」的一下往上挑',
      oscA: { wave: 'sine', oct: 1, level: 1 },
      filter: { type: 'lp12', cutoff: 9000, res: 0, key: 0 },
      ampEnv: { a: .001, d: .24, s: 0, r: .1 },
      modEnv: { a: .001, d: .07, s: 0, r: .05, pitch: -10 },
      voice: { vel: .5, level: 1.3 },
      fx: { delay: { on: true, beats: .75, fb: .3, mix: .18, tone: .55 }, reverb: { on: true, size: 3, damp: .3, mix: .35 } },
    },
    {
      name: '海浪', cat: 'nature', phrase: 'hold',
      tip: '粉噪过低通，两个同速的慢 LFO 一起推截止和音量：涌上来变亮变响，退下去变暗。按住一个音就是一片海',
      oscA: { on: false },
      noise: { color: 'pink', level: 1 },
      filter: { type: 'lp12', cutoff: 1100, res: .05, env: 0, key: 0 },
      ampEnv: { a: 2, d: 1, s: 1, r: 4 },
      lfo1: { shape: 'sine', rate: .1, dest: 'cutoff', depth: .42 },
      lfo2: { shape: 'sine', rate: .1, dest: 'amp', depth: .75, retrig: false },
      voice: { vel: 0, level: 1.3 },
      fx: { reverb: { on: true, size: 4, damp: .4, mix: .3 } },
    },
    {
      name: '风声', cat: 'nature', phrase: 'drone',
      tip: '粉噪声过带通，两个慢 LFO 推着中心频率和左右',
      oscA: { on: false },
      noise: { color: 'pink', level: 1 },
      filter: { type: 'bp', cutoff: 700, res: .28, env: 0, key: .8 },
      ampEnv: { a: 1.5, d: 1, s: 1, r: 2.5 },
      lfo1: { shape: 'sine', rate: .13, dest: 'cutoff', depth: .35 },
      lfo2: { shape: 'tri', rate: .21, dest: 'pan', depth: .7, retrig: false },
      voice: { vel: 0, level: 1.5 },
      fx: { reverb: { on: true, size: 5, damp: .4, mix: .4 } },
    },
    {
      name: '蟋蟀', cat: 'nature', phrase: 'cricket',
      tip: '正弦高两个八度（约 3.5–4 kHz），34 Hz 的方波 LFO 把每个音切成一串小脉冲 = 一声「唧」',
      oscA: { wave: 'sine', oct: 2, level: .9 },
      filter: { type: 'lp12', cutoff: 12000, res: 0, key: 0 },
      ampEnv: { a: .003, d: .1, s: .7, r: .03 },
      lfo2: { shape: 'square', rate: 34, dest: 'amp', depth: 1, retrig: true },
      voice: { vel: .3, level: 0.85 },
      fx: { reverb: { on: true, size: 3, damp: .4, mix: .3 } },
    },
    {
      name: '鲸歌', cat: 'nature', phrase: 'whale',
      tip: '正弦 + 一点 FM 当「嗡」，连奏滑音很慢（约 1 秒），音和音之间整段滑过去；慢揉音、9 秒混响 + 长延迟',
      oscA: { wave: 'sine', level: .9 },
      oscB: { on: false, wave: 'sine', fine: 0 },
      fm: { amt: .12, env: .2 },
      filter: { type: 'lp24', cutoff: 1400, res: .15, env: .1, key: .4 },
      ampEnv: { a: .35, d: 1, s: .9, r: 2.5 },
      modEnv: { a: .6, d: 1.5, s: .3, r: 1.5 },
      lfo2: { shape: 'sine', rate: .35, dest: 'pitch', depth: .14, retrig: true },
      voice: { mode: 'legato', glide: .9, vel: .3, level: 0.46 },
      fx: { delay: { on: true, beats: 1.5, fb: .45, mix: .22, tone: .35 }, reverb: { on: true, size: 9, damp: .5, mix: .55 } },
    },
  ];
})(window);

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

  const LEVELS = {'orbit-pad':1.5, 'skylight':-0.7, 'clouds':-0.6, 'choir':-0.3, 'misty-glass':0.6, 'aurora':1.6, 'shimmer':0.6, 'deep-space':3.2, 'warm-strings':0.9, 'night-drive':1.5, 'starfield':0.9, 'rain-horn':1.2, 'glass-pad':-1.8, 'throat-singing':-4.5, 'singing-bowl':-6.2, 'harmonium':-1.9, 'wind-harp':-2.5, 'tape-drone':-3.4, 'deep-sea':-5.2, 'glass-harp':-4.6, 'synthwave-pluck':1.2, 'night-arp':-0.2, 'glass-pluck':-1, 'synthwave-bass':0.1, 'rolling-bass':0.6, 'acid-303':-3.3, 'reese-bass':-1, 'sine-bass':1.5, 'fm-bass':-0.8, 'lead-80s':-2.4, 'midnight-lead':-1.7, 'supersaw':1.4, 'whistle':-2.4, 'dx-piano':-1.7, 'dream-piano':-1.4, 'tape-piano':-0.1, 'crystal-piano':-0.2, 'moonlight-piano':0.8, 'chord-80s':0.7, 'brass-80s':-0.1, 'dub-chord':-0.2, 'organ':1.5, 'bell':-6.8, 'glass-bell':-6.1, 'bronze-bowl':-3.4, 'ice-bell':-6.1, 'gamelan':-5.4, 'wind-chime':-5.3, 'music-box':-7.3, 'laser':-2.5, 'kick':1.1, 'tom':0.1, 'snare-80s':-0.7, 'bird':-3.8, 'cat':-2.4, 'frog':-2.6, 'water-drop':-1.4, 'ocean':-5.9, 'wind':-1.8, 'cricket':-5.9, 'whale':-0.5};                             // 每个音色的响度补偿（dB），tools/levels.html 量出来的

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

})();
