# 音色包 Timbre Kit

给网页加声音用的音色包。一个 js 文件，里面有 {{COUNT}} 个合成音色和一条选音色的菜单栏。你的网页只管什么时候响，用哪个音色在菜单栏里点。

在线试用：<https://electro-dig.github.io/timbre-kit/>

![菜单栏展开了「铺底」这个音色库](docs/menu.png)

One JS file with {{COUNT}} synth sounds and a menu bar for picking them. Your page decides when to play a note; people pick the sound from the menu. Made for sensors, MIDI boxes and small web instruments. The menu is in Chinese; every sound also has an English ID.

## 让你的 AI 用它

把这句话和你想做的东西一起发给它：

> 给网页加声音，用 Timbre Kit 这个音色包。先把说明 https://electro-dig.github.io/timbre-kit/README.md 的原文读完，别只看摘要，再照着接。

它打不开网址的话，在[试用页](https://electro-dig.github.io/timbre-kit/)右下角点「复制给 AI 的说明」，把说明贴给它。

下面从「接入」到「音色清单」是写给 AI 和开发者的。分工是：你的代码只管「什么时候响、响哪个音」，用哪个音色由人在菜单栏里选。

{{GUIDE}}

## 改这个音色包

源码在 `src/`，没有依赖。改完打包（要装 Node）：

```bash
node tools/build.mjs
```

根目录的 `timbre-kit.js`、`index.html`、`example.html` 和这份 README 都是打包出来的，不要直接改。

| 文件 | 内容 |
| --- | --- |
| `src/engine.js` | 合成引擎 |
| `src/presets.js` | {{COUNT}} 个音色的参数 |
| `src/kit.js` | 出声、菜单栏、收 MIDI、对外的接口 |
| `src/levels.json` | 每个音色的响度补偿 |
| `src/guide.md`、`src/readme.md`、`src/index.html` | 接入说明、README、试用页的模板 |

加一个音色：在 `src/presets.js` 里加一条，到 `src/kit.js` 的 `IDS` 里给它起一个英文 ID，打包。然后双击打开 `tools/levels.html` 量响度，把结果存成 `src/levels.json`，再打包一次。

## 许可

[MIT](LICENSE)。粉噪声的滤波系数来自 Paul Kellet 发在 music-dsp 邮件组的近似算法。
