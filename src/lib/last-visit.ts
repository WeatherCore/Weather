// src/lib/last-visit.ts
// 本机浏览记忆：记录最近一次访问过的内容入口与已读集合，供「继续读」板块与未读漫游使用。
// 只读写 localStorage，不上传；具体 key 与 src/scripts/shelf.ts 保持一致。
export const SHELF_READ_KEY = 'liyenia-read-v1';
export const LAST_VISIT_KEY = 'liyenia-last-visit-v1';

export interface VisitItem {
  kind: 'csdn' | 'note' | 'repo' | 'article';
  id: string;
  title: string;
  url: string;
  meta?: string;
  seenAt?: number;
}

export interface LastVisit extends VisitItem {
  visitedAt: number;
}

export function getReadItems(): VisitItem[] {
  try {
    const raw = localStorage.getItem(SHELF_READ_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is VisitItem =>
          !!item && typeof item === 'object' && typeof item.kind === 'string' && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.url === 'string')
      : [];
  } catch {
    return [];
  }
}

export function isReadItem(kind: string, id: string): boolean {
  return getReadItems().some((item) => item.kind === kind && item.id === id);
}

export function getLastVisit(): LastVisit | null {
  try {
    const raw = localStorage.getItem(LAST_VISIT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.url !== 'string' || typeof parsed.title !== 'string') return null;
    return parsed as LastVisit;
  } catch {
    return null;
  }
}

export function recordVisit(item: Omit<VisitItem, 'seenAt'>): void {
  try {
    // 每次打开都刷新时间：反复读同一篇时，「上次打开」也应该是刚刚，而不是第一次。
    const record: LastVisit = { ...item, visitedAt: Date.now() };
    localStorage.setItem(LAST_VISIT_KEY, JSON.stringify(record));
  } catch {}
}
