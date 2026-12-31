import type { APIRoute } from 'astro';
import { notes } from '../data/notes';
import { sections } from '../data/sections';
import { allRepos } from '../data/github';
import { getArticles } from '../data/articles';
import { site } from '../data/site';
import { csdnSyncedAt } from '../data/csdn';

const base = site.url.replace(/\/$/, '');

export const GET: APIRoute = () => {
  const entries: Array<{ path: string; lastmod?: string }> = [
    { path: '/' },
    { path: '/notes/' },
    { path: '/github/' },
    { path: '/articles/' },
    { path: '/timeline/' },
    { path: '/search/' },
    { path: '/voice/' },
    { path: '/projects/' },
    { path: '/radio/' },
    { path: '/map/' },
    { path: '/year/' },
    { path: '/articles/collections/' },
    { path: '/start/' },
    { path: '/status/' },
    { path: '/articles/play/' },
    { path: '/articles/constellation/' },
    { path: '/github/shelf/' },
    { path: '/verify/' },
    { path: '/listening/' },
    { path: '/csdn/', lastmod: csdnSyncedAt ? csdnSyncedAt.slice(0, 10) : undefined },
    { path: '/sql/' },
    { path: '/about/' },
    ...sections.map((s) => ({ path: `/sections/${s.slug}/` })),
    ...notes.map((n) => ({ path: `/notes/${n.id}/` })),
    ...allRepos.map((r) => ({ path: `/github/${r.name}/` })),
    ...getArticles().map((a) => ({ path: `/articles/${a.slug}/`, lastmod: a.date })),
  ];

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map(({ path, lastmod }) => {
      const loc = `${base}${path}`;
      return [
        '  <url>',
        `    <loc>${loc}</loc>`,
        ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
        '  </url>',
      ].join('\n');
    }),
    '</urlset>',
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
