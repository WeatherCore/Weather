// src/pages/search-index.json.ts
// 构建时生成静态索引文件 /search-index.json，纯前端检索用，无后端。
// 覆盖：笔记（标题/标签/目录/商品说明）、仓库（描述/README 纯文本）、原创长文、CSDN 刷题镜像全文。
import type { APIRoute } from 'astro';
import { notes } from '../data/notes';
import { allRepos } from '../data/github';
import cache from '../data/github.json';
import { sectionBySlug } from '../data/sections';
import { getArticles, trackLabel } from '../data/articles';
import { markdownToPlain } from '../data/text';
import { csdnPosts } from '../data/csdn';
import { collectionsForArticle } from '../lib/articles-collections';

const readmes = (cache.readmes ?? {}) as Record<string, string | null>;

export const GET: APIRoute = () => {
  const payload = {
    generatedAt: new Date().toISOString(),
    notes: notes.map((n) => {
      const title = n.detailTitle ?? n.title;
      return {
        kind: 'note' as const,
        track: 'tech',
        title,
        shopTitle: n.title,
        section: n.section,
        sectionName: sectionBySlug.get(n.section)?.name ?? n.section,
        tags: n.tags,
        outline: n.outline,
        price: n.price,
        badges: n.badges,
        status: n.status,
        description: n.description ?? '',
        plain: n.description ?? '',
        url: `/notes/${n.id}/`,
        text: [title, n.title, ...n.tags, ...n.outline, n.description ?? '', n.status === 'removed' ? '已下架 已删除' : '在售', '笔记 试读'].join(' '),
      };
    }),
    repos: allRepos.map((r) => {
      const plain = markdownToPlain(readmes[r.name] ?? '');
      return {
        kind: 'repo' as const,
        track: 'tech',
        title: r.name,
        section: r.section,
        sectionName: sectionBySlug.get(r.section)?.name ?? r.section,
        type: r.type,
        language: r.language,
        star: r.stargazers_count,
        description: r.description ?? '',
        url: `/github/${r.name}/`,
        plain,
        text: [r.name, r.description ?? '', r.type, r.language ?? '', plain].join(' '),
      };
    }),
    articles: getArticles().map((a) => ({
      kind: 'article' as const,
      track: a.track,
      trackName: trackLabel[a.track],
      title: a.title,
      section: 'articles',
      sectionName: '原创长文',
      type: a.type,
      tags: a.tags,
      date: a.date ?? '',
      summary: a.summary ?? '',
      url: `/articles/${a.slug}/`,
      plain: a.plain,
      text: [a.title, a.type, trackLabel[a.track], ...a.tags, a.summary ?? '', a.plain, ...collectionsForArticle(a.slug).map((c) => `${c.title} ${c.subtitle}`)].join(' '),
    })),
    csdn: csdnPosts.map((p) => ({
      kind: 'csdn' as const,
      track: 'tech',
      title: p.displayTitle,
      fullTitle: p.title,
      section: 'csdn',
      sectionName: p.primaryColumnTitle,
      type: 'CSDN 题解',
      date: p.updatedAt,
      summary: p.summary,
      url: `/csdn/${p.id}/`,
      plain: p.plain,
      text: [p.title, p.displayTitle, p.summary, ...p.columnTitles, p.plain, 'CSDN 刷题'].join(' '),
    })),
  };
  return new Response(JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
