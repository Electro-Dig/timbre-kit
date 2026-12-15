// 打包：src/ → 根目录
//   timbre-kit.js   一个文件：开头是接入说明，后面是引擎、音色表、菜单栏
//   README.md       src/readme.md 里嵌进 src/guide.md
//   example.html    接入说明里的那个例子，引用旁边的 timbre-kit.js
//   index.html      试用页
// 用法：node tools/build.mjs      改了 src/ 之后重新跑一次
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const URL_JS = 'https://electro-dig.github.io/timbre-kit/timbre-kit.js', REPO = 'https://github.com/Electro-Dig/timbre-kit';
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = p => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const out = (p, s) => { writeFileSync(join(ROOT, p), s); console.log(p, (Buffer.byteLength(s) / 1024).toFixed(1) + ' KB'); };
const fail = m => { console.error('打包失败：' + m); process.exit(1); };

// window 在包里是个空对象：引擎挂在它上面，不碰引用方页面的全局变量
const levels = JSON.parse(read('src/levels.json'));
const body = `(function () {\nvar window = {};\n\n${read('src/engine.js')}\n${read('src/presets.js')}\n${read('src/kit.js').replace('__LEVELS__', () => JSON.stringify(levels).replaceAll('"', "'").replaceAll(',', ', '))}\n})();\n`;

// 在没有网页的环境里跑一遍，取出真实的音色清单，说明就不会和代码对不上
const box = { console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, performance };
vm.createContext(box);
vm.runInContext(body, box, { filename: 'timbre-kit.js' });
const T = box.Timbre, list = T.list();
const bad = list.filter(s => !s.id || s.id === 'undefined' || !/^[a-z0-9-]+$/.test(s.id));
if (bad.length) fail('这些音色还没有英文 ID，去 src/kit.js 的 IDS 里补：' + bad.map(s => s.name).join('、'));
const ids = list.map(s => s.id), dup = ids.filter((x, i) => ids.indexOf(x) !== i);
if (dup.length) fail('ID 重复：' + dup.join('、'));

const patches = new Map();
{ const w = { window: {} }; w.window.window = w.window; vm.createContext(w); vm.runInContext(read('src/engine.js') + read('src/presets.js'), w); for (const p of w.window.TS.PRESETS) patches.set(p.name, w.window.TS.makePatch(p)); }
const miss = ids.filter(x => !(x in levels));
if (miss.length) console.warn('还没有量过响度，先按 0 处理（双击打开 tools/levels.html 重量一遍）：' + miss.join('、'));
if (patches.size !== list.length) fail(`音色数对不上：presets.js 里 ${patches.size}，包里 ${list.length}`);

const groups = new Map();
for (const s of list) { if (!groups.has(s.libName)) groups.set(s.libName, []); groups.get(s.libName).push(s); }
const tag = s => { const a = patches.get(s.name).ampEnv.a; return (s.hold ? '按' : '点') + (a >= .3 ? `，起音 ${+a.toFixed(1)} 秒` : ''); };
const LIST = [...groups].map(([n, ss]) => `**${n}**（库 ID \`${ss[0].lib}\`）：` + ss.map(s => `\`${s.id}\` ${s.name}（${tag(s)}）`).join('，') + '。').join('\n\n');

const fill = s => {
  s = s.replaceAll('{{VERSION}}', T.version).replaceAll('{{COUNT}}', list.length).replaceAll('{{URL}}', URL_JS).replaceAll('{{LIST}}', () => LIST);
  if (/\{\{(?!GUIDE)/.test(s)) fail('模板里还有没填上的占位：' + s.match(/\{\{(?!GUIDE)[^}]*\}\}/));
  return s;
};
const guide = fill(read('src/guide.md')).trim() + '\n';
if (guide.includes('*/')) fail('接入说明里不能有 */，它要放进脚本开头的注释');
const ex = guide.match(/```html\n([\s\S]*?)```/);
if (!ex) fail('接入说明里没有找到 html 例子');

out('timbre-kit.js', `/*! Timbre Kit ${T.version} | MIT | ${REPO}\n\n${guide}*/\n${body}`);
out('README.md', fill(read('src/readme.md')).replace('{{GUIDE}}', () => guide.slice(guide.indexOf('\n## ')).trim()));
out('example.html', ex[1].replace(`src="${URL_JS}"`, 'src="timbre-kit.js"'));
out('index.html', fill(read('src/index.html')).replace('{{GUIDE}}', () => guide.replaceAll('</script', '<\\/script')));
console.log(`${list.length} 个音色，${groups.size} 个库；接入说明 ${guide.length} 字`);
