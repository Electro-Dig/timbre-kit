# Timbre Kit 音色包 {{VERSION}}

给 AI 和开发者看的接入说明。要用到的都在这一页，不需要读源码。仓库：https://github.com/Electro-Dig/timbre-kit

`timbre-kit.js` 一个文件，里面有 {{COUNT}} 个合成音色和一条选音色的菜单栏。在浏览器里用，没有依赖，不用构建。

分工：你的代码只管「什么时候响、响哪个音」，用哪个音色由人在菜单栏里选。

## 接入

1. 引入：`<script src="{{URL}}"></script>`。是普通脚本，不要加 `type="module"`，双击打开的本地网页也能用。要断网也能响，或者现场网络不稳（工作坊、展台），就把这个文件下载到网页旁边，写成 `src="timbre-kit.js"`。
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
<script src="{{URL}}"></script>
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
- 上面的网址一直是最新版。想固定在现在这一版，用 `https://cdn.jsdelivr.net/gh/Electro-Dig/timbre-kit@v{{VERSION}}/timbre-kit.js`。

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

{{LIST}}
