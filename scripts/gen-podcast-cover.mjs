// scripts/gen-podcast-cover.mjs
// 生成 1400×1400 的播客封面 public/podcast-cover.png。
// 只在想重做封面时运行：node scripts/gen-podcast-cover.mjs（需要本机存在中文字体）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'public', 'podcast-cover.png');
const FONT_CANDIDATES = [
  process.env.OG_FONT_CN,
  'C:/Windows/Fonts/simhei.ttf',
  '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
  '/System/Library/Fonts/PingFang.ttc',
].filter(Boolean);
const fontPath = FONT_CANDIDATES.find((p) => fs.existsSync(p));
if (!fontPath) {
  console.error('找不到中文字体；可通过 OG_FONT_CN 指定 ttf/otf 路径。');
  process.exit(1);
}
const fontData = fs.readFileSync(fontPath);
const INK = '#eaf3ff';
const SUB = '#a9c0d8';
const BAR = ['#c94f4f', '#8a7cfc', '#4f9be8', '#d4953a', '#2aa184'];

const vdom = {
  type: 'div',
  props: {
    style: {
      width: '1400px', height: '1400px', display: 'flex', flexDirection: 'column',
      background: '#081524', color: INK, fontFamily: 'SimHei', position: 'relative',
      padding: '86px 92px', boxSizing: 'border-box',
      backgroundColor: '#081524',
      backgroundImage: 'linear-gradient(rgba(159,224,255,.10) 1px, transparent 1px), linear-gradient(90deg, rgba(159,224,255,.10) 1px, transparent 1px)',
      backgroundSize: '48px 48px',
    },
    children: [
      { type: 'div', props: { style: { display: 'flex', gap: '0', height: '18px', width: '100%', marginBottom: '64px' }, children: BAR.map((c, i) => ({ type: 'div', props: { style: { flex: [6, 4, 6, 8, 9][i], background: c } } })) } },
      { type: 'div', props: { style: { display: 'flex', fontSize: '34px', color: SUB, letterSpacing: '3px', marginBottom: '52px' }, children: 'LIYENIA RADIO / PODCAST' } },
      { type: 'div', props: { style: { display: 'flex', fontSize: '188px', fontWeight: 700, lineHeight: 1.12, letterSpacing: '6px' }, children: '湖上\n电台' } },
      { type: 'div', props: { style: { display: 'flex', marginTop: '64px', fontSize: '46px', lineHeight: 1.6, color: SUB, maxWidth: '1080px' }, children: '原创长文 · 语音版连播' } },
      { type: 'div', props: { style: { display: 'flex', marginTop: '26px', fontSize: '34px', lineHeight: 1.6, color: SUB }, children: '没有路标的湖，也没有推荐流。' } },
      { type: 'div', props: { style: { display: 'flex', position: 'absolute', left: '92px', right: '92px', bottom: '82px', borderTop: '2px solid rgba(159,224,255,.35)', paddingTop: '26px', justifyContent: 'space-between', fontSize: '30px', color: SUB }, children: [
        { type: 'div', props: { style: { display: 'flex' }, children: '湖之利耶尼亚' } },
        { type: 'div', props: { style: { display: 'flex' }, children: 'weathercore.cc.cd' } },
      ] } },
      { type: 'div', props: { style: { display: 'flex', position: 'absolute', right: '92px', top: '190px', width: '260px', height: '260px', borderRadius: '130px', border: '3px solid rgba(159,224,255,.35)' } } },
      { type: 'div', props: { style: { display: 'flex', position: 'absolute', right: '142px', top: '240px', width: '160px', height: '160px', borderRadius: '80px', border: '3px dashed rgba(159,224,255,.5)' } } },
    ],
  },
};

const svg = await satori(vdom, {
  width: 1400, height: 1400,
  fonts: [{ name: 'SimHei', data: fontData, weight: 400, style: 'normal' }, { name: 'SimHei', data: fontData, weight: 700, style: 'normal' }],
});
const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1400 } }).render().asPng();
fs.writeFileSync(outFile, png);
console.log('已写入', path.relative(root, outFile), png.length, 'bytes');
