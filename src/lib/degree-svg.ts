// src/lib/degree-svg.ts
// 湖心学院毕业证 SVG 纯字符串生成器：从 /academy/ 页面原样抽取，供 academy 预览/下载与 /verify/ 预览共用，
// 保证两页证书与导出 SVG/PNG 版式完全一致。纯函数、不访问 DOM / localStorage，外部文字一律 XML 转义。
// 与原版差异仅限：四个统计数字内包了一层无定位属性的 <tspan data-cert-field="...">（textContent 与视觉像素不变），
// 以及可选的第二参 stampText：提供时在右上留白处盖一枚双线方印（「这张证被水泡过」附带水渍波纹）。

import { cleanDegreeName } from './degree-share';
import type { DegreeSharePayload } from './degree-share';

const SERIF = "'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'STSong', 'SimSun', serif";

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function dateCompact(dateStr: string): string {
  return dateStr.replace(/-/g, '');
}

/** 固定格式编号：由签发日期、已读数与彩蛋数派生，同一份记录永远得到同一个编号，不是随机数。 */
export function serialFor(dateStr: string, read: number, eggCount: number): string {
  return `LUC-${dateCompact(dateStr)}-${String(read).padStart(3, '0')}-${String(eggCount).padStart(2, '0')}`;
}

export function displayNameOf(name?: string): string {
  const cleaned = cleanDegreeName(name);
  return cleaned || '湖之读者';
}

function inscriptionFor(p: DegreeSharePayload): string {
  if (p.path === 'both') return '湖的一半与长文的尽头，都留下了你的脚步。';
  if (p.path === 'essay-sql') return '你把长文读到了尽头，又在查询里点亮了湖底的灯。';
  if (p.read >= 55) return '你已读完湖的一半，剩下的路在水上。';
  return '水上的路还长，愿你一直读下去。';
}

function charUnits(ch: string): number {
  const code = ch.codePointAt(0) || 0;
  if (code >= 0x2e80) return 1;
  if (ch === ' ') return 0.34;
  if (/[A-Z]/.test(ch)) return 0.68;
  if (/[mwMW@#%&]/.test(ch)) return 0.82;
  return 0.56;
}

function visualUnits(text: string): number {
  let sum = 0;
  for (const ch of Array.from(text)) sum += charUnits(ch);
  return Math.max(1, sum);
}

/** 八角星几何：{8/3} 星形折线与 {8/2} 两方交叠。 */
export function octagramStarPath(cx: number, cy: number, r: number): string {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i - Math.PI / 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  const order = [0, 3, 6, 1, 4, 7, 2, 5];
  return order.map((idx, i) => `${i === 0 ? 'M' : 'L'}${pts[idx][0].toFixed(2)} ${pts[idx][1].toFixed(2)}`).join(' ') + ' Z';
}

export function squarePoints(cx: number, cy: number, r: number, offsetDeg: number): string {
  const out: string[] = [];
  for (let i = 0; i < 4; i++) {
    const a = ((offsetDeg + i * 90) * Math.PI) / 180;
    out.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return out.join(' ');
}

/** 印泥颗粒：由印章文字派生的确定性伪随机微小纸色斑点，让印章有盖出来的手感，不闪烁也不影响可读性。 */
function stampFlecks(seedText: string, paperColor: string): string {
  let seed = 2166136261 >>> 0;
  for (const ch of Array.from(seedText)) {
    seed ^= ch.codePointAt(0) || 0;
    seed = Math.imul(seed, 16777619) >>> 0;
  }
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const out: string[] = [];
  for (let i = 0; i < 24; i++) {
    // 斑点优先落在边框与空白附近，少落在字心，保住印字锐利度
    const onEdge = i % 3 !== 0;
    const x = (-118 + next() * 236).toFixed(1);
    const y = onEdge ? ((next() > 0.5 ? 1 : -1) * (26 + next() * 11)).toFixed(1) : (-36 + next() * 72).toFixed(1);
    const w = (0.9 + next() * 1.8).toFixed(1);
    const h = (0.8 + next() * 1.2).toFixed(1);
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${paperColor}" fill-opacity="0.55"/>`);
  }
  return out.join('');
}

/**
 * 双线方印 SVG 片段（方角、双线框、宋体粗字、轻微盖印倾角，透明度约 0.88）。
 * 放在校徽下方、正文上方的留白区（中心 950,337），不遮校徽也不压正文。
 */
export function buildDegreeStampGroupSvg(stampText: string): string {
  const text = String(stampText || '').trim();
  if (!text) return '';
  const paperColor = '#fbfaf6';
  const isMismatch = text === '这张证被水泡过';
  const isSealed = text === '与链接一致';
  const color = isMismatch ? '#a32d2d' : isSealed ? '#0f6e56' : '#42536a';
  const units = visualUnits(text);
  const fontSize = Math.min(32, Math.max(18, Math.floor(198 / units) - 1));
  const baseline = (fontSize * 0.35).toFixed(1);

  const parts: string[] = [
    `<g data-degree-stamp="${escapeXml(text)}" transform="translate(950 334) rotate(-3)" opacity="0.88">`,
  ];

  // 水泡时先在纸面上留明显但柔和的褐黄水浸底晕与水痕圈（纵向收在印章上下的安全留白内）
  if (isMismatch) {
    parts.push(
      `<ellipse cx="-8" cy="1" rx="134" ry="39" fill="#d2ba92" fill-opacity="0.24"/>`,
      `<ellipse cx="18" cy="-3" rx="124" ry="34" fill="#c4a375" fill-opacity="0.18"/>`,
      `<ellipse cx="4" cy="0" rx="142" ry="40" fill="none" stroke="#8f6d43" stroke-width="1.5" stroke-opacity="0.5" stroke-dasharray="62 12 34 16 86 14"/>`,
    );
  }

  parts.push(
    `<rect x="-124" y="-42" width="248" height="84" fill="none" stroke="${color}" stroke-width="3"/>`,
    `<rect x="-117" y="-35" width="234" height="70" fill="none" stroke="${color}" stroke-width="1.3"/>`,
    `<text data-degree-stamp-text="1" x="0" y="${baseline}" text-anchor="middle" font-family="${SERIF}" font-size="${fontSize}" font-weight="700" letter-spacing="2" fill="${color}">${escapeXml(text)}</text>`,
    stampFlecks(text, paperColor),
  );

  if (isMismatch) {
    // 淡褐水渍波浪线横向伸出印章左右框外穿过纸面，纵向保持在安全留白带内
    parts.push(
      `<path d="M-154 -12 Q-126 -19 -98 -12 T-42 -12 T14 -12 T70 -12 T126 -12 L154 -12" fill="none" stroke="#8a673c" stroke-width="2.3" stroke-opacity="0.62"/>`,
      `<path d="M-154 2 Q-126 -5 -98 2 T-42 2 T14 2 T70 2 T126 2 L154 2" fill="none" stroke="#846237" stroke-width="2" stroke-opacity="0.54"/>`,
      `<path d="M-154 16 Q-126 9 -98 16 T-42 16 T14 16 T70 16 T126 16 L154 16" fill="none" stroke="#9b7a50" stroke-width="2.3" stroke-opacity="0.46"/>`,
    );
  }

  parts.push('</g>');
  return parts.join('\n');
}

export function buildDegreeSvg(p: DegreeSharePayload, stampText?: string): string {
  const W = 1200;
  const H = 760;
  const ink = '#0b1e36';
  const bodyInk = '#1a2634';
  const muted = '#42536a';
  const purple = '#534ab7';
  const paper = '#fbfaf6';
  const boxFill = '#f4f2fc';
  const boxLine = '#c9c2ec';
  const hairline = '#d6dfeb';
  const serif = "'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'STSong', 'SimSun', serif";
  const sans = "'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', 'Hiragino Sans GB', sans-serif";
  const mono = "Consolas, 'Liberation Mono', 'Courier New', monospace";
  const esc = escapeXml;

  const nameText = displayNameOf(p.name);
  const units = visualUnits(nameText);
  const nameFontSize = Math.min(58, Math.max(30, Math.floor(936 / units)));
  const serial = serialFor(p.date, p.read, p.eggs.length);
  const inscription = inscriptionFor(p);
  const altText = `湖心学院毕业证：持证人 ${nameText}，已读 ${p.read} / 110，长文 ${p.article} / 19，SQL ${p.sql} / 15，彩蛋 ${p.eggs.length} / 12，签发日期 ${p.date}，编号 ${serial}${stampText ? `，核验印章 ${stampText}` : ''}。`;

  const stats: Array<{ label: string; num: string; suffix: string; field: 'read' | 'article' | 'sql' | 'eggs' }> = [
    { label: '总已读 / READ', num: String(p.read), suffix: ' / 110', field: 'read' },
    { label: '原创长文 / ESSAY', num: String(p.article), suffix: ' / 19', field: 'article' },
    { label: 'SQL 跑通 / SQL', num: String(p.sql), suffix: ' / 15', field: 'sql' },
    { label: '彩蛋点亮 / EGGS', num: String(p.eggs.length), suffix: ' / 12', field: 'eggs' },
  ];

  const statBoxes = stats.map(({ label, num, suffix, field }, i) => {
    const x = 112 + i * 248;
    return [
      `<rect x="${x}" y="438" width="232" height="110" fill="${boxFill}" stroke="${boxLine}" stroke-width="1"/>`,
      `<rect x="${x}" y="438" width="232" height="4" fill="${purple}"/>`,
      `<text x="${x + 18}" y="473" font-family="${mono}" font-size="13" font-weight="700" letter-spacing="1" fill="${muted}">${esc(label)}</text>`,
      `<text x="${x + 18}" y="525" font-family="${mono}" font-size="35" font-weight="700" fill="${ink}"><tspan data-cert-field="${field}">${esc(num)}</tspan>${esc(suffix)}</text>`,
    ].join('');
  }).join('');

  // 右侧 faint 同心水波纹几何（画在正文底层，不抢文字对比度）
  const rippleRings = [56, 92, 128, 164].map((r) =>
    `<circle cx="1052" cy="344" r="${r}" fill="none" stroke="#e6e1f8" stroke-width="1.2"/>`
  ).join('');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(altText)}">`,
    `<defs>`,
    `<pattern id="degree-paper-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M 24 0 L 0 0 0 24" fill="none" stroke="#dde4ee" stroke-width="1"/></pattern>`,
    `<pattern id="degree-card-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M 24 0 L 0 0 0 24" fill="none" stroke="#f1effa" stroke-width="1"/></pattern>`,
    `</defs>`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#e9eef5"/>`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#degree-paper-grid)"/>`,
    `<rect x="28" y="28" width="1144" height="704" fill="${paper}" stroke="${ink}" stroke-width="2"/>`,
    `<rect x="40" y="40" width="1120" height="680" fill="url(#degree-card-grid)" stroke="${purple}" stroke-width="1"/>`,
    `<rect x="47" y="47" width="1106" height="666" fill="none" stroke="${hairline}" stroke-width="1"/>`,
    `<rect x="28" y="28" width="10" height="704" fill="${purple}"/>`,
    `<line x1="82" y1="70" x2="82" y2="690" stroke="${hairline}" stroke-width="1"/>`,
    `<text transform="translate(64, 676) rotate(-90)" font-family="${mono}" font-size="12" letter-spacing="3" fill="${purple}">ACADEMY OF THE LAKE CENTER · LIYENIA</text>`,
    `<path d="M28 68 V28 H68 M1132 28 H1172 V68 M28 692 V732 H68 M1132 732 H1172 V692" fill="none" stroke="${purple}" stroke-width="3"/>`,
    rippleRings,
    `<text x="112" y="96" font-family="${mono}" font-size="13" font-weight="700" letter-spacing="2.2" fill="${purple}">LIYENIA · DEGREE OF THE LAKE CENTER</text>`,
    `<text x="1088" y="96" text-anchor="end" font-family="${sans}" font-size="14" letter-spacing="1" fill="${muted}">湖之利耶尼亚 · 湖心</text>`,
    `<line x1="112" y1="112" x2="1088" y2="112" stroke="${ink}" stroke-width="2"/>`,
    `<line x1="112" y1="117" x2="1088" y2="117" stroke="${ink}" stroke-width="1"/>`,
    `<text x="112" y="164" font-family="${mono}" font-size="13" letter-spacing="2" fill="${purple}">湖心学院 · 学位证明</text>`,
    `<text x="110" y="232" font-family="${serif}" font-size="62" font-weight="700" letter-spacing="3" fill="${ink}">湖心学院 · 毕业证</text>`,
    `<g aria-hidden="true">`,
    `<circle cx="990" cy="206" r="74" fill="#f4f2fc" stroke="${ink}" stroke-width="2"/>`,
    `<circle cx="990" cy="206" r="67" fill="none" stroke="${purple}" stroke-width="1.2"/>`,
    `<polygon points="${squarePoints(990, 206, 46, -90)}" fill="none" stroke="${ink}" stroke-width="1.6"/>`,
    `<polygon points="${squarePoints(990, 206, 46, -45)}" fill="none" stroke="${ink}" stroke-width="1.6"/>`,
    `<path d="${octagramStarPath(990, 206, 56)}" fill="none" stroke="${purple}" stroke-width="1" stroke-opacity="0.7"/>`,
    `<circle cx="990" cy="206" r="24" fill="${purple}"/>`,
    `<text x="990" y="214" text-anchor="middle" font-family="${serif}" font-size="22" font-weight="700" fill="#ffffff">湖</text>`,
    `</g>`,
    `<text x="112" y="286" font-family="${mono}" font-size="13" letter-spacing="2" fill="${muted}">持证人落款 / ISSUED TO</text>`,
    `<text data-degree-name="1" x="112" y="354" font-family="${serif}" font-size="${nameFontSize}" font-weight="700" fill="${ink}">${esc(nameText)}</text>`,
    `<line x1="112" y1="374" x2="650" y2="374" stroke="${purple}" stroke-width="1.5"/>`,
    `<rect x="112" y="370" width="8" height="8" fill="${purple}"/>`,
    `<text x="112" y="412" font-family="${serif}" font-size="21" fill="${bodyInk}">已在利耶尼亚读完一段长路，特发此证，以志湖心。落款只写你愿意公开的名字，证书随链接同行。</text>`,
    statBoxes,
    `<rect x="112" y="588" width="8" height="8" fill="${purple}"/>`,
    `<line x1="128" y1="592" x2="186" y2="592" stroke="${purple}" stroke-width="1.5"/>`,
    `<text x="202" y="600" font-family="${serif}" font-size="24" letter-spacing="1" fill="${bodyInk}">${esc(inscription)}</text>`,
    `<line x1="112" y1="630" x2="1088" y2="630" stroke="#b9c7d9" stroke-width="1"/>`,
    `<text x="112" y="658" font-family="${mono}" font-size="12.5" letter-spacing="1" fill="${muted}">签发日期 / ISSUED</text>`,
    `<text x="112" y="686" font-family="${mono}" font-size="18" font-weight="700" fill="${ink}">${esc(p.date)}</text>`,
    `<text x="390" y="658" font-family="${mono}" font-size="12.5" letter-spacing="1" fill="${muted}">证书编号 / NO.</text>`,
    `<text x="390" y="686" font-family="${mono}" font-size="18" font-weight="700" fill="${purple}">${esc(serial)}</text>`,
    `<text x="1088" y="658" text-anchor="end" font-family="${sans}" font-size="13" fill="${muted}">湖心学院 · 湖之利耶尼亚</text>`,
    `<text x="1088" y="686" text-anchor="end" font-family="${sans}" font-size="12" fill="${muted}">只记阅读，不记真名 · 链接分享</text>`,
    stampText ? buildDegreeStampGroupSvg(stampText) : '',
    `</svg>`,
  ].filter((line) => line !== '').join('\n');
}
