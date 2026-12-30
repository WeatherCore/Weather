// src/lib/excerpts.ts
// 湖上摘句：把正文里划选的文字连同来源存进当前浏览器的 localStorage。
// 只在本机读写，不上传、不跨设备；全部 localStorage 访问都包在 try/catch 里。
//
// 存储键 liyenia-excerpts-v1，值为 Excerpt[]：
// { id, kind: 'article' | 'csdn' | 'repo' | 'note', sourceId, sourceTitle, sourceUrl, quote, createdAt }
// 其中 'note' 供检索台「翻湖」模式把笔记试读的一句话「留下」到摘句册（手动划选工具仍只在三种正文页挂载）。

export type ExcerptKind = 'article' | 'csdn' | 'repo' | 'note';

export const EXCERPT_KINDS: readonly ExcerptKind[] = ['article', 'csdn', 'repo', 'note'];
export const EXCERPTS_KEY = 'liyenia-excerpts-v1';
export const MAX_EXCERPTS = 300;
export const MAX_QUOTE_LENGTH = 1200;
export const MAX_SOURCE_TITLE_LENGTH = 200;

export interface Excerpt {
  id: string;
  kind: ExcerptKind;
  sourceId: string;
  sourceTitle: string;
  sourceUrl: string;
  quote: string;
  createdAt: number;
}

export interface ExcerptDraft {
  kind: ExcerptKind;
  sourceId: string;
  sourceTitle: string;
  sourceUrl: string;
  quote: string;
}

export type ExcerptAddFailure = 'empty' | 'too_long' | 'limit' | 'invalid' | 'storage';

export type AddExcerptResult =
  | { ok: true; status: 'added' | 'updated'; item: Excerpt; count: number }
  | { ok: false; reason: ExcerptAddFailure; message: string };

export type ExcerptsReadStatus = 'ok' | 'unavailable' | 'corrupt';

export interface ExcerptsReadResult {
  items: Excerpt[];
  status: ExcerptsReadStatus;
}

export interface ExcerptGroup {
  key: string;
  kind: ExcerptKind;
  sourceUrl: string;
  sourceTitle: string;
  items: Excerpt[];
  latestAt: number;
}

export interface BuildMarkdownOptions {
  /** 生成绝对来源链接用的站点 origin，例如 window.location.origin。 */
  origin: string;
  /** 生成日期；默认当前时间。 */
  now?: number;
}

const KIND_LABELS: Record<ExcerptKind, string> = {
  article: '长文',
  csdn: '题解',
  repo: '仓库 README',
  note: '笔记试读',
};

export function isExcerptKind(value: unknown): value is ExcerptKind {
  return value === 'article' || value === 'csdn' || value === 'repo' || value === 'note';
}

export function excerptKindLabel(kind: ExcerptKind): string {
  return KIND_LABELS[kind] ?? '摘句';
}

/**
 * 摘句空白归一：统一换行、去掉 NUL、合并连续空格/制表符（含 NBSP、全角空格）、
 * 去掉行尾空格并保留换行；连续 3 个及以上换行收敛成空一行；最后去掉整体首尾空白。
 */
export function normalizeQuote(raw: unknown): string {
  const source = typeof raw === 'string' ? raw : '';
  return source
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0\u3000]+/g, ' ').replace(/ +$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** 来源标题压缩成单行（纯文本显示，不允许换行破坏 Markdown 标题）。 */
export function normalizeSourceTitle(raw: unknown): string {
  const source = typeof raw === 'string' ? raw : '';
  return source.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_SOURCE_TITLE_LENGTH);
}

/** 只接受本站相对路径：以单个 / 开头，不是 //，不含反斜杠、空白或控制字符。 */
export function isSafeSourceUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  if (!raw || raw.length > 500) return false;
  if (!raw.startsWith('/') || raw.startsWith('//')) return false;
  if (raw.includes('\\')) return false;
  if (/[\s\u0000-\u001f\u007f]/.test(raw)) return false;
  return true;
}

function makeId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // 非安全上下文等场景没有 randomUUID，走下面的回退。
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isValidTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && !Number.isNaN(new Date(value).getTime());
}

/** 把 localStorage 里的一条原始数据校验成 Excerpt；不合法返回 null（不会抛出）。 */
function sanitizeStored(raw: unknown): Excerpt | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  if (!isExcerptKind(value.kind)) return null;
  if (typeof value.sourceId !== 'string') return null;
  const sourceId = value.sourceId.trim().slice(0, 200);
  if (!sourceId) return null;
  const sourceTitle = normalizeSourceTitle(value.sourceTitle);
  if (!sourceTitle) return null;
  if (!isSafeSourceUrl(value.sourceUrl)) return null;
  if (typeof value.quote !== 'string') return null;
  const quote = normalizeQuote(value.quote);
  if (!quote) return null;
  if (!isValidTimestamp(value.createdAt)) return null;
  const id = typeof value.id === 'string' ? value.id.trim().slice(0, 120) : '';
  return {
    id,
    kind: value.kind,
    sourceId,
    sourceTitle,
    sourceUrl: value.sourceUrl,
    quote,
    createdAt: value.createdAt,
  };
}

/**
 * 读取并清洗本机摘句：过滤非法项、按 sourceUrl + quote 去重（保留较新的 createdAt，
 * 沿用原 id）、补全/去重 id，最后按 createdAt 倒序返回。读取失败不抛错。
 */
export function readExcerpts(): ExcerptsReadResult {
  let raw: string | null;
  try {
    raw = localStorage.getItem(EXCERPTS_KEY);
  } catch {
    return { items: [], status: 'unavailable' };
  }
  if (!raw) return { items: [], status: 'ok' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { items: [], status: 'corrupt' };
  }
  if (!Array.isArray(parsed)) return { items: [], status: 'corrupt' };

  const items: Excerpt[] = [];
  const indexByKey = new Map<string, number>();
  const seenIds = new Set<string>();

  for (const rawItem of parsed) {
    const item = sanitizeStored(rawItem);
    if (!item) continue;
    const key = `${item.sourceUrl}\u0000${item.quote}`;
    const existingIndex = indexByKey.get(key);
    if (existingIndex !== undefined) {
      // 同一来源里的同一段文字只留一条；较新的时间覆盖较旧的时间，id 沿用先出现的那条。
      if (item.createdAt >= items[existingIndex].createdAt) {
        items[existingIndex] = { ...item, id: items[existingIndex].id };
      }
      continue;
    }
    let id = item.id;
    if (!id || seenIds.has(id)) id = makeId();
    seenIds.add(id);
    indexByKey.set(key, items.length);
    items.push({ ...item, id });
  }

  items.sort((a, b) => b.createdAt - a.createdAt);
  return { items, status: 'ok' };
}

/** 便捷封装：只要有效的摘句数组。 */
export function getExcerpts(): Excerpt[] {
  return readExcerpts().items;
}

/** 写入整份列表；失败（隐私模式、配额满等）返回 false，由调用方给出状态提示。 */
function writeExcerpts(items: Excerpt[]): boolean {
  try {
    localStorage.setItem(EXCERPTS_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

/**
 * 新增一条摘句。校验 kind/来源/URL、归一空白、单条长度上限 1200 字、总数上限 300 条；
 * 重复的 sourceUrl + quote 只把 createdAt 更新为当前时间，不重复追加。
 */
export function addExcerpt(draft: ExcerptDraft): AddExcerptResult {
  if (!draft || !isExcerptKind(draft.kind)) {
    return { ok: false, reason: 'invalid', message: '来源信息不完整，无法摘句。' };
  }
  const sourceId = typeof draft.sourceId === 'string' ? draft.sourceId.trim().slice(0, 200) : '';
  const sourceTitle = normalizeSourceTitle(draft.sourceTitle);
  if (!sourceId || !sourceTitle || !isSafeSourceUrl(draft.sourceUrl)) {
    return { ok: false, reason: 'invalid', message: '来源信息不完整，无法摘句。' };
  }
  const quote = normalizeQuote(draft.quote);
  if (!quote) {
    return { ok: false, reason: 'empty', message: '没有可摘的选中文字。' };
  }
  if (quote.length > MAX_QUOTE_LENGTH) {
    return { ok: false, reason: 'too_long', message: '这段太长了，分几次摘。' };
  }

  const read = readExcerpts();
  if (read.status === 'unavailable') {
    return { ok: false, reason: 'storage', message: '写入失败：这个浏览器不允许本页使用本地存储，这条没有保存。' };
  }

  const items = read.items;
  const now = Date.now();
  const sourceUrl = draft.sourceUrl;
  const existingIndex = items.findIndex((item) => item.sourceUrl === sourceUrl && item.quote === quote);

  if (existingIndex >= 0) {
    const previous = items[existingIndex];
    // 重复摘同一段：更新时间；同一毫秒内连点也保证 createdAt 严格变大，排序结果稳定。
    const updated: Excerpt = {
      ...previous,
      kind: draft.kind,
      sourceId,
      sourceTitle,
      createdAt: Math.max(now, previous.createdAt + 1),
    };
    items[existingIndex] = updated;
    items.sort((a, b) => b.createdAt - a.createdAt);
    if (!writeExcerpts(items)) {
      return { ok: false, reason: 'storage', message: '写入失败：浏览器本地存储不可用或已满，这条没有保存。' };
    }
    return { ok: true, status: 'updated', item: updated, count: items.length };
  }

  if (items.length >= MAX_EXCERPTS) {
    return {
      ok: false,
      reason: 'limit',
      message: `摘句册已满 ${MAX_EXCERPTS} 条，先去摘句册删掉几条再摘。`,
    };
  }

  const item: Excerpt = { id: makeId(), kind: draft.kind, sourceId, sourceTitle, sourceUrl, quote, createdAt: now };
  items.push(item);
  items.sort((a, b) => b.createdAt - a.createdAt);
  if (!writeExcerpts(items)) {
    return { ok: false, reason: 'storage', message: '写入失败：浏览器本地存储不可用或已满，这条没有保存。' };
  }
  return { ok: true, status: 'added', item, count: items.length };
}

/** 移除单条；返回是否成功写入。 */
export function removeExcerpt(id: string): boolean {
  const read = readExcerpts();
  if (read.status === 'unavailable') return false;
  if (read.status === 'corrupt') return false;
  const next = read.items.filter((item) => item.id !== id);
  return writeExcerpts(next);
}

/** 清空摘句册：直接删掉整个存储键；返回是否成功。 */
export function clearExcerpts(): boolean {
  try {
    localStorage.removeItem(EXCERPTS_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * 按来源（sourceUrl + sourceTitle）分组：来源按最新摘句时间倒序，
 * 组内摘句按 createdAt 倒序（同一毫秒用 id 兜底保持稳定）。
 */
export function groupExcerpts(items: Excerpt[]): ExcerptGroup[] {
  const map = new Map<string, ExcerptGroup>();
  for (const item of items) {
    const key = `${item.sourceUrl}\u0000${item.sourceTitle}`;
    let group = map.get(key);
    if (!group) {
      group = {
        key,
        kind: item.kind,
        sourceUrl: item.sourceUrl,
        sourceTitle: item.sourceTitle,
        items: [],
        latestAt: 0,
      };
      map.set(key, group);
    }
    group.items.push(item);
    if (item.createdAt > group.latestAt) group.latestAt = item.createdAt;
  }
  const groups = [...map.values()];
  for (const group of groups) {
    group.items.sort((a, b) => (b.createdAt - a.createdAt) || a.id.localeCompare(b.id));
    // 标签以该来源最新摘句的 kind 为准（正常情况下同一来源不会混 kind）。
    group.kind = group.items[0]?.kind ?? group.kind;
  }
  groups.sort((a, b) => (b.latestAt - a.latestAt) || a.sourceTitle.localeCompare(b.sourceTitle, 'zh-CN'));
  return groups;
}

/** 按展示顺序铺平（来源按最新摘句倒序，组内倒序），用于导出。 */
export function orderedExcerpts(items: Excerpt[]): Excerpt[] {
  return groupExcerpts(items).flatMap((group) => group.items);
}

/** 本机本地时间的 YYYY-MM-DD HH:mm（zh-CN 的格式，不用 UTC）。 */
export function formatLocalDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '时间未知';
  try {
    const parts = new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
  } catch {
    return date.toLocaleString('zh-CN');
  }
}

function escapeMarkdownLinkText(text: string): string {
  return text.replace(/([\\\[\]<>])/g, '\\$1');
}

function absoluteSourceUrl(sourceUrl: string, origin: string): string {
  try {
    return new URL(sourceUrl, origin).href;
  } catch {
    return sourceUrl;
  }
}

/** 一条摘句转成 Markdown 引用块：每一行（包括空行）都以 `> ` 开头。 */
export function quoteToMarkdown(quote: string): string {
  return quote
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n');
}

/**
 * 生成分组 Markdown：标题、生成日期与本机摘句册说明、每个来源的标题链接、
 * 组内每条摘句的 blockquote 与摘录时间。
 */
export function buildExcerptsMarkdown(items: Excerpt[], options: BuildMarkdownOptions): string {
  const groups = groupExcerpts(items);
  const now = options.now ?? Date.now();
  const lines: string[] = [
    '# 湖上摘句',
    '',
    `> 本机摘句册 · 生成日期：${formatLocalDateTime(now)}`,
    `> 共 ${items.length} 条摘句，来自 ${groups.length} 个来源；仅在本机生成，不上传。`,
    '',
  ];

  for (const group of groups) {
    const href = absoluteSourceUrl(group.sourceUrl, options.origin);
    lines.push(
      `## [${escapeMarkdownLinkText(group.sourceTitle)}](${href})`,
      '',
      `${excerptKindLabel(group.kind)} · ${group.items.length} 条`,
      '',
    );
    for (const item of group.items) {
      lines.push(quoteToMarkdown(item.quote), '', `_摘于 ${formatLocalDateTime(item.createdAt)}_`, '');
    }
  }

  return `${lines.join('\n').trimEnd()}\n`;
}
