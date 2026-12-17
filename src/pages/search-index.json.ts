// src/pages/search-index.json.ts
// 构建时生成静态索引文件 /search-index.json（共识 Q41=A）。
// 覆盖 38 份 README 全文、description、笔记标题/标签/outline，纯前端检索用，无后端。
import type { APIRoute } from 'astro';
import { notes } from '../data/notes';
import { allRepos } from '../data/github';
import cache from '../data/github.json';
import { sectionBySlug } from '../data/sections';

const readmes = (cache.readmes ?? {}) as Record<string, string | null>;

export const GET: APIRoute = () => {
  const payload = {
    generatedAt: new Date().toISOString(),
    notes: notes.map((n) => ({
      kind: 'note' as const,
      title: n.title,
      section: n.section,
      sectionName: sectionBySlug.get(n.section)?.name ?? n.section,
      tags: n.tags,
      outline: n.outline,
      price: n.price,
      badges: n.badges,
      url: `/notes/${n.id}/`,
      text: [n.title, ...n.tags, ...n.outline].join(' '),
    })),
    repos: allRepos.map((r) => ({
      kind: 'repo' as const,
      title: r.name,
      section: r.section,
      sectionName: sectionBySlug.get(r.section)?.name ?? r.section,
      type: r.type,
      language: r.language,
      star: r.stargazers_count,
      description: r.description ?? '',
      readme: readmes[r.name] ?? '',
      url: `/github/${r.name}/`,
      text: [r.name, r.description ?? '', r.type, r.language ?? '', readmes[r.name] ?? ''].join(' '),
    })),
  };
  return new Response(JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
