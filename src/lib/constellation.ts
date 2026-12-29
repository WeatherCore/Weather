// src/lib/constellation.ts
// 「湖上星座」构建期文本相似度与星图布局纯函数。
// 设计分工：
// 1. 相似度（连线权重）：去掉虚词后比 2–4 字 n-gram 集合，用 IDF 加权重叠与集合规模归一，避免长文天然占便宜。
// 2. 展示短语：取两篇纯中文连续片段之间「严格左右极大公共子串」，只做整词/虚字边界剥离，绝不按固定字数 slice 腰斩词语；
//    每条短语必须是两边 plain 里逐字存在的子串（不含空格与标点，故 DOM textContent 也必然能逐字命中）。
// 3. 布局：确定性力导向 + 最小中心距松弛 + 标签背板避碰，不使用 Math.random，SSR 直接画出可读的完整星图。

export const CANVAS_W = 1200;
export const CANVAS_H = 760;

/**
 * 中文停用词表：只放真正的功能虚词（助词、代词、连词、介词、程度副词、情态动词、疑问词与高频泛化套话）。
 * 刻意不放「离开」「走进」「自由」「命运」「信任」「绕远路」等实义动词/名词，避免误杀主题意象。
 */
export const STOPWORDS: readonly string[] = [
  // 结构助词与语气词
  '的', '地', '得', '了', '着', '吗', '呢', '吧', '啊', '呀', '嘛', '么', '啦',
  // 系词与有无判断（「没有路标」作为展示短语仍允许保留，这里主要用于切分统计片段）
  '是', '就是', '不是', '有', '没有', '没', '不', '别', '未',
  // 介词
  '在', '于', '从', '自', '向', '往', '到', '至', '对', '对于', '关于', '把', '被', '让', '给',
  '为', '为了', '以', '用', '靠', '通过', '经过', '按照', '根据', '除了',
  // 连词
  '和', '与', '及', '以及', '或', '或者', '还是', '并', '并且', '而', '而且', '但', '但是', '不过', '然而', '则',
  // 副词与程度词
  '就', '都', '也', '又', '再', '还', '很', '更', '最', '太', '极', '挺', '非常', '十分', '特别', '尤其', '稍', '稍微',
  '只', '只有', '只要', '仅', '仅仅', '才', '便', '总', '总是', '一直', '始终', '从来', '永远', '曾', '曾经', '已经',
  // 情态与能愿动词
  '会', '能', '能够', '可以', '可', '要', '想要', '应该', '必须', '可能', '也许', '大概', '或许', '一定', '肯定', '难免',
  // 人称代词与反身代词
  '我', '你', '他', '她', '它', '我们', '你们', '他们', '她们', '它们', '大家', '别人', '自己', '自身', '本人',
  // 指示与疑问词
  '这', '那', '这个', '那个', '这些', '那些', '这里', '那里', '这儿', '那儿', '这样', '那样', '这么', '那么', '这种', '那种',
  '哪', '哪个', '哪些', '哪里', '什么', '怎么', '怎样', '为什么', '为何', '多少', '几',
  // 数量泛词
  '一个', '一些', '一种', '一样', '一次', '一下', '一件', '一点',
  // 关联连词
  '因为', '所以', '如果', '假如', '若', '虽然', '尽管', '即使', '哪怕', '无论', '不论', '除非', '既然',
  // 时间与承接套话
  '之后', '以前', '以后', '之前', '后来', '然后', '接着', '随后', '同时', '当时', '现在', '如今', '目前',
  // 泛化名词与趋向补语（「时候/东西/事情/地方/起来/下来」单独出现不构成具体意象）
  '时候', '东西', '事情', '地方', '方面', '情况',
  '起来', '下来', '出来', '上去', '下去', '过去', '进来', '回去',
  // 口语插入与心理泛词
  '好像', '似乎', '仿佛', '比如', '例如', '可以说', '也就是说', '换句话说', '其实', '确实', '当然', '真的', '觉得', '感觉',
];

const STOP_SET = new Set<string>(STOPWORDS);

// 仅用于 n-gram 统计切段的多字停用词（长词优先，避免「不是」先被「不」切碎）。
const MULTI_SPLIT: string[] = [...new Set(STOPWORDS.filter((w) => w.length >= 2))]
  .sort((a, b) => b.length - a.length || compareStr(a, b));
const MULTI_SPLIT_RE = new RegExp(
  MULTI_SPLIT.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
  'g',
);
// 单字切分符保留「不 / 没」：让「不自由」等否定修饰结构在统计段里不被拦腰切断。
const SINGLE_SPLIT = new Set<string>(
  STOPWORDS.filter((w) => w.length === 1 && w !== '不' && w !== '没'),
);

// 统计权重直接清零的纯功能词 n-gram（即使它们碰巧没被单字切开）。
const GENERIC_NGRAMS = new Set<string>([
  '自己', '一个', '一些', '没有', '什么', '时候', '知道', '觉得', '就是', '不是', '还是', '已经', '可以', '可能', '应该',
  '因为', '所以', '如果', '但是', '这个', '那个', '这些', '那些', '我们', '你们', '他们', '一样', '这样', '那样', '这么', '那么',
  '还有', '只是', '只有', '事情', '东西', '地方', '任何', '第一', '第二', '一次', '一点', '一件', '一句', '句话', '个人',
  '变成', '开始', '一起', '真正', '好像', '确实', '其实', '当然', '告诉', '发现', '看见', '愿意', '重新', '某种',
]);

/** 精确禁用短语（整条相等才禁，避免误伤「把后背交出去」这类带把字结构的好短语）。 */
export const BANNED_PHRASES: readonly string[] = [
  '自己', '没有', '一个', '时候', '什么', '我们', '你们', '他们', '这个', '那个', '这些', '那些', '一样', '这样', '那样',
  '每一个人', '每个人', '大多数人', '另一个人', '两个人', '一个名字', '一个位置', '一个问题', '一个世界',
  '很多时候', '有时候', '绝大多数', '成千上万', '同一件事', '不知道', '把所有人', '把两个人',
];
const BANNED_EXACT = new Set<string>(BANNED_PHRASES);

// 包含即禁的通用套话子串：都是对话/元叙述填充物，去掉它们留下的才是意象与动作。
const BANNED_SUBSTRINGS: readonly string[] = [
  '的时候', '任何', '不知道', '什么', '怎么', '可以说', '也就是', '就是说', '好像', '忍不住',
  '句话', '部作品', '个小时', '小时', '其实是', '不是那种', '的地方', '件事',
];

const BANNED_3_EXACT = new Set<string>([
  '一个人', '两个人', '这件事', '那件事', '一件事', '不知道', '没想到', '想不到', '为什么', '干什么', '这么说', '那么说', '没有人',
]);

const BANNED_PHRASE_RE: readonly RegExp[] = [
  /[两三四五六七八九十]个字/,
  /[这那][一两三四五六七八九十\d]*个字/,
  /^(没有|一个)(人|事|东西|办法|关系|地方)$/,
  /(为什|不需|所以|因为|如果|但是)$/,
  /^头到尾/,
];

// 展示短语首尾整词剥离表：只剥离纯语法功能词，不动「没有」「一个」「把」「最」等能构成实义短语的词头。
const LEADING_PHRASES: readonly string[] = [
  '因为', '所以', '如果', '虽然', '但是', '就是', '还是', '只有', '只要', '无论', '不管', '即使', '哪怕', '不是',
  '已经', '可能', '应该', '可以', '以及', '或者', '而且', '并且', '不过', '然后', '接着', '之后', '以前',
  '那个', '这个', '那些', '这些', '那条', '这条', '下来', '出来', '一片', '这种', '那样', '这样',
];
const LEADING_CHARS = new Set<string>([
  '的', '了', '着', '得', '吗', '呢', '吧', '啊', '呀', '嘛', '而', '及', '与', '或', '且', '之', '于', '以', '是',
  '就', '都', '也', '又', '再', '还', '但', '被', '让', '给', '从', '向', '为', '我', '你', '他', '她', '它', '这', '那',
  '可', '却', '只', '个', '们', '在', '有', '间',
]);
const TRAILING_PHRASES: readonly string[] = [
  '的时候', '的话', '可能', '可以', '已经', '这些', '那些', '这个', '那个', '一条', '的东西', '同一', '没有',
];
const TRAILING_CHARS = new Set<string>([
  '的', '了', '着', '吗', '呢', '吧', '啊', '呀', '嘛', '而', '及', '与', '或', '且', '之', '于', '以', '是', '就', '都',
  '也', '又', '再', '还', '但', '和', '在', '把', '不', '没', '个', '最', '更', '很', '太', '我', '你', '他', '她', '它',
  '们', '给', '让', '对', '各', '那', '这', '并',
]);

const CONJ_SPLIT: readonly string[] = ['就是', '但是', '因为', '所以', '如果', '而且', '然后'];

function compareStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export interface ConstellationArticleInput {
  slug: string;
  title: string;
  track?: string;
  tags?: readonly string[];
  plain: string;
  raw?: string;
}

export interface ConstellationNode {
  slug: string;
  title: string;
  /** 星图标签短文字（截取标题主名部分，完整标题放在 title / aria-label）。 */
  shortLabel: string;
  track: string;
  tag?: string;
  degree: number;
  x: number;
  y: number;
  /** 标签实色背板在 viewBox(1200x760) 中的位置与尺寸。 */
  labelX: number;
  labelY: number;
  labelW: number;
  labelH: number;
}

export interface ConstellationEdge {
  id: string;
  a: string;
  b: string;
  weight: number;
  /** 参与加权的有效共享 2–4 字 n-gram 个数。 */
  sharedCount: number;
  phrases: string[];
}

export interface PhraseContextPair {
  a: string;
  b: string;
}

export interface ConstellationStats {
  articleCount: number;
  edgeCount: number;
  /** 所有连线上展示的共享短语证据条数总和（同一短语在不同连线上各算一次对照证据）。 */
  phraseEvidenceCount: number;
  uniquePhraseCount: number;
  avgDegree: number;
  minCenterDistance: number;
  labelOverlapCount: number;
}

export interface ConstellationData {
  nodes: ConstellationNode[];
  edges: ConstellationEdge[];
  /** 每条展示短语出现在哪些文章的 slug 列表（基于完整语料的 df）。 */
  phraseIndex: Record<string, string[]>;
  /** contexts[edgeId][phrase] = 两篇文章各自包含该短语的原文上下文摘录（前后各约 24 字，纯文本）。 */
  contexts: Record<string, Record<string, PhraseContextPair>>;
  stats: ConstellationStats;
  minWeight: number;
  maxWeight: number;
}

function cleanText(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, ' ');
}

function splitClauses(text: string): string[] {
  return cleanText(text).split(
    /[\s，。！？；：、（）「」『』《》“”"‘’'…—,.!?;:()\[\]【】{}<>|/\\@#%^&*_+=~`～-]+/u,
  );
}

/**
 * 提取文章的 2–4 字有效 n-gram 集合。
 * 先按标点和停用词切段（不跨停用词粘连假词），再在每段纯中文连续串里取 2–4 字片段。
 */
export function extractNGrams(plain: string): Set<string> {
  const set = new Set<string>();
  for (const clause of splitClauses(plain)) {
    if (!clause) continue;
    for (const part of clause.split(MULTI_SPLIT_RE)) {
      let seg = '';
      const flush = () => {
        if (seg.length >= 2) {
          for (let len = 2; len <= 4; len++) {
            for (let i = 0; i + len <= seg.length; i++) {
              const g = seg.slice(i, i + len);
              if (GENERIC_NGRAMS.has(g)) continue;
              let allStop = true;
              for (const ch of g) {
                if (!STOP_SET.has(ch)) {
                  allStop = false;
                  break;
                }
              }
              if (!allStop) set.add(g);
            }
          }
        }
        seg = '';
      };
      for (const ch of part) {
        if (SINGLE_SPLIT.has(ch)) flush();
        else seg += ch;
      }
      flush();
    }
  }
  return set;
}

/** 纯中文连续 run（长度 ≥2）：保证片段内没有空格、标点或 HTML 标签边界。 */
function cjkRuns(text: string): string[] {
  return (cleanText(text).match(/[\u4e00-\u9fff]+/g) || []).filter((r) => r.length >= 2);
}

interface ArticleIndex {
  runs: string[];
  gramMap: Map<string, Array<[number, number]>>;
}

function buildArticleIndex(plain: string): ArticleIndex {
  const runs = cjkRuns(plain);
  const gramMap = new Map<string, Array<[number, number]>>();
  runs.forEach((r, ri) => {
    for (let i = 0; i + 4 <= r.length; i++) {
      const g = r.slice(i, i + 4);
      let arr = gramMap.get(g);
      if (!arr) {
        arr = [];
        gramMap.set(g, arr);
      }
      if (arr.length < 60) arr.push([ri, i]);
    }
  });
  return { runs, gramMap };
}

/**
 * 求两篇之间所有「严格左右极大」的纯中文公共子串（长度 ≥4）。
 * 做法：以共享 4-gram 出现位置为种子向左右双向延展到任一位置字符不同为止。
 * 因为每个子串都左右不可再延，所以不会出现固定窗口截断造成的移位重复碎片。
 */
function exactMaximalShared(A: ArticleIndex, B: ArticleIndex): Set<string> {
  const out = new Set<string>();
  for (const [g, posA] of A.gramMap) {
    const posB = B.gramMap.get(g);
    if (!posB) continue;
    const capA = posA.length > 14 ? posA.slice(0, 14) : posA;
    const capB = posB.length > 14 ? posB.slice(0, 14) : posB;
    for (const [ra, pa] of capA) {
      const runA = A.runs[ra];
      for (const [rb, pb] of capB) {
        const runB = B.runs[rb];
        let len = 4;
        while (len + pa < runA.length && len + pb < runB.length && runA[pa + len] === runB[pb + len]) len++;
        let left = 0;
        while (
          pa - left - 1 >= 0 &&
          pb - left - 1 >= 0 &&
          runA[pa - left - 1] === runB[pb - left - 1]
        ) {
          left++;
        }
        const s = runA.slice(pa - left, pa + len);
        if (s.length >= 4) out.add(s);
      }
    }
  }
  return out;
}

/** 只做整词与无歧义虚字的边界剥离，绝不按字数截断词语。 */
function cleanPhraseBoundaries(raw: string): string {
  let s = raw;
  for (let pass = 0; pass < 4; pass++) {
    const before = s;
    for (const p of LEADING_PHRASES) {
      if (s.startsWith(p) && s.length > p.length) {
        s = s.slice(p.length);
        break;
      }
    }
    while (s.length && LEADING_CHARS.has(s[0])) s = s.slice(1);
    for (const p of TRAILING_PHRASES) {
      if (s.endsWith(p) && s.length > p.length) {
        s = s.slice(0, -p.length);
        break;
      }
    }
    while (s.length && TRAILING_CHARS.has(s[s.length - 1]) && !s.endsWith('唯一')) {
      s = s.slice(0, -1);
    }
    if (s === before) break;
  }
  return s;
}

function validDisplayPhrase(p: string): boolean {
  if (p.length < 3 || p.length > 12) return false;
  if (!/^[\u4e00-\u9fff]+$/.test(p)) return false;
  if (BANNED_EXACT.has(p)) return false;
  for (const b of BANNED_SUBSTRINGS) if (p.includes(b)) return false;
  for (const re of BANNED_PHRASE_RE) if (re.test(p)) return false;
  if (/^(.)\1+$/.test(p)) return false;

  if (p.length === 3) {
    if (BANNED_3_EXACT.has(p)) return false;
    if (p.startsWith('一个') || p.startsWith('没有') || p.startsWith('这个') || p.startsWith('那个')) return false;
    const weak3 = new Set(['的', '了', '在', '是', '和', '就', '都', '而', '也', '又', '再', '还', '很', '更', '最', '要', '会', '能', '可', '不', '没', '你', '我', '他', '她', '这', '那', '一', '个', '们', '着', '过']);
    let info = 0;
    for (const ch of p) if (!weak3.has(ch)) info++;
    if (!(info >= 2 || (p[0] === '不' && info >= 1))) return false;
    return true;
  }

  const weak = new Set(['的', '了', '在', '是', '和', '就', '都', '而', '也', '又', '再', '还', '很', '更', '最', '要', '会', '能', '可', '不', '没', '你', '他', '她', '这', '那', '一', '个']);
  let info = 0;
  for (const ch of p) if (!weak.has(ch)) info++;
  return info >= 2;
}

function candidatesFromMaximal(s: string): string[] {
  const out = new Set<string>();
  const c = cleanPhraseBoundaries(s);
  if (validDisplayPhrase(c)) out.add(c);
  // 只有超长句才沿明确连词二次分句（连词是词边界，不会在词中间下刀）。
  if (c.length >= 10) {
    for (const conj of CONJ_SPLIT) {
      const idx = c.indexOf(conj);
      if (idx >= 3 && idx + conj.length <= c.length - 3) {
        const left = cleanPhraseBoundaries(c.slice(0, idx));
        const right = cleanPhraseBoundaries(c.slice(idx + conj.length));
        if (validDisplayPhrase(left)) out.add(left);
        if (validDisplayPhrase(right)) out.add(right);
      }
    }
  }
  return [...out];
}

function idfOf(df: number, nDocs: number): number {
  return Math.log(1 + nDocs / Math.max(1, df));
}

/** 两个星点标签框是否相交（gap 为要求的最小间隔，viewBox 单位）。 */
function boxesIntersect(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  gap = 0,
): boolean {
  return (
    a.x - gap < b.x + b.w &&
    a.x + a.w + gap > b.x &&
    a.y - gap < b.y + b.h &&
    a.y + a.h + gap > b.y
  );
}

/** 短标签：优先取书名号/引号清理后的主标题冒号前部分（3–10 字），太短则取标题自然分句。 */
export function shortTitleLabel(title: string): string {
  const clean = title.replace(/[“”"]/g, '');
  const head = clean.split(/[：:]/)[0].trim();
  if (head.length >= 3 && head.length <= 10) return head;
  if (clean.length <= 10) return clean;
  const firstClause = clean.split(/[，,]/)[0].trim();
  if (firstClause.length >= 4 && firstClause.length <= 10) return firstClause;
  return clean.slice(0, 9);
}

const LABEL_H = 32;

function estimateLabelWidth(label: string): number {
  let w = 0;
  for (const ch of label) {
    if (/[\u4e00-\u9fff]/.test(ch) || ch === '：') w += 21;
    else if (ch === '·') w += 12;
    else w += 11;
  }
  return Math.ceil(w) + 22;
}

function starRadius(degree: number, maxDegree: number): number {
  if (maxDegree <= 1) return 10;
  return Math.round((7 + ((degree - 1) / (maxDegree - 1)) * 7) * 10) / 10;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function distPointToBox(px: number, py: number, b: Box): number {
  const cx = Math.max(b.x, Math.min(px, b.x + b.w));
  const cy = Math.max(b.y, Math.min(py, b.y + b.h));
  return Math.hypot(px - cx, py - cy);
}

/**
 * 确定性标签排布：按度数从高到低为每个星点在多方向、多半径候选位里挑「不压任何星点、不碰任何已放标签」且离自己最近的位置。
 * 候选全满时回退到确定性螺旋与全画布网格扫描，保证 19 个标签在 viewBox 内严格零重叠。
 */
function placeLabels(
  xs: number[],
  ys: number[],
  radii: number[],
  degrees: number[],
  labels: string[],
): Array<{ x: number; y: number; w: number; h: number }> {
  const n = xs.length;
  const dims = labels.map((label) => ({ w: estimateLabelWidth(label), h: LABEL_H }));
  const order = dims.map((_, i) => i).sort((a, b) => degrees[b] - degrees[a] || a - b);
  const placed: Array<Box | null> = new Array(n).fill(null);
  const placedList: Box[] = [];

  const isValid = (box: Box): boolean => {
    if (box.x < 22 || box.y < 22 || box.x + box.w > CANVAS_W - 22 || box.y + box.h > CANVAS_H - 22) return false;
    for (const p of placedList) if (boxesIntersect(box, p, 7)) return false;
    for (let k = 0; k < n; k++) {
      if (distPointToBox(xs[k], ys[k], box) < radii[k] + 5) return false;
    }
    return true;
  };

  const angles: number[] = [];
  for (let a = 0; a < 16; a++) angles.push((a * Math.PI) / 8);
  const gaps = [8, 18, 32, 52, 80, 116, 158];

  for (const idx of order) {
    const { w, h } = dims[idx];
    const r = radii[idx];
    const candidates: Array<{ box: Box; score: number }> = [];
    for (const gap of gaps) {
      for (const ang of angles) {
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        let bx = 0;
        let by = 0;
        if (Math.abs(uy) < 1e-6) {
          bx = ux > 0 ? xs[idx] + r + gap : xs[idx] - r - gap - w;
          by = ys[idx] - h / 2;
        } else if (Math.abs(ux) < 1e-6) {
          bx = xs[idx] - w / 2;
          by = uy < 0 ? ys[idx] - r - gap - h : ys[idx] + r + gap;
        } else {
          const offX = (r + gap) * Math.abs(ux);
          const offY = (r + gap) * Math.abs(uy);
          bx = ux > 0 ? xs[idx] + offX : xs[idx] - offX - w;
          by = uy < 0 ? ys[idx] - offY - h : ys[idx] + offY;
        }
        const box: Box = {
          x: Math.round(bx * 10) / 10,
          y: Math.round(by * 10) / 10,
          w,
          h,
        };
        if (!isValid(box)) continue;
        // 以标签背板边缘到星点的净间距为主指标：越贴近自己的星点越不易误认
        const gapToStar = distPointToBox(xs[idx], ys[idx], box) - r;
        const verticalBias = Math.abs(uy) * 12;
        candidates.push({ box, score: gapToStar + verticalBias });
      }
    }
    candidates.sort((a, b) => a.score - b.score || a.box.y - b.box.y || a.box.x - b.box.x);

    let chosen: Box | null = candidates.length ? candidates[0].box : null;
    if (!chosen) {
      // 回退：从星点向外做黄金角螺旋扫描
      for (let step = 1; step <= 900 && !chosen; step++) {
        const ang = step * 2.399963229728653;
        const r = 30 + step * 0.85;
        const cx = xs[idx] + Math.cos(ang) * r;
        const cy = ys[idx] + Math.sin(ang) * r;
        const box: Box = {
          x: Math.round((Math.max(16, Math.min(CANVAS_W - 16 - w, cx - w / 2))) * 10) / 10,
          y: Math.round((Math.max(16, Math.min(CANVAS_H - 16 - h, cy - h / 2))) * 10) / 10,
          w,
          h,
        };
        if (isValid(box)) chosen = box;
      }
    }
    if (!chosen) {
      // 终极回退：全画布确定性网格扫描最近空位（标签面积占比 <10%，必有空位）
      let best: { box: Box; score: number } | null = null;
      for (let gy = 16; gy <= CANVAS_H - 16 - h; gy += 20) {
        for (let gx = 16; gx <= CANVAS_W - 16 - w; gx += 20) {
          const box: Box = { x: gx, y: gy, w, h };
          if (!isValid(box)) continue;
          const score = Math.hypot(gx + w / 2 - xs[idx], gy + h / 2 - ys[idx]);
          if (!best || score < best.score) best = { box, score };
        }
      }
      chosen = best ? best.box : { x: 16, y: 16, w, h };
    }
    placed[idx] = chosen;
    placedList.push(chosen);
  }

  return dims.map((d, i) => {
    const p = placed[i]!;
    return { x: p.x, y: p.y, w: d.w, h: d.h };
  });
}

function layoutPositions(
  slugs: string[],
  selectedEdges: Array<{ i: number; j: number; weight: number }>,
): { xs: number[]; ys: number[]; minCenterDistance: number } {
  const n = slugs.length;
  const cx0 = CANVAS_W / 2;
  const cy0 = CANVAS_H / 2;
  const pos = slugs.map((_, i) => {
    // 黄金角初始排布，完全由排序后的索引决定，无随机数
    const angle = (i * 2.399963229728653) % (Math.PI * 2);
    const r = 175 + (i % 3) * 34;
    return { x: cx0 + Math.cos(angle) * r, y: cy0 + Math.sin(angle) * r };
  });

  if (n <= 1) return { xs: pos.map((p) => p.x), ys: pos.map((p) => p.y), minCenterDistance: 999 };

  const weights = selectedEdges.map((e) => e.weight);
  const minW = Math.min(...weights);
  const maxW = Math.max(...weights);
  const logSpan = Math.max(1e-6, Math.log(Math.max(1, maxW)) - Math.log(Math.max(1, minW)));
  const wNorm = (w: number) => (Math.log(Math.max(1, w)) - Math.log(Math.max(1, minW))) / logSpan;

  for (let iter = 0; iter < 300; iter++) {
    const alpha = 1 - iter / 300;
    const disp = pos.map(() => ({ x: 0, y: 0 }));
    // 库仑斥力
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = pos[i].x - pos[j].x;
        let dy = pos[i].y - pos[j].y;
        let d = Math.hypot(dx, dy);
        if (d < 0.5) {
          dx = (i - j) * 0.7 + 0.5;
          dy = (i % 2 === 0 ? 1 : -1) * 0.6;
          d = Math.hypot(dx, dy);
        }
        const f = 24000 / d;
        const ux = dx / d;
        const uy = dy / d;
        disp[i].x += ux * f;
        disp[i].y += uy * f;
        disp[j].x -= ux * f;
        disp[j].y -= uy * f;
      }
    }
    // 边弹簧引力（权重越大连线越紧一点，但静长保持在 190–255 避免标签挤在一起）
    for (const e of selectedEdges) {
      const a = e.i;
      const b = e.j;
      const dx = pos[b].x - pos[a].x;
      const dy = pos[b].y - pos[a].y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const wn = wNorm(e.weight);
      const rest = 255 - wn * 65;
      const k = 0.018 + wn * 0.012;
      const f = (d - rest) * k;
      const ux = dx / d;
      const uy = dy / d;
      disp[a].x += ux * f;
      disp[a].y += uy * f;
      disp[b].x -= ux * f;
      disp[b].y -= uy * f;
    }
    // 弱向心力
    for (let i = 0; i < n; i++) {
      disp[i].x += (cx0 - pos[i].x) * 0.012;
      disp[i].y += (cy0 - pos[i].y) * 0.012;
    }
    // 冷却位移上限
    for (let i = 0; i < n; i++) {
      const d = Math.max(1, Math.hypot(disp[i].x, disp[i].y));
      const cap = 26 * alpha + 2;
      const step = Math.min(d, cap);
      pos[i].x += (disp[i].x / d) * step;
      pos[i].y += (disp[i].y / d) * step;
    }
  }

  // 归一缩放到画布安全框内
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pos) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const scale = Math.min(940 / spanX, 520 / spanY, 1.35);
  for (const p of pos) {
    p.x = cx0 + (p.x - (minX + maxX) / 2) * scale;
    p.y = cy0 + (p.y - (minY + maxY) / 2) * scale;
  }

  // 最小中心距松弛（目标 ≥110px），并约束在安全边界 x[120,1080] y[115,645]
  for (let pass = 0; pass < 260; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = pos[j].x - pos[i].x;
        let dy = pos[j].y - pos[i].y;
        let d = Math.hypot(dx, dy);
        if (d < 110) {
          if (d < 0.01) {
            dx = 1;
            dy = i % 2 === 0 ? 0.5 : -0.5;
            d = Math.hypot(dx, dy);
          }
          const push = (110 - d) / 2 + 0.2;
          const ux = dx / d;
          const uy = dy / d;
          pos[i].x -= ux * push;
          pos[i].y -= uy * push;
          pos[j].x += ux * push;
          pos[j].y += uy * push;
          moved = true;
        }
      }
    }
    for (const p of pos) {
      p.x = Math.min(1080, Math.max(120, p.x));
      p.y = Math.min(645, Math.max(115, p.y));
    }
    if (!moved) break;
  }

  let minCenterDistance = Infinity;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      minCenterDistance = Math.min(minCenterDistance, Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y));
    }
  }

  return {
    xs: pos.map((p) => Math.round(p.x * 10) / 10),
    ys: pos.map((p) => Math.round(p.y * 10) / 10),
    minCenterDistance: Math.round(minCenterDistance * 10) / 10,
  };
}

/** 线粗对数刻度映射到 0.9–3.8px，避免个别极重边把其余边压成看不清的发丝线。 */
export function strokeWidthForWeight(weight: number, minWeight: number, maxWeight: number): number {
  if (maxWeight <= minWeight) return 2.2;
  const t = (Math.log(Math.max(1, weight)) - Math.log(Math.max(1, minWeight)))
    / (Math.log(Math.max(1, maxWeight)) - Math.log(Math.max(1, minWeight)));
  const clamped = Math.max(0, Math.min(1, t));
  return Math.round((0.9 + clamped * (3.8 - 0.9)) * 100) / 100;
}

function excerptAround(plain: string, phrase: string, radius = 24): string {
  const idx = plain.indexOf(phrase);
  if (idx < 0) return phrase;
  const start = Math.max(0, idx - radius);
  const end = Math.min(plain.length, idx + phrase.length + radius);
  // 取连续原文切片并只去首尾空白，因此去掉两端省略号后仍是 plain 的逐字子串。
  const slice = plain.slice(start, end).trim();
  const prefix = start > 0 ? '…' : '';
  const suffix = end < plain.length ? '…' : '';
  return `${prefix}${slice}${suffix}`;
}

/**
 * 构建湖上星座：节点、对称无重边连线、共享短语证据、上下文摘录与确定性坐标。
 */
export function buildConstellation(articles: readonly ConstellationArticleInput[]): ConstellationData {
  const items = articles
    .filter((a) => a && typeof a.slug === 'string' && a.slug.length > 0 && typeof a.plain === 'string' && a.plain.length > 0)
    .slice()
    .sort((a, b) => compareStr(a.slug, b.slug));

  const n = items.length;
  const ngSets = items.map((a) => extractNGrams(a.plain));
  const ngDf = new Map<string, number>();
  for (const s of ngSets) for (const g of s) ngDf.set(g, (ngDf.get(g) ?? 0) + 1);

  const indexes = items.map((a) => buildArticleIndex(a.plain));
  const maxPhraseDf = Math.min(5, Math.max(2, n - 1));

  // 先收集每对候选短语，再按全语料精确子串 df（2..5 篇）筛选
  const pairCandLists = new Map<string, string[]>();
  const allCandSet = new Set<string>();
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const set = new Set<string>();
      for (const s of exactMaximalShared(indexes[i], indexes[j])) {
        for (const p of candidatesFromMaximal(s)) set.add(p);
      }
      pairCandLists.set(`${i}:${j}`, [...set].sort(compareStr));
      for (const p of set) allCandSet.add(p);
    }
  }

  const phDf = new Map<string, number>();
  for (const p of [...allCandSet].sort(compareStr)) {
    let d = 0;
    for (const a of items) if (a.plain.includes(p)) d++;
    if (d >= 2 && d <= maxPhraseDf) phDf.set(p, d);
  }

  const phraseScore = (p: string): number => {
    const d = phDf.get(p) ?? 2;
    const len = p.length;
    let s = idfOf(d, n) * 2.2;
    if (len >= 5 && len <= 9) s += 1.4;
    else if (len === 4) s += 0.85;
    else if (len === 3) s += 0.5;
    else s += 1.0;
    const deCount = (p.match(/的/g) || []).length;
    s -= deCount * 0.55;
    if (p.startsWith('一个') || p.startsWith('把')) s -= 0.2;
    return s;
  };

  interface CandidateEdge {
    i: number;
    j: number;
    weight: number;
    sharedCount: number;
    phrases: string[];
  }

  const candidateEdges: CandidateEdge[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const cands = (pairCandLists.get(`${i}:${j}`) || []).filter((p) => phDf.has(p));
      cands.sort((a, b) => phraseScore(b) - phraseScore(a) || b.length - a.length || compareStr(a, b));

      const chosen: string[] = [];
      for (const p of cands) {
        const dup = chosen.some((q) => {
          if (p.includes(q) || q.includes(p)) return true;
          if (p.length >= 4 && q.length >= 4) {
            const shorter = p.length <= q.length ? p : q;
            const longer = p.length <= q.length ? q : p;
            if (shorter.length <= 5 && longer.includes(shorter)) return true;
            for (let k = 0; k <= 1; k++) {
              if (longer.includes(shorter.slice(k, k + shorter.length - 1))) return true;
            }
          }
          return false;
        });
        if (dup) continue;
        chosen.push(p);
        if (chosen.length >= 12) break;
      }

      if (chosen.length < 2) continue;

      let sharedCount = 0;
      let rawSum = 0;
      for (const g of ngSets[i]) {
        if (!ngSets[j].has(g)) continue;
        const d = ngDf.get(g) ?? 2;
        const w = Math.max(0, idfOf(d, n) - 0.9);
        if (w <= 0) continue;
        sharedCount++;
        rawSum += w * w;
      }
      const norm = Math.sqrt(ngSets[i].size * ngSets[j].size) || 1;
      const cosine = rawSum / norm;
      const phSum = chosen.reduce((sum, p) => sum + idfOf(phDf.get(p) ?? 2, n), 0);
      const weight = Math.round((cosine * 1000 * 0.75 + phSum * 0.25) * 100) / 100;

      // 输出数组按特异性 IDF 从高到低排列（同 IDF 时按质量分）
      chosen.sort((a, b) => {
        const da = phDf.get(a) ?? 2;
        const db = phDf.get(b) ?? 2;
        if (da !== db) return da - db;
        return phraseScore(b) - phraseScore(a) || compareStr(a, b);
      });

      if (sharedCount >= 20) {
        candidateEdges.push({ i, j, weight, sharedCount, phrases: chosen });
      }
    }
  }

  candidateEdges.sort((a, b) => b.weight - a.weight || b.sharedCount - a.sharedCount || a.i - b.i || a.j - b.j);

  // Top-k per node（k=4）对称并集，随后补齐最小度 1 与最小度 2（总边数封顶 48，避免毛线团）
  const K = 4;
  const selected = new Map<string, CandidateEdge>();
  const degree = new Array<number>(n).fill(0);
  const incident: CandidateEdge[][] = Array.from({ length: n }, () => []);
  for (const e of candidateEdges) {
    incident[e.i].push(e);
    incident[e.j].push(e);
  }

  const addEdge = (e: CandidateEdge): void => {
    const key = `${e.i}:${e.j}`;
    if (selected.has(key)) return;
    selected.set(key, e);
    degree[e.i]++;
    degree[e.j]++;
  };

  for (let i = 0; i < n; i++) {
    for (const e of incident[i]) {
      if (degree[i] >= K) break;
      addEdge(e);
    }
  }
  for (let i = 0; i < n; i++) {
    if (degree[i] === 0 && incident[i].length) addEdge(incident[i][0]);
  }
  // 先防止个别枢纽互相拉拢导致总边数超过 46：从权重最小的边开始剪，剪后任一端点度数 ≥1 才允许删。
  if (selected.size > 46) {
    const byWeightAsc = [...selected.values()].sort(
      (a, b) => a.weight - b.weight || b.sharedCount - b.sharedCount || a.i - b.i || a.j - b.j,
    );
    for (const e of byWeightAsc) {
      if (selected.size <= 46) break;
      const key = `${e.i}:${e.j}`;
      if (!selected.has(key)) continue;
      if (degree[e.i] - 1 >= 1 && degree[e.j] - 1 >= 1) {
        selected.delete(key);
        degree[e.i]--;
        degree[e.j]--;
      }
    }
  }
  // 再尽量把度数 0/1 的节点补到至少 2 条边，总边数仍封顶 48。
  if (n >= 4) {
    for (let i = 0; i < n; i++) {
      for (const e of incident[i]) {
        if (degree[i] >= 2 || selected.size >= 48) break;
        addEdge(e);
      }
    }
  }

  const sortedCandidates = [...selected.values()].sort(
    (a, b) => b.weight - a.weight || b.sharedCount - a.sharedCount || a.i - b.i || a.j - b.j,
  );

  const edges: ConstellationEdge[] = sortedCandidates.map((e) => {
    const sa = items[e.i].slug;
    const sb = items[e.j].slug;
    const a = compareStr(sa, sb) <= 0 ? sa : sb;
    const b = a === sa ? sb : sa;
    return {
      id: `${a}--${b}`,
      a,
      b,
      weight: e.weight,
      sharedCount: e.sharedCount,
      phrases: e.phrases.slice(),
    };
  });

  const plainBySlug = new Map<string, string>(items.map((a) => [a.slug, a.plain]));
  const contexts: Record<string, Record<string, PhraseContextPair>> = {};
  const phraseSlugSets = new Map<string, Set<string>>();

  for (const edge of edges) {
    const plainA = plainBySlug.get(edge.a)!;
    const plainB = plainBySlug.get(edge.b)!;
    contexts[edge.id] = {};
    for (const p of edge.phrases) {
      // 构建期硬断言：每条短语必须在两边 plain 里逐字存在，且不是虚词单条
      if (!plainA.includes(p) || !plainB.includes(p)) {
        throw new Error(`constellation invariant failed: "${p}" not found in both ${edge.a} and ${edge.b}`);
      }
      if (STOP_SET.has(p) || p.length < 3) {
        throw new Error(`constellation stopword invariant failed: "${p}"`);
      }
      contexts[edge.id][p] = {
        a: excerptAround(plainA, p),
        b: excerptAround(plainB, p),
      };
      let slugs = phraseSlugSets.get(p);
      if (!slugs) {
        slugs = new Set<string>();
        phraseSlugSets.set(p, slugs);
      }
      slugs.add(edge.a);
      slugs.add(edge.b);
    }
  }

  // 计算全语料 phraseIndex（该短语在 19 篇里实际出现过的所有文章 slug，按 slug 排序）
  const phraseIndex: Record<string, string[]> = {};
  for (const p of [...phraseSlugSets.keys()].sort(compareStr)) {
    phraseIndex[p] = items.filter((a) => a.plain.includes(p)).map((a) => a.slug);
  }

  const layoutInput = sortedCandidates.map((e) => ({ i: e.i, j: e.j, weight: e.weight }));
  const { xs, ys, minCenterDistance } = layoutPositions(items.map((a) => a.slug), layoutInput);

  // 度数按最终 edges 重算，保证 node.degree 与图完全一致
  const finalDegree = new Array<number>(n).fill(0);
  const indexBySlug = new Map<string, number>(items.map((a, i) => [a.slug, i]));
  for (const e of edges) {
    finalDegree[indexBySlug.get(e.a)!]++;
    finalDegree[indexBySlug.get(e.b)!]++;
  }
  const maxDegree = Math.max(1, ...finalDegree);
  const radii = finalDegree.map((d) => starRadius(d, maxDegree));
  const shortLabels = items.map((a) => shortTitleLabel(a.title));
  const boxes = placeLabels(xs, ys, radii, finalDegree, shortLabels);

  let labelOverlapCount = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (boxesIntersect(boxes[i], boxes[j], 0)) labelOverlapCount++;
    }
  }

  const nodes: ConstellationNode[] = items.map((a, i) => ({
    slug: a.slug,
    title: a.title,
    shortLabel: shortLabels[i],
    track: a.track ?? 'narrative',
    tag: a.tags && a.tags.length ? a.tags[0] : undefined,
    degree: finalDegree[i],
    x: xs[i],
    y: ys[i],
    labelX: boxes[i].x,
    labelY: boxes[i].y,
    labelW: boxes[i].w,
    labelH: boxes[i].h,
  }));

  const phraseEvidenceCount = edges.reduce((sum, e) => sum + e.phrases.length, 0);
  const minWeight = edges.length ? Math.min(...edges.map((e) => e.weight)) : 1;
  const maxWeight = edges.length ? Math.max(...edges.map((e) => e.weight)) : 1;

  return {
    nodes,
    edges,
    phraseIndex,
    contexts,
    stats: {
      articleCount: nodes.length,
      edgeCount: edges.length,
      phraseEvidenceCount,
      uniquePhraseCount: Object.keys(phraseIndex).length,
      avgDegree: n ? Math.round(((2 * edges.length) / n) * 100) / 100 : 0,
      minCenterDistance,
      labelOverlapCount,
    },
    minWeight,
    maxWeight,
  };
}
