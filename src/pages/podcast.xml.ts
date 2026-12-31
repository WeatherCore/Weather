// src/pages/podcast.xml.ts
// 播客 RSS 2.0（iTunes 标签）：19 条预生成语音 mp3 作为 enclosure，供播客客户端订阅。
import type { APIRoute } from 'astro';
import { getArticles } from '../data/articles';
import audioManifest from '../data/audio.json';
import audioMeta from '../data/audio-meta.json';
import { site } from '../data/site';
import { escapeXml } from '../data/feeds';

const base = site.url.replace(/\/$/, '');
const manifest = audioManifest as Record<string, string>;
const meta = audioMeta as Record<string, { duration: number; bytes: number }>;

export const GET: APIRoute = () => {
  const episodes = getArticles().filter((a) => Boolean(manifest[a.slug]));
  const items = episodes.map((a) => {
    const src = `${base}${manifest[a.slug]}`;
    const m = meta[a.slug] ?? { duration: 0, bytes: 0 };
    const pub = a.date ? new Date(`${a.date}T12:00:00+08:00`).toUTCString() : new Date().toUTCString();
    return [
      '    <item>',
      `      <title>${escapeXml(a.title)}</title>`,
      `      <link>${escapeXml(`${base}/articles/${a.slug}/`)}</link>`,
      `      <guid isPermaLink="false">liyenia-audio-${escapeXml(a.slug)}</guid>`,
      `      <pubDate>${pub}</pubDate>`,
      `      <description>${escapeXml(a.summary ?? `${a.title} · 湖上电台语音版`)}</description>`,
      `      <enclosure url="${escapeXml(src)}" length="${m.bytes}" type="audio/mpeg" />`,
      `      <itunes:duration>${m.duration}</itunes:duration>`,
      `      <itunes:author>${escapeXml(site.name)}</itunes:author>`,
      ...a.tags.map((tag) => `      <category>${escapeXml(tag)}</category>`),
      '    </item>',
    ].join('\n');
  });
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(`${site.name} · 湖上电台`)}</title>`,
    `    <link>${escapeXml(`${base}/radio/`)}</link>`,
    `    <atom:link href="${escapeXml(`${base}/podcast.xml`)}" rel="self" type="application/rss+xml" />`,
    `    <description>${escapeXml('原创长文的预生成语音版，按日期连播；没有路标的湖，也没有推荐流。')}</description>`,
    '    <language>zh-CN</language>',
    `    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>`,
    `    <itunes:author>${escapeXml(site.name)}</itunes:author>`,
    '    <itunes:category text="Society &amp; Culture" />',
    ...(site.links.email
      ? [
          '    <itunes:owner>',
          `      <itunes:name>${escapeXml(site.name)}</itunes:name>`,
          `      <itunes:email>${escapeXml(site.links.email)}</itunes:email>`,
          '    </itunes:owner>',
        ]
      : []),
    `    <itunes:summary>${escapeXml('原创长文的预生成语音版，按日期连播。')}</itunes:summary>`,
    '    <itunes:explicit>false</itunes:explicit>',
    '    <itunes:type>episodic</itunes:type>',
    '    <itunes:image href="' + escapeXml(`${base}/podcast-cover.png`) + '" />',
    '    <image>',
    `      <url>${escapeXml(`${base}/podcast-cover.png`)}</url>`,
    `      <title>${escapeXml(`${site.name} · 湖上电台`)}</title>`,
    `      <link>${escapeXml(`${base}/radio/`)}</link>`,
    '    </image>',
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
