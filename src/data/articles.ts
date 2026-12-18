// src/data/articles.ts
// 原创长文的延伸位（共识 Q5 的 B 口子、Q6 内容类型不设限）。
// 往 src/articles/ 丢一份 .md 即自动进入首页板块、文章页、检索、命令行、随机漫游与时间线；
// 下划线开头的文件视为模板，不展示。这里不预置任何虚构文章。
import { markdownToPlain, readingMinutes, stripFrontmatter } from './text';
import GithubSlugger from 'github-slugger';

export type Track = 'tech' | 'narrative';
export const trackLabel: Record<Track, string> = { tech: '技术', narrative: '叙事' };

export interface ArticleHeading {
  depth: number;
  id: string;
  text: string;
}

export interface Article {
  slug: string;
  title: string;
  type: string;
  tags: string[];
  date?: string;
  relatedProduct?: string;
  summary?: string;
  track: Track;
  raw: string;
  plain: string;
  headings: ArticleHeading[];
  minutes: number;
  Content: any;
}

const modules = import.meta.glob('/src/articles/*.md', { eager: true }) as Record<string, any>;
const rawModules = import.meta.glob('/src/articles/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

function iso(value: unknown): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

/** frontmatter.track 优先；没写时把「随笔」归入叙事轨，其余归入技术轨。 */
export function resolveTrack(fm: Record<string, any>): Track {
  if (fm.track === 'tech' || fm.track === 'narrative') return fm.track;
  return fm.type === '随笔' ? 'narrative' : 'tech';
}

function headingsFrom(raw: string): ArticleHeading[] {
  const out: ArticleHeading[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const m = /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    out.push({ depth: m[1].length, id: '', text: m[2].replace(/[*_`~]/g, '').trim() });
  }
  return out;
}

export function getArticles(): Article[] {
  return Object.entries(modules)
    .filter(([path]) => !path.split('/').pop()?.startsWith('_'))
    .map(([path, mod]) => {
      const fm = mod.frontmatter ?? {};
      const slug = path.split('/').pop()!.replace(/\.md$/, '');
      const rawFile = rawModules[path] ?? '';
      const raw = (typeof mod.rawContent === 'function' ? mod.rawContent() : stripFrontmatter(rawFile)) ?? '';
      const plain = markdownToPlain(raw);
      const ownHeadings = typeof mod.getHeadings === 'function' ? mod.getHeadings() : [];
      const sourceHeadings = Array.isArray(ownHeadings) && ownHeadings.length ? ownHeadings : headingsFrom(raw);
      // 某些 Astro 版本在直接 glob 导入时 heading.slug 为空；用渲染时相同的 GitHub slugger 补齐。
      const slugger = new GithubSlugger();
      const headings: ArticleHeading[] = sourceHeadings
        .map((h: any) => ({
          depth: h.depth,
          id: h.slug || h.id || slugger.slug(h.text),
          text: h.text,
        }))
        .filter((h: ArticleHeading) => h.depth === 2 || h.depth === 3);
      return {
        slug,
        title: fm.title ?? '未命名',
        type: fm.type ?? 'article',
        tags: Array.isArray(fm.tags) ? fm.tags : [],
        date: iso(fm.date),
        relatedProduct: fm.relatedProduct ? String(fm.relatedProduct) : undefined,
        summary: fm.summary,
        track: resolveTrack(fm),
        raw,
        plain,
        headings,
        minutes: readingMinutes(plain),
        Content: mod.Content,
      };
    })
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}
