// src/lib/collage.ts
// 剪报机（/articles/play/）的纯函数逻辑：
// 只从 19 篇长文的真实原文里剪取句子，不做任何改写或 AI 生成。
// 抽句、换一句、整首重拼（尊重锁定行）、行数伸缩、复制文本与导出 SVG 卡片都集中在这里，方便脱离 DOM 单测。

import { extractArticleSentences } from './sentences';
import type { Article } from '../data/articles';

export interface CollageItem {
  /** 原句纯文本（与原文逐字一致，仅去掉 Markdown 标记）。 */
  text: string;
  /** 来源文章 slug。 */
  slug: string;
  /** 来源文章标题。 */
  title: string;
  /** 已在 article.plain 里验证过的原样子串，用于 ?phrase= 跳回原文段落。 */
  phrase?: string;
}

export interface CollageGroup {
  slug: string;
  title: string;
  items: CollageItem[];
}

export interface CollageBank {
  /** 按文章分组的句子池（只有具备可用句子的文章才会成为一组）。 */
  groups: CollageGroup[];
  /** 全部可用句子总数。 */
  total: number;
}

type Rng = () => number;

type ArticleLike = Pick<Article, 'slug' | 'title' | 'raw' | 'plain'>;

const MIN_LEN = 8;
const MAX_LEN = 40;

const ENTITY_MAP: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#39': "'",
};

function decodeBasicEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]*);/gi, (match, name: string) => {
    const key = name.toLowerCase();
    if (ENTITY_MAP[key] !== undefined) return ENTITY_MAP[key];
    if (key.startsWith('#x')) {
      const code = Number.parseInt(key.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (key.startsWith('#')) {
      const code = Number.parseInt(key.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return match;
  });
}

/** 单句表面清洗：只去 Markdown/实体残留，不改写任何字词顺序。 */
function tidyCandidate(rawSentence: string): string {
  return decodeBasicEntities(rawSentence)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/^\s*(?:[-*+•·]\s+|(?:\d{1,2})[.)]\s+)/, '')
    .replace(/^[，,、：:；;\s]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isCleanPoemLine(text: string): boolean {
  const chars = Array.from(text);
  if (chars.length < MIN_LEN || chars.length > MAX_LEN) return false;
  const han = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  if (han < 6 || !/[\u4e00-\u9fff]/.test(text)) return false;
  // UI 与导出图统一不出现 em dash；原文里的破折号句留给正文阅读即可
  if (text.includes('—')) return false;
  if (/关键词\s*[:：]/.test(text)) return false;
  if (/https?:\/\/|www\.|\.com\b|\.cn\b/i.test(text)) return false;
  if (/[`#*_{}<>\[\]\\|~]/.test(text)) return false;
  if (/^\s*[#>+-]\s*/.test(text)) return false;
  if (/^[0-9.\-\s:%]+$/.test(text)) return false;
  // 排除明显的代码表达式残留（正常散文不会出现的组合）
  if (/=>|\{\s*\}|;\s*$|\(\s*\)\s*;|console\.|function\s+\w+|import\s+\w+/.test(text)) return false;
  return true;
}

/**
 * 取一个 10–14 字的原样子串作为 phrase，且保证「不含任何空白字符」：
 * - plain 在清洗时把空白（含全角空格 U+3000）统一成了半角空格，而浏览器 DOM textContent 保留原空白；
 * - 不含空白的 phrase 若在 plain 中存在，就必然没有跨过标签替换产生的空格，因此在 DOM 段落 textContent 里同样逐字存在；
 * - 实在找不到 8 字以上的无空白中文片段时返回 undefined，由 sourceHref 退回纯 /articles/<slug>/。
 */
export function phraseForText(text: string): string | undefined {
  const run10 = text.match(/[\u4e00-\u9fff]{10,14}/);
  if (run10 && run10[0]) return run10[0];
  const run8 = text.match(/[\u4e00-\u9fff]{8,9}/);
  if (run8 && run8[0]) return run8[0];
  // 非汉字与汉字混排但没有 8 连汉字时：取一段不含空白的原样子串前 12 码点
  for (const segment of text.split(/\s+/)) {
    const segChars = Array.from(segment);
    if (segChars.length >= 10) {
      const cand = segChars.slice(0, 12).join('');
      if (/[\u4e00-\u9fff]/.test(cand) && !/\s/.test(cand)) return cand;
    }
  }
  return undefined;
}

/** 生成带来源定位的来源链接；有可靠 phrase 时附带 ?phrase=。 */
export function sourceHref(item: Pick<CollageItem, 'slug' | 'phrase'>): string {
  const base = `/articles/${encodeURIComponent(item.slug)}/`;
  if (item.phrase) return `${base}?phrase=${encodeURIComponent(item.phrase)}`;
  return base;
}

/**
 * 构建剪报句子池：19 篇长文各自成组。
 * 严格优先保留「整条句子都是 article.plain 子串」的干净句，保证一字未改、可跳原文高亮。
 */
export function buildCollageBank(articles: Array<ArticleLike>): CollageBank {
  const groups: CollageGroup[] = [];
  for (const article of articles) {
    const plain = article.plain || '';
    const buckets = [
      extractArticleSentences(article.raw, { minLen: MIN_LEN, maxLen: MAX_LEN }),
      // 若某篇可用句很少，放宽上限到 44 字兜底，仍受 isCleanPoemLine 的 8–40 与字符过滤约束
      extractArticleSentences(article.raw, { minLen: MIN_LEN, maxLen: 44 }),
    ];
    const seen = new Set<string>();
    const items: CollageItem[] = [];
    for (const bucket of buckets) {
      for (const candidate of bucket) {
        const text = tidyCandidate(candidate);
        if (seen.has(text)) continue;
        if (!isCleanPoemLine(text)) continue;
        // 必须在纯文本原文里逐字存在；极少数跨内联标签导致 plain 多空格的句子走二次校验
        const inPlain = plain.includes(text);
        if (!inPlain) continue;
        seen.add(text);
        const rawPhrase = phraseForText(text);
        const phrase = rawPhrase && plain.includes(rawPhrase) ? rawPhrase : undefined;
        items.push(phrase ? { text, slug: article.slug, title: article.title, phrase } : { text, slug: article.slug, title: article.title });
      }
      if (items.length >= 24) break;
    }
    if (items.length) groups.push({ slug: article.slug, title: article.title, items });
  }
  return { groups, total: groups.reduce((sum, g) => sum + g.items.length, 0) };
}

/** 可复现的轻量随机数（SSR 初始诗用固定种子，构建/刷新输出稳定且无 hydrate 偏差）。 */
export function createSeededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRandom<T>(list: readonly T[], rng: Rng): T {
  return list[Math.floor(rng() * list.length) % list.length];
}

function shuffleInPlace<T>(list: T[], rng: Rng): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/**
 * 从候选组列表里挑一句不与 usedTexts 重复的话。
 * 先随机尝试若干次保持随机感，再兜底遍历打乱后的候选，避免小池子死循环。
 */
function drawFromGroups(
  groups: readonly CollageGroup[],
  usedTexts: Set<string>,
  rng: Rng,
  forbidText?: string,
): CollageItem | null {
  const viableGroups = groups.filter((g) => g.items.length > 0);
  if (!viableGroups.length) return null;

  for (let attempt = 0; attempt < 24; attempt++) {
    const group = pickRandom(viableGroups, rng);
    const item = pickRandom(group.items, rng);
    if (!usedTexts.has(item.text) && item.text !== forbidText) return item;
  }

  // 兜底：把所有候选打散后顺序扫描一遍，找到第一条未使用且不等于禁用句的
  const pool = shuffleInPlace(viableGroups.flatMap((g) => g.items), rng);
  for (const item of pool) {
    if (!usedTexts.has(item.text) && item.text !== forbidText) return item;
  }
  // 池子极小、所有句子都已出现时：保证不死循环，放宽 usedTexts 但仍尽量换掉 forbidText
  if (forbidText !== undefined) {
    const alt = pool.find((item) => item.text !== forbidText);
    if (alt) return alt;
  }
  return pool[0] ?? null;
}

/** 整首新拼：先随机抽 N 篇不同文章，再各抽一句，默认一行一篇不同出处。 */
export function composePoem(bank: CollageBank, count: number, rng: Rng = Math.random): CollageItem[] {
  const size = Math.max(0, Math.floor(count));
  if (size === 0 || bank.groups.length === 0) return [];
  const shuffledGroups = shuffleInPlace(bank.groups.filter((g) => g.items.length > 0), rng);
  const picked: CollageItem[] = [];
  const usedTexts = new Set<string>();
  for (let i = 0; i < size; i++) {
    // 优先从未用过的文章组里抽，用完一轮再允许重复文章
    const freshGroups = shuffledGroups.filter((g) => !picked.some((p) => p.slug === g.slug));
    const item = drawFromGroups(freshGroups.length ? freshGroups : shuffledGroups, usedTexts, rng);
    if (!item) break;
    picked.push(item);
    usedTexts.add(item.text);
  }
  return picked;
}

/** 与 buildCollageLines 命名对应的便捷入口：建池并抽一首初始诗。 */
export function buildCollageLines(
  articles: Array<ArticleLike>,
  count = 5,
  rng: Rng = createSeededRng(20261228),
): { bank: CollageBank; initial: CollageItem[] } {
  const bank = buildCollageBank(articles);
  return { bank, initial: composePoem(bank, count, rng) };
}

/**
 * 换一句（只换 index 这一行，其它行与锁定状态原样保留）：
 * 1. 优先换成「其它行里尚未出现的文章」的句子，让一首诗不断遇见新的出处；
 * 2. 若新文章都抽不出新句，再退到任意其它文章或同篇的另一句；
 * 3. 逻辑上保证不与本行原句相同（池子里还有别的句子时一次点击必变），也不与其它行重复。
 */
export function replaceLine(
  bank: CollageBank,
  lines: readonly CollageItem[],
  index: number,
  rng: Rng = Math.random,
): CollageItem[] {
  if (index < 0 || index >= lines.length || bank.groups.length === 0) return [...lines];
  const current = lines[index];
  const otherTexts = new Set<string>();
  const otherSlugs = new Set<string>();
  lines.forEach((line, i) => {
    if (i !== index) {
      otherTexts.add(line.text);
      otherSlugs.add(line.slug);
    }
  });

  const freshGroups = bank.groups.filter((g) => !otherSlugs.has(g.slug) && g.slug !== current.slug);
  const item =
    drawFromGroups(freshGroups, otherTexts, rng, current.text) ||
    drawFromGroups(bank.groups.filter((g) => g.slug !== current.slug), otherTexts, rng, current.text) ||
    drawFromGroups(bank.groups, otherTexts, rng, current.text);

  if (!item || item.text === current.text) return [...lines];
  const next = [...lines];
  next[index] = item;
  return next;
}

/**
 * 整首重拼：锁住的行一字不动；未锁定的行优先从「当前诗里还没出现的文章」抽新句，
 * 尽量让每一版新诗依旧保持「一行一篇」的剪报感。
 */
export function remixPoem(
  bank: CollageBank,
  lines: readonly CollageItem[],
  locked: readonly boolean[],
  rng: Rng = Math.random,
): CollageItem[] {
  if (!bank.groups.length) return [...lines];
  const next: CollageItem[] = [...lines];
  const unlockedIdx = lines.map((_, i) => i).filter((i) => !locked[i]);
  // 逐个填入空位：只看已确定的行（锁定行 + 前面已重抽的新行），避免同一版内重复句子与重复出处
  for (const i of unlockedIdx) {
    const committedTexts = new Set<string>();
    const committedSlugs = new Set<string>();
    next.forEach((line, j) => {
      if (locked[j] || j < i) {
        committedTexts.add(line.text);
        committedSlugs.add(line.slug);
      }
    });

    const freshGroups = bank.groups.filter((g) => !committedSlugs.has(g.slug));
    const drawn =
      drawFromGroups(freshGroups, committedTexts, rng) ||
      drawFromGroups(bank.groups, committedTexts, rng);
    if (drawn) next[i] = drawn;
  }
  return next;
}

/**
 * 切换诗行数（4 / 5 / 6）：保留前 min(原行数, 新行数) 行不动（含锁定状态），
 * 行数变多时用尚未在诗里出现的文章补足新行。
 */
export function resizePoem(
  bank: CollageBank,
  lines: readonly CollageItem[],
  locked: readonly boolean[],
  count: number,
  rng: Rng = Math.random,
): { lines: CollageItem[]; locked: boolean[] } {
  const target = Math.max(1, Math.floor(count));
  const keptLines = lines.slice(0, target).map((l) => ({ ...l }));
  const keptLocked = locked.slice(0, keptLines.length).map(Boolean);
  while (keptLocked.length < keptLines.length) keptLocked.push(false);

  if (keptLines.length < target && bank.groups.length > 0) {
    const usedTexts = new Set(keptLines.map((l) => l.text));
    while (keptLines.length < target) {
      const currentSlugs = new Set(keptLines.map((l) => l.slug));
      const freshGroups = bank.groups.filter((g) => !currentSlugs.has(g.slug));
      const item =
        drawFromGroups(freshGroups, usedTexts, rng) ||
        drawFromGroups(bank.groups, usedTexts, rng);
      if (!item) break;
      keptLines.push(item);
      keptLocked.push(false);
      usedTexts.add(item.text);
    }
  }
  return { lines: keptLines, locked: keptLocked };
}

/** 去重后的来源标题列表（按在诗里首次出现的顺序）。 */
export function poemSourceTitles(lines: readonly Pick<CollageItem, 'title'>[]): string[] {
  return [...new Set(lines.map((l) => l.title).filter(Boolean))];
}

/** 复制到剪贴板的干净文本：诗句 + 空行 + 一行来源小注（可选）。 */
export function formatPoemForCopy(lines: readonly Pick<CollageItem, 'text' | 'title'>[], includeSources = true): string {
  const body = lines.map((l) => l.text).join('\n');
  if (!includeSources) return body;
  const titles = poemSourceTitles(lines);
  if (!titles.length) return body;
  return `${body}\n\n句子均摘自《湖之利耶尼亚》长文：${titles.join(' · ')}`;
}

/** XML 五字符转义，所有进入 SVG 的动态字符串都必须经过它。 */
export function escapeXml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** 用 formatToParts 拼出 Asia/Shanghai 时区的 YYYY-MM-DD，避免依赖 en-CA 区域格式细节。 */
export function shanghaiDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const CJK_PUNCT_END = new Set(Array.from('，。！？、；：,.!?;:）)】]》”’」』…·'));
const CJK_OPEN_QUOTE = new Set(Array.from('《“‘（(【[「『'));
const GOOD_BREAK_AFTER = new Set(Array.from('，、；：,; '));

function charWidth(ch: string, fontSize: number): number {
  if (/\s/.test(ch)) return fontSize * 0.32;
  const code = ch.codePointAt(0) ?? 0;
  if (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0x3000 && code <= 0x303f) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x2018 && code <= 0x2026)
  ) {
    return fontSize * 1.02;
  }
  if (ch >= 'A' && ch <= 'Z') return fontSize * 0.68;
  if (ch >= 'a' && ch <= 'z') return fontSize * 0.56;
  if (ch >= '0' && ch <= '9') return fontSize * 0.58;
  return fontSize * 0.52;
}

export function measureTextWidth(text: string, fontSize: number): number {
  let w = 0;
  for (const ch of Array.from(text)) w += charWidth(ch, fontSize);
  return w;
}

/**
 * 按估算像素宽度折行（码点级，不拆代理对）：
 * - 能放进一行就不折；
 * - 需要折两行时优先在逗号/顿号/分号等自然停顿处均衡断开，避免「一长行 + 两字孤尾」；
 * - 更长文本（如底部来源列表）走贪心折行并做避头点处理，行首不留「·」或标点。
 */
export function wrapSvgText(text: string, maxWidth: number, fontSize: number): string[] {
  const clean = text.trim();
  const chars = Array.from(clean);
  const n = chars.length;
  if (!n) return [''];
  if (measureTextWidth(clean, fontSize) <= maxWidth) return [clean];

  // 前缀宽度表，方便 O(1) 计算任意切点的两段宽度
  const prefix = new Array<number>(n + 1).fill(0);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + charWidth(chars[i], fontSize);
  const totalW = prefix[n];

  if (totalW <= maxWidth * 2.05) {
    let bestIdx = -1;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let i = 2; i <= n - 2; i++) {
      const prevCh = chars[i - 1];
      const nextCh = chars[i];
      // 硬约束：第二行不以空格/收尾标点开头，第一行不以开书名号/引号结尾
      if (nextCh === ' ' || CJK_PUNCT_END.has(nextCh) || CJK_OPEN_QUOTE.has(prevCh)) continue;
      const w1 = prefix[i];
      const w2 = totalW - prefix[i];
      if (w1 > maxWidth + fontSize * 0.4 || w2 > maxWidth + fontSize * 0.4) continue;
      let score = Math.abs(w1 - w2);
      if (GOOD_BREAK_AFTER.has(prevCh)) score -= fontSize * 5.5;
      if (prevCh === ' ') score -= fontSize * 2;
      const minChars = Math.min(i, n - i);
      if (minChars < 5) score += fontSize * 12 * (5 - minChars);
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx > 0) {
      const l1 = chars.slice(0, bestIdx).join('').trimEnd();
      const l2 = chars.slice(bestIdx).join('').trimStart();
      if (l1 && l2) return [l1, l2];
    }
  }

  const lines: string[] = [];
  let start = 0;
  while (start < n) {
    while (start < n && chars[start] === ' ') start++;
    if (start >= n) break;
    let w = 0;
    let end = start;
    while (end < n) {
      const cw = charWidth(chars[end], fontSize);
      if (end > start && w + cw > maxWidth) break;
      w += cw;
      end++;
    }
    // 避头点：下一行（跳过空格后）若以收尾标点或间隔号开头，把它回拉到当前行尾
    while (end < n) {
      let k = end;
      while (k < n && chars[k] === ' ') k++;
      if (k < n && CJK_PUNCT_END.has(chars[k])) end = k + 1;
      else break;
    }
    const lineStr = chars.slice(start, end).join('').trimEnd();
    if (lineStr) lines.push(lineStr);
    start = end;
  }
  return lines.length ? lines : [clean];
}

export interface RatioSegment {
  color: string;
  /** 0–100 的百分比宽度 */
  pct: number;
}

export interface PoemCardOptions {
  date: string;
  articleCount: number;
  ratioSegments: RatioSegment[];
}

interface SlipGeometry {
  index: number;
  textLines: string[];
  fontSize: number;
  lineHeight: number;
  slipX: number;
  slipY: number;
  slipW: number;
  slipH: number;
  firstBaseline: number;
  angle: number;
  paper: string;
  edgeColor: string;
}

export interface PoemCardLayout {
  width: number;
  height: number;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  left: number;
  right: number;
  slips: SlipGeometry[];
  footerRuleY: number;
  sourceLines: string[];
  sourceFirstY: number;
  noteY: number;
  date: string;
  articleCount: number;
  ratioSegments: RatioSegment[];
}

const SERIF_STACK = "'Noto Serif SC','Source Han Serif SC','Songti SC','STSong','SimSun',serif";
const SANS_STACK = "'PingFang SC','Microsoft YaHei','Noto Sans CJK SC','Hiragino Sans GB',sans-serif";
const MONO_STACK = "ui-monospace,'SFMono-Regular',Consolas,'Liberation Mono',monospace";

const SLIP_INDENTS = [0, 28, 12, 24, 4, 18];
const SLIP_ANGLES = [-0.22, 0.16, -0.12, 0.2, -0.16, 0.1];
const SLIP_PAPERS = ['#ffffff', '#f7f9fb', '#ffffff', '#f8fafd', '#ffffff', '#f7f9fb'];
// 同一主 accent（湖蓝 #185fa5）的不同深浅，保持单色纪律
const SLIP_EDGES = ['#185fa5', '#2b6bb0', '#154f8e', '#3b77b5', '#1d5fa3', '#185fa5'];

/** 纯函数计算整张「湖上剪报」卡片的坐标与高度。 */
export function layoutPoemCard(lines: readonly Pick<CollageItem, 'text' | 'title'>[], options: PoemCardOptions): PoemCardLayout {
  const width = 1200;
  const margin = 36;
  const cardX = margin;
  const cardW = width - margin * 2;
  const ratioY = margin;
  const ratioH = 7;
  const cardY = ratioY + ratioH;
  const left = 88;
  const right = width - 88;

  const slips: SlipGeometry[] = [];
  let cursorY = 210;
  lines.forEach((line, index) => {
    let fontSize = 28;
    let textLines = wrapSvgText(line.text, 852, fontSize);
    for (const candidateSize of [26, 24]) {
      if (textLines.length <= 2) break;
      fontSize = candidateSize;
      textLines = wrapSvgText(line.text, 852, fontSize);
    }
    const lineHeight = Math.round(fontSize * 1.5);
    const maxLineW = Math.max(...textLines.map((t) => measureTextWidth(t, fontSize)));
    const slipW = Math.min(936, Math.ceil(maxLineW) + 58);
    const slipH = Math.round(textLines.length * lineHeight + 32);
    const slipX = left + 26 + (SLIP_INDENTS[index % SLIP_INDENTS.length] ?? 0);
    const slipY = cursorY;
    const firstBaseline = Number((slipY + (slipH - textLines.length * lineHeight) / 2 + lineHeight * 0.72).toFixed(2));

    slips.push({
      index,
      textLines,
      fontSize,
      lineHeight,
      slipX,
      slipY,
      slipW,
      slipH,
      firstBaseline,
      angle: SLIP_ANGLES[index % SLIP_ANGLES.length] ?? 0,
      paper: SLIP_PAPERS[index % SLIP_PAPERS.length] ?? '#ffffff',
      edgeColor: SLIP_EDGES[index % SLIP_EDGES.length] ?? '#185fa5',
    });
    cursorY = slipY + slipH + 20;
  });

  const lastSlipBottom = slips.length ? slips[slips.length - 1].slipY + slips[slips.length - 1].slipH : 230;
  const footerRuleY = lastSlipBottom + 24;
  const dedupTitles = poemSourceTitles(lines);
  const sourceText = `摘自：${dedupTitles.map((t) => `《${t}》`).join(' · ')}`;
  const sourceLines = wrapSvgText(sourceText, right - left, 17);
  const sourceFirstY = footerRuleY + 30;
  const lastSourceY = sourceFirstY + (sourceLines.length - 1) * 26;
  const noteY = lastSourceY + 38;
  const cardBottom = noteY + 32;
  const cardH = cardBottom - cardY;
  const height = cardBottom + 36;

  return {
    width,
    height,
    cardX,
    cardY,
    cardW,
    cardH,
    left,
    right,
    slips,
    footerRuleY,
    sourceLines,
    sourceFirstY,
    noteY,
    date: options.date,
    articleCount: options.articleCount,
    ratioSegments: options.ratioSegments,
  };
}

function safeColor(color: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : '#185fa5';
}

/** 生成完整自包含 SVG（无外部图片/字体/样式引用），同时供下载 SVG 与 canvas 转 PNG 使用。 */
export function buildPoemSvg(
  lines: readonly Pick<CollageItem, 'text' | 'title'>[],
  options: PoemCardOptions,
): { svg: string; width: number; height: number } {
  const layout = layoutPoemCard(lines, options);
  const { width, height, cardX, cardY, cardW, cardH, left, right } = layout;
  const out: string[] = [];
  out.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`);
  out.push(`<title>${escapeXml('湖上剪报 · 湖之利耶尼亚剪贴诗')}</title>`);
  out.push('<defs>');
  out.push('<pattern id="cut-grid" width="24" height="24" patternUnits="userSpaceOnUse">');
  out.push('<path d="M 24 0 L 0 0 0 24" fill="none" stroke="#d6dfeb" stroke-width="1" stroke-opacity="0.65"/>');
  out.push('</pattern>');
  out.push('<pattern id="slip-grid" width="20" height="20" patternUnits="userSpaceOnUse">');
  out.push('<path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e3ebf5" stroke-width="1"/>');
  out.push('</pattern>');
  out.push('</defs>');

  // 图纸底 + 细网格
  out.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#eef2f7"/>`);
  out.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="url(#cut-grid)"/>`);

  // 顶部六方向真实比例条
  const segs = layout.ratioSegments.filter((s) => s.pct > 0);
  const totalPct = segs.reduce((sum, s) => sum + s.pct, 0) || 100;
  let barX = cardX;
  out.push(`<g>`);
  for (const seg of segs) {
    const segW = (seg.pct / totalPct) * cardW;
    out.push(`<rect x="${barX.toFixed(2)}" y="${cardY - 7}" width="${Math.max(0, segW - 0.8).toFixed(2)}" height="7" fill="${safeColor(seg.color)}"/>`);
    barX += segW;
  }
  out.push('</g>');

  // 白纸卡片 + 极淡方格
  out.push(`<rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" fill="#ffffff" stroke="#b9c7d9" stroke-width="1.5"/>`);
  out.push(`<rect x="${cardX + 1}" y="${cardY + 1}" width="${cardW - 2}" height="${cardH - 2}" fill="url(#slip-grid)" opacity="0.55"/>`);

  // 四角工程角标
  const c = 14;
  const b = 3;
  const corners = [
    `M ${cardX - 1} ${cardY + c} L ${cardX - 1} ${cardY - 1} L ${cardX + c} ${cardY - 1}`,
    `M ${cardX + cardW - c} ${cardY - 1} L ${cardX + cardW + 1} ${cardY - 1} L ${cardX + cardW + 1} ${cardY + c}`,
    `M ${cardX - 1} ${cardY + cardH - c} L ${cardX - 1} ${cardY + cardH + 1} L ${cardX + c} ${cardY + cardH + 1}`,
    `M ${cardX + cardW - c} ${cardY + cardH + 1} L ${cardX + cardW + 1} ${cardY + cardH + 1} L ${cardX + cardW + 1} ${cardY + cardH - c}`,
  ];
  for (const d of corners) {
    out.push(`<path d="${d}" fill="none" stroke="#8ea0b8" stroke-width="${b - 0.8}"/>`);
  }

  // 报头
  out.push(`<text x="${left}" y="80" font-family="${escapeXml(MONO_STACK)}" font-size="15" letter-spacing="2" fill="#185fa5">LIYENIA · CUT-UP POEM</text>`);
  out.push(`<text x="${right}" y="80" text-anchor="end" font-family="${escapeXml(MONO_STACK)}" font-size="15" fill="#42536a">${escapeXml(layout.date)}</text>`);
  out.push(`<line x1="${left}" y1="96" x2="${right}" y2="96" stroke="#d6dfeb" stroke-width="1"/>`);
  out.push(`<line x1="${left}" y1="96" x2="${left + 96}" y2="96" stroke="#185fa5" stroke-width="2.5"/>`);
  out.push(`<text x="${left}" y="156" font-family="${escapeXml(SERIF_STACK)}" font-size="42" font-weight="600" fill="#1a2634">湖上剪报</text>`);
  out.push(`<text x="${right}" y="150" text-anchor="end" font-family="${escapeXml(MONO_STACK)}" font-size="14" fill="#42536a">${escapeXml(`${layout.articleCount} 篇长文 · 随机剪取 · 未改一字`)}</text>`);
  out.push(`<line x1="${left}" y1="180" x2="${right}" y2="180" stroke="#8ea0b8" stroke-width="1"/>`);

  // 每条诗句一张纸条
  for (const slip of layout.slips) {
    const cx = Number((slip.slipX + slip.slipW / 2).toFixed(2));
    const cy = Number((slip.slipY + slip.slipH / 2).toFixed(2));
    out.push(`<g transform="rotate(${slip.angle} ${cx} ${cy})">`);
    out.push(`<rect x="${slip.slipX + 3}" y="${slip.slipY + 3}" width="${slip.slipW}" height="${slip.slipH}" fill="#dfe7f1"/>`);
    out.push(`<rect x="${slip.slipX}" y="${slip.slipY}" width="${slip.slipW}" height="${slip.slipH}" fill="${slip.paper}" stroke="#b9c7d9" stroke-width="1"/>`);
    out.push(`<rect x="${slip.slipX}" y="${slip.slipY}" width="3" height="${slip.slipH}" fill="${slip.edgeColor}"/>`);
    slip.textLines.forEach((lineText, li) => {
      const baseline = Number((slip.firstBaseline + li * slip.lineHeight).toFixed(2));
      out.push(`<text x="${slip.slipX + 28}" y="${baseline}" font-family="${escapeXml(SERIF_STACK)}" font-size="${slip.fontSize}" fill="#1a2634">${escapeXml(lineText)}</text>`);
    });
    out.push('</g>');
    // 左侧行号（不随纸条旋转）
    out.push(`<text x="${left}" y="${slip.firstBaseline}" font-family="${escapeXml(MONO_STACK)}" font-size="13" fill="#56657b">${escapeXml(String(slip.index + 1).padStart(2, '0'))}</text>`);
  }

  // 底部来源与声明
  out.push(`<line x1="${left}" y1="${layout.footerRuleY}" x2="${right}" y2="${layout.footerRuleY}" stroke="#d6dfeb" stroke-width="1"/>`);
  layout.sourceLines.forEach((lineText, li) => {
    const y = layout.sourceFirstY + li * 26;
    out.push(`<text x="${left}" y="${y}" font-family="${escapeXml(SANS_STACK)}" font-size="17" fill="#42536a">${escapeXml(lineText)}</text>`);
  });
  out.push(`<text x="${left}" y="${layout.noteY}" font-family="${escapeXml(SANS_STACK)}" font-size="15" fill="#42536a">全部句子摘自本站长文原文，未改写一字。</text>`);
  out.push(`<text x="${right}" y="${layout.noteY}" text-anchor="end" font-family="${escapeXml(MONO_STACK)}" font-size="13" fill="#56657b">湖之利耶尼亚 · 剪报机</text>`);

  out.push('</svg>');
  return { svg: out.join('\n'), width, height };
}
