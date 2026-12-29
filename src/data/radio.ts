// src/data/radio.ts
// 湖上电台：把 19 条预生成语音版按日期排成一条时间线（不是推荐流）。
// 这里只做排序与元数据整理，实际播放由 /radio/ 页面的 <audio> 完成。
import { getArticles } from './articles';
import audioManifest from './audio.json';
import audioMeta from './audio-meta.json';

export interface RadioEpisode {
  slug: string;
  title: string;
  type: string;
  date: string;
  summary: string;
  tags: string[];
  minutes: number;
  src: string;
  duration: number;
  bytes: number;
}

const manifest = audioManifest as Record<string, string>;
const meta = audioMeta as Record<string, { duration: number; bytes: number }>;

export const radioEpisodes: RadioEpisode[] = getArticles()
  .filter((a) => Boolean(manifest[a.slug]))
  .map((a) => ({
    slug: a.slug,
    title: a.title,
    type: a.type,
    date: a.date ?? '',
    summary: a.summary ?? '',
    tags: a.tags,
    minutes: a.minutes,
    src: manifest[a.slug],
    duration: meta[a.slug]?.duration ?? 0,
    bytes: meta[a.slug]?.bytes ?? 0,
  }));

export const radioTotalDuration = radioEpisodes.reduce((sum, e) => sum + e.duration, 0);
export const radioTotalBytes = radioEpisodes.reduce((sum, e) => sum + e.bytes, 0);

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h} 小时 ${m} 分`;
  return `${m} 分 ${String(r).padStart(2, '0')} 秒`;
}
