// src/lib/listening-plan.ts
// 湖的「朗读会」纯函数层：把文章纯文本按真实句子切成跟读 cue，并按句长与标点节奏估算时间区间。
// 不依赖 DOM / 浏览器 API，可直接用 Node + esbuild 做单测。
// 注意：时间区间是按句长节奏的「估算」值（mp3 只有总时长，无逐句时间戳），调用方需如实标注。

export interface ReadingCue {
  text: string;
  start: number;
  end: number;
}

const MAX_CUE_LEN = 120;
const MIN_CUE_CHARS = 6;

const CLOSING_QUOTE_RE = /^[”’"'」』）)\]]/;
const PUNCT_OR_QUOTE_START_RE = /^[”’"'」』）)\]，,。！？!?、；;：:]/;
const PAUSE_PUNCT_RE = /[，,、；;：:]/g;

function nonWhitespaceLength(text: string): number {
  return Array.from(text.replace(/\s+/g, '')).length;
}

function joinPieces(a: string, b: string): string {
  if (!a) return b;
  if (!b) return a;
  if (PUNCT_OR_QUOTE_START_RE.test(b) || a.endsWith(' ') || b.startsWith(' ')) return `${a}${b}`;
  return `${a} ${b}`;
}

/**
 * 把归一化空白后的文本切成原始句片：
 * 正则分支完整覆盖「非句末标点」与「句末标点」两类字符，因此所有 match 顺序拼接 === 输入字符串。
 */
function rawSentencePieces(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  const matches = normalized.match(/[^。！？!?]+[。！？!?]*[”’"'」』）)\]]*|[。！？!?]+[”’"'」』）)\]]*/g) ?? [];
  const pieces: string[] = [];
  for (const raw of matches) {
    const piece = raw.trim();
    if (!piece) continue;
    // 纯标点/引号碎片并入前一片，不丢任何非空白字符。
    if (!/[\p{L}\p{N}]/u.test(piece) && pieces.length > 0) {
      pieces[pieces.length - 1] = joinPieces(pieces[pieces.length - 1], piece);
    } else {
      pieces.push(piece);
    }
  }
  return pieces;
}

/** 合并过短碎片（去空白字符数 < 6），优先向后并入下一句，再尝试并入上一句；合并后不超过 maxLen。 */
function mergeShortPieces(pieces: string[], maxLen: number): string[] {
  if (!pieces.length) return [];
  const out: string[] = [];
  for (let i = 0; i < pieces.length; i++) {
    let cur = pieces[i];
    while (
      nonWhitespaceLength(cur) < MIN_CUE_CHARS &&
      i + 1 < pieces.length &&
      cur.length + 1 + pieces[i + 1].length <= maxLen
    ) {
      i++;
      cur = joinPieces(cur, pieces[i]);
    }
    const prev = out.length > 0 ? out[out.length - 1] : '';
    if (nonWhitespaceLength(cur) < MIN_CUE_CHARS && prev && prev.length + 1 + cur.length <= maxLen) {
      out[out.length - 1] = joinPieces(prev, cur);
    } else {
      out.push(cur);
    }
  }
  // 收尾再检查一遍首部或过短项，优先并入相邻且长度允许的邻居。
  for (let i = out.length - 1; i >= 0; i--) {
    if (nonWhitespaceLength(out[i]) >= MIN_CUE_CHARS || out.length === 1) continue;
    const prev = i > 0 ? out[i - 1] : '';
    if (prev && prev.length + 1 + out[i].length <= maxLen) {
      out[i - 1] = joinPieces(prev, out[i]);
      out.splice(i, 1);
      continue;
    }
    const next = i + 1 < out.length ? out[i + 1] : '';
    if (next && out[i].length + 1 + next.length <= maxLen) {
      out[i + 1] = joinPieces(out[i], next);
      out.splice(i, 1);
    }
  }
  return out;
}

/** 超过 maxLen 的长句优先在逗号/顿号/分号/冒号后切分，找不到则退空格或硬切；所有片段均为原句连续子串。 */
function splitLongSentence(sentence: string, maxLen: number): string[] {
  if (sentence.length <= maxLen) return [sentence];
  const parts: string[] = [];
  let rest = sentence;
  while (rest.length > maxLen) {
    const windowStr = rest.slice(0, maxLen);
    let cut = -1;
    const re = /[，,、；;：:]/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(windowStr)) !== null) {
      const pos = m.index + 1;
      if (pos <= maxLen) cut = pos;
    }
    if (cut <= 0) {
      const spaceIdx = windowStr.lastIndexOf(' ');
      cut = spaceIdx > 0 ? spaceIdx : maxLen;
    }
    const head = rest.slice(0, cut).trim();
    if (head) parts.push(head);
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return mergeShortPieces(parts, maxLen);
}

/** 句权重：去空白字符数 + 句内停顿标点（每个 +2）+ 结尾标点（+3）。 */
function cueWeight(text: string): number {
  const chars = nonWhitespaceLength(text);
  const pauses = (text.match(PAUSE_PUNCT_RE) ?? []).length;
  const ending = /[。！？!?][”’"'」』）)\]]*$/.test(text) ? 3 : 0;
  return Math.max(1, chars + pauses * 2 + ending);
}

/**
 * 把 plain 文本切成跟读 cue 并按节奏权重铺满 [0, durationSec]：
 * - 不增删任何非空白字符，不改原文顺序；
 * - 每条 cue 长度 ≤ 120，过短碎片尽量并入相邻句；
 * - cue[0].start === 0，最后一条 end === durationSec，相邻 prev.end === next.start（无重叠无空洞）。
 */
export function buildReadingCues(plainText: string, durationSec: number): ReadingCue[] {
  const duration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  if (!plainText || duration <= 0) return [];
  const pieces = rawSentencePieces(plainText);
  const merged = mergeShortPieces(pieces, MAX_CUE_LEN);
  const texts: string[] = [];
  for (const piece of merged) {
    for (const part of splitLongSentence(piece, MAX_CUE_LEN)) texts.push(part);
  }
  if (!texts.length) return [];

  const weights = texts.map(cueWeight);
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  const bounds: number[] = new Array(texts.length + 1);
  bounds[0] = 0;
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i];
    bounds[i + 1] = i === weights.length - 1 ? duration : (duration * acc) / totalWeight;
  }
  return texts.map((text, i) => ({
    text,
    start: i === 0 ? 0 : bounds[i],
    end: i === texts.length - 1 ? duration : bounds[i + 1],
  }));
}

/**
 * 二分查找 timeSec 所在 cue 下标：满足 start <= t < end（最后一个 cue 允许 t === end）。
 * 不在任何区间内（如负数或超过末尾）返回 -1。
 */
export function findCueIndex(cues: readonly ReadingCue[], timeSec: number): number {
  if (!cues.length || !Number.isFinite(timeSec)) return -1;
  let lo = 0;
  let hi = cues.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= timeSec) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (ans < 0) return -1;
  const cue = cues[ans];
  if (timeSec < cue.end || (ans === cues.length - 1 && timeSec <= cue.end)) return ans;
  return -1;
}

/** 别名：供不同调用习惯使用。 */
export const cueIndexAtTime = findCueIndex;

/** 由每段时长构建前缀和数组 [0, d0, d0+d1, ..., total]，长度 n+1。 */
export function buildPrefixDurations(durations: readonly number[]): number[] {
  const prefix: number[] = [0];
  let sum = 0;
  for (const d of durations) {
    sum += Number.isFinite(d) && d > 0 ? d : 0;
    prefix.push(sum);
  }
  return prefix;
}

/** 把全湖时间轴上的秒数映射到所属第 i 段与段内偏移（末段终点映射到最后一段内部末尾）。 */
export function locateGlobalTime(prefix: readonly number[], globalSec: number): { index: number; offset: number } {
  const n = prefix.length - 1;
  if (n <= 0) return { index: 0, offset: 0 };
  const total = prefix[n];
  const raw = Number.isFinite(globalSec) ? globalSec : 0;
  const t = Math.min(total, Math.max(0, raw));
  if (t >= total) {
    const lastDur = prefix[n] - prefix[n - 1];
    return { index: n - 1, offset: Math.max(0, lastDur - 0.25) };
  }
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (prefix[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return { index: lo, offset: Math.max(0, t - prefix[lo]) };
}

/** 单段时长格式 m:ss（如 8:16、0:00）。 */
export function formatMS(seconds: number): string {
  const s = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

/** 全湖时间码格式 HH:MM:SS（如 00:00:00、03:26:27）。 */
export function formatHMS(seconds: number): string {
  const s = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
