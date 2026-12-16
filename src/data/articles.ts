// src/data/articles.ts
// 原创长文的延伸位（共识 Q5 的 B 口子、Q6 内容类型不设限）。
// 往 src/articles/ 丢一份 .md 即自动进入首页板块 04 与文章页；
// 下划线开头的文件视为模板，不展示。这里不预置任何虚构文章。

export interface Article {
  slug: string;
  title: string;
  type: string;
  tags: string[];
  date?: string;
  relatedProduct?: string;
  summary?: string;
  Content: any;
}

const modules = import.meta.glob('/src/articles/*.md', { eager: true }) as Record<string, any>;

function iso(value: unknown): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export function getArticles(): Article[] {
  return Object.entries(modules)
    .filter(([path]) => !path.split('/').pop()?.startsWith('_'))
    .map(([path, mod]) => {
      const fm = mod.frontmatter ?? {};
      return {
        slug: path.split('/').pop()!.replace(/\.md$/, ''),
        title: fm.title ?? '未命名',
        type: fm.type ?? 'article',
        tags: Array.isArray(fm.tags) ? fm.tags : [],
        date: iso(fm.date),
        relatedProduct: fm.relatedProduct ? String(fm.relatedProduct) : undefined,
        summary: fm.summary,
        Content: mod.Content,
      };
    })
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}
