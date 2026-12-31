// src/data/feeds.ts
// RSS 2.0 生成：/rss.xml（全部原创长文）、/rss/tech.xml（技术轨）、/rss/essays.xml（叙事轨）。
import { getArticles, trackLabel, type Article } from './articles';
import { allRepos } from './github';
import { notes } from './notes';
import { sectionBySlug } from './sections';
import { site } from './site';
import { csdnPosts } from './csdn';

const base = site.url.replace(/\/$/, '');

export interface FeedItem {
  title: string;
  link: string;
  description: string;
  pubDate?: string;
  categories?: string[];
}

export function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function rfc822(value?: string): string | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toUTCString();
}

function excerpt(text: string, max = 160): string {
  const s = text.replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

export function articleItems(list: Article[]): FeedItem[] {
  return list.map((a) => ({
    title: a.title,
    link: `${base}/articles/${a.slug}/`,
    description: excerpt(a.summary ?? a.plain),
    pubDate: rfc822(a.date),
    categories: [trackLabel[a.track], a.type, ...a.tags],
  }));
}

export function renderFeed(input: {
  title: string;
  description: string;
  path: string;
  items: FeedItem[];
}): Response {
  const link = `${base}${input.path}`;
  const items = [...input.items].sort((a, b) => {
    const at = a.pubDate ? new Date(a.pubDate).getTime() : 0;
    const bt = b.pubDate ? new Date(b.pubDate).getTime() : 0;
    return bt - at;
  });
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(input.title)}</title>`,
    `    <link>${escapeXml(link)}</link>`,
    `    <description>${escapeXml(input.description)}</description>`,
    '    <language>zh-CN</language>',
    `    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(link)}" rel="self" type="application/rss+xml" />`,
    ...items.map((item) => {
      const parts = [
        '    <item>',
        `      <title>${escapeXml(item.title)}</title>`,
        `      <link>${escapeXml(item.link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(item.link)}</guid>`,
        `      <description>${escapeXml(item.description)}</description>`,
      ];
      if (item.pubDate) parts.push(`      <pubDate>${item.pubDate}</pubDate>`);
      for (const cat of item.categories ?? []) parts.push(`      <category>${escapeXml(cat)}</category>`);
      parts.push('    </item>');
      return parts.join('\n');
    }),
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
  return new Response(body, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
}

export function allArticlesFeed(): Response {
  return renderFeed({
    title: `${site.name} · 原创长文`,
    description: '全部原创长文，技术与叙事双轨混排。',
    path: '/rss.xml',
    items: articleItems(getArticles()),
  });
}

export function essaysFeed(): Response {
  const list = getArticles().filter((a) => a.track === 'narrative');
  return renderFeed({
    title: `${site.name} · 叙事轨`,
    description: '游戏、动漫、写作与生活随笔。',
    path: '/rss/essays.xml',
    items: articleItems(list),
  });
}

export function techFeed(): Response {
  const articles = getArticles().filter((a) => a.track === 'tech');
  const items: FeedItem[] = [...articleItems(articles)];

  // 技术轨里，GitHub 仓库以最近 push 时间作为条目时间。
  for (const r of allRepos) {
    const s = sectionBySlug.get(r.section);
    items.push({
      title: `仓库更新 · ${r.name}`,
      link: `${base}/github/${r.name}/`,
      description: excerpt(r.description ?? '该仓库未填写 description。'),
      pubDate: rfc822(r.pushed_at ?? undefined),
      categories: [s?.name ?? r.section, r.type, ...(r.language ? [r.language] : []), ...r.topics.slice(0, 4)],
    });
  }

  // 笔记没有绝对日期；RSS 允许省略 pubDate，放在无日期区。
  for (const n of notes.filter((x) => x.status !== 'removed')) {
    const s = sectionBySlug.get(n.section);
    items.push({
      title: `笔记 · ${n.title}`,
      link: `${base}/notes/${n.id}/`,
      description: `¥${n.price.toFixed(2)} · ${s?.name ?? n.section} · ${n.tags.join(' / ')}`,
      categories: [s?.name ?? n.section, ...n.tags],
    });
  }

  // CSDN 刷题镜像：链接指向站内全文页，便于技术轨订阅者直接阅读。
  for (const p of csdnPosts) {
    items.push({
      title: `刷题 · ${p.displayTitle}`,
      link: `${base}/csdn/${p.id}/`,
      description: excerpt(p.summary),
      pubDate: rfc822(p.updatedAt),
      categories: ['刷题', 'CSDN', ...p.columnTitles],
    });
  }

  return renderFeed({
    title: `${site.name} · 技术轨`,
    description: '技术长文、GitHub 仓库更新、在售笔记目录与 CSDN 刷题全文。',
    path: '/rss/tech.xml',
    items,
  });
}
