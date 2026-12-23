// src/data/csdn.ts
// CSDN 题解镜像数据层：读取 scripts/fetch-csdn.mjs 维护的 csdn.json，
// 计算展示短标题、专栏分组、纯文本（供检索/阅读时长使用）。
import raw from './csdn.json';
import { htmlToPlain, readingMinutes } from './text';

export interface CsdnColumn {
  id: string;
  title: string;
  url: string;
  declaredCount: number | null;
  updatedAt?: string;
}

export interface CsdnTocItem {
  depth: number;
  id: string;
  text: string;
}

export interface CsdnPost {
  id: string;
  title: string;
  displayTitle: string;
  summary: string;
  url: string;
  publishedAt: string;
  updatedAt: string;
  updateTime: number;
  views: number;
  likes: number;
  comments: number;
  favorites: number;
  hasOriginal: boolean;
  columns: string[];
  columnTitles: string[];
  primaryColumnId: string;
  primaryColumnTitle: string;
  html: string;
  plain: string;
  toc: CsdnTocItem[];
  localImages: string[];
  truncated: boolean;
  contentStatus: 'synced' | 'pending';
  sourceMissing: boolean;
  minutes: number;
}

export interface CsdnSeries {
  id: string;
  title: string;
  posts: CsdnPost[];
  unassigned?: boolean;
}

const cache = raw as unknown as {
  syncedAt?: string | null;
  profileUrl?: string;
  columns?: CsdnColumn[];
  posts?: Record<string, any>;
};

export const csdnProfileName = '灯光也为你倾斜';
export const csdnProfileUrl = cache.profileUrl || 'https://blog.csdn.net/2401_87001231';
export const csdnSyncedAt = cache.syncedAt || '';

const clean = (s: string) => String(s || '').replace(/\s+/g, ' ').trim();
const columnsRaw: CsdnColumn[] = (cache.columns ?? []).map((c) => ({
  id: String(c.id),
  title: String(c.title || ''),
  url: String(c.url || ''),
  declaredCount: c.declaredCount ?? null,
  updatedAt: c.updatedAt,
}));
const columnById = new Map(columnsRaw.map((c) => [c.id, c]));

function pickPrimaryColumn(title: string, columns: string[]): { id: string; title: string } {
  const t = clean(title);
  for (const id of columns) {
    const columnTitle = columnById.get(id)?.title;
    const prefix = clean(columnTitle || '');
    if (prefix && t.startsWith(prefix)) return { id, title: String(columnTitle) };
  }
  if (columns.length) {
    const id = columns[0];
    return { id, title: columnById.get(id)?.title ?? '未分组' };
  }
  return { id: 'unassigned', title: '未分组' };
}

function stripSeriesPrefix(title: string): string {
  const t = clean(title);
  for (const c of columnsRaw) {
    const prefix = clean(c.title);
    if (prefix && t.startsWith(prefix)) {
      const rest = t.slice(prefix.length).replace(/^\s*[-–—:：|｜]\s*/, '').trim();
      if (rest) return rest;
    }
  }
  return title;
}

function safeDecodeFragment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * CSDN Worker 保留了 CSDN 的百分号编码标题 id（如 id="%E4%B8%80..."）。
 * 构建时解码 id 与站内锚点，让目录链接与浏览器原生 #fragment 匹配。
 */
function normalizeAnchors(html: string): string {
  return html
    .replace(/\bid=(["'])([^"']+)\1/gi, (_m, quote: string, id: string) => `id=${quote}${safeDecodeFragment(id)}${quote}`)
    .replace(/\bhref=(["'])#([^"']+)\1/gi, (_m, quote: string, id: string) => `href=${quote}#${safeDecodeFragment(id)}${quote}`);
}

function extractToc(html: string): CsdnTocItem[] {
  const items: CsdnTocItem[] = [];
  const headingRe = /<h([23])\b([^>]*)>([\s\S]*?)<\/h\1>/gi;
  for (const match of html.matchAll(headingRe)) {
    const idMatch = match[2].match(/\bid=(["'])([^"']+)\1/i);
    if (!idMatch) continue;
    const text = htmlToPlain(match[3]);
    if (text) items.push({ depth: Number(match[1]), id: idMatch[2], text });
  }
  return items;
}

function headingSlug(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  return base || 'section';
}

/**
 * 有些 CSDN 镜像正文的 h2/h3 只有文字没有 id（如 162514082、162516642），
 * 导致目录为空、标题也无法锚点定位。这里只给缺 id 的标题补上稳定锚点，已有 id 保持不变。
 */
function ensureHeadingIds(html: string): string {
  if (!/<h[23]\b/i.test(html)) return html;
  const used = new Set<string>();
  for (const m of html.matchAll(/\bid=(["'])([^"']+)\1/gi)) used.add(m[2]);
  return html.replace(/<h([23])\b([^>]*)>([\s\S]*?)<\/h\1>/gi, (whole, level: string, attrs: string, inner: string) => {
    if (/\bid=(["'])([^"']+)\1/i.test(attrs)) return whole;
    const text = htmlToPlain(inner);
    if (!text) return whole;
    const base = headingSlug(text);
    let id = base;
    let n = 1;
    while (used.has(id)) {
      id = base + '-' + n;
      n++;
    }
    used.add(id);
    const cleanAttrs = attrs.replace(/\s+$/, '');
    return '<h' + level + cleanAttrs + ' id="' + id + '">' + inner + '</h' + level + '>';
  });
}

export const csdnPosts: CsdnPost[] = Object.values(cache.posts ?? {})
  .map((p: any) => {
    const html = ensureHeadingIds(normalizeAnchors(typeof p.html === 'string' ? p.html : ''));
    const plain = htmlToPlain(html);
    const columns: string[] = Array.isArray(p.columns) ? p.columns.map(String) : [];
    const columnTitles = columns.map((id) => columnById.get(id)?.title).filter((x): x is string => Boolean(x));
    const primary = pickPrimaryColumn(String(p.title || ''), columns);
    return {
      id: String(p.id),
      title: String(p.title || ''),
      displayTitle: stripSeriesPrefix(String(p.title || '')),
      summary: String(p.summary || ''),
      url: String(p.url || ''),
      publishedAt: String(p.publishedAt || ''),
      updatedAt: String(p.updatedAt || ''),
      updateTime: Number(p.updateTime) || 0,
      views: Number(p.views) || 0,
      likes: Number(p.likes) || 0,
      comments: Number(p.comments) || 0,
      favorites: Number(p.favorites) || 0,
      hasOriginal: !!p.hasOriginal,
      columns,
      columnTitles,
      primaryColumnId: primary.id,
      primaryColumnTitle: primary.title,
      html,
      plain,
      toc: extractToc(html),
      localImages: Array.isArray(p.localImages) ? p.localImages.map(String) : [],
      truncated: !!p.truncated,
      contentStatus: (p.contentStatus || (html ? 'synced' : 'pending')) as 'synced' | 'pending',
      sourceMissing: !!p.sourceMissing,
      minutes: readingMinutes(plain),
    };
  })
  .sort((a, b) => b.updateTime - a.updateTime);

export interface CsdnHealthIssue {
  id: string;
  displayTitle: string;
  localUrl: string;
  url: string;
  sourceMissing: boolean;
  truncated: boolean;
  pending: boolean;
  updatedAt: string;
}

export interface CsdnHealth {
  syncedAt: string;
  total: number;
  healthy: number;
  missingCount: number;
  truncatedCount: number;
  pendingCount: number;
  issues: CsdnHealthIssue[];
}

/** 镜像同步健康的派生视图：只列需要处理的问题，供刷题页顶部的折叠面板使用。 */
export const csdnHealth: CsdnHealth = (() => {
  const issues: CsdnHealthIssue[] = [];
  let missingCount = 0;
  let truncatedCount = 0;
  let pendingCount = 0;

  for (const p of csdnPosts) {
    const sourceMissing = p.sourceMissing;
    const truncated = p.truncated;
    const pending = p.contentStatus !== 'synced';
    if (sourceMissing) missingCount += 1;
    if (truncated) truncatedCount += 1;
    if (pending) pendingCount += 1;
    if (!sourceMissing && !truncated && !pending) continue;
    issues.push({
      id: p.id,
      displayTitle: p.displayTitle || p.title,
      localUrl: `/csdn/${p.id}/`,
      url: p.url,
      sourceMissing,
      truncated,
      pending,
      updatedAt: p.updatedAt,
    });
  }

  return {
    syncedAt: csdnSyncedAt,
    total: csdnPosts.length,
    healthy: csdnPosts.length - issues.length,
    missingCount,
    truncatedCount,
    pendingCount,
    issues,
  };
})();

export const csdnSeries: CsdnSeries[] = (() => {
  const out: CsdnSeries[] = columnsRaw
    .map((c) => ({
      id: c.id,
      title: c.title,
      posts: csdnPosts.filter((p) => p.columns.includes(c.id)),
    }))
    .filter((s) => s.posts.length > 0)
    .sort((a, b) => b.posts.length - a.posts.length || a.title.localeCompare(b.title));
  const unassigned = csdnPosts.filter((p) => p.columns.length === 0);
  if (unassigned.length) out.push({ id: 'unassigned', title: '未分组', posts: unassigned, unassigned: true });
  return out;
})();

export const csdnLatest = csdnPosts.slice(0, 4);

export interface CsdnSeriesNav {
  series?: CsdnSeries;
  older?: CsdnPost;
  newer?: CsdnPost;
  index: number;
  total: number;
}

/** 详情页的“系列内上一篇/下一篇”：按主专栏（无专栏时为未分组）的更新时间顺序。 */
export function csdnSeriesNav(post: CsdnPost): CsdnSeriesNav {
  const series =
    csdnSeries.find((s) => s.id === post.primaryColumnId) ??
    csdnSeries.find((s) => s.unassigned && !post.columns.length);
  if (!series) return { index: -1, total: 0 };
  const index = series.posts.findIndex((p) => p.id === post.id);
  if (index < 0) return { series, index: -1, total: series.posts.length };
  return {
    series,
    newer: index > 0 ? series.posts[index - 1] : undefined,
    older: index < series.posts.length - 1 ? series.posts[index + 1] : undefined,
    index,
    total: series.posts.length,
  };
}

/** 计算出来的展示短标题；万一系列前缀不匹配，就退回完整原标题。 */
export const csdnDisplayTitle = (p: CsdnPost): string => p.displayTitle || p.title;
