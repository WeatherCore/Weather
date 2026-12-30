// src/scripts/shelf.ts
// 本地书架 / 已读进度：只读写当前浏览器的 localStorage，不上传、不跨设备。
export type ShelfKind = 'csdn' | 'note' | 'repo' | 'article';

export interface ShelfItem {
  kind: ShelfKind;
  id: string;
  title: string;
  url: string;
  meta?: string;
  savedAt?: number;
  seenAt?: number;
}

const SAVED_KEY = 'liyenia-shelf-v1';
const READ_KEY = 'liyenia-read-v1';

function readList(key: string): ShelfItem[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ShelfItem =>
      !!item && typeof item === 'object' && typeof item.kind === 'string' && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.url === 'string',
    );
  } catch {
    return [];
  }
}

function writeList(key: string, items: ShelfItem[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // 隐私模式/配额满时静默失败；页面仍可使用，只是不持久化。
  }
}

function sameItem(a: Pick<ShelfItem, 'kind' | 'id'>, kind: string, id: string): boolean {
  return a.kind === kind && a.id === id;
}

export function getSavedItems(): ShelfItem[] {
  return readList(SAVED_KEY).sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
}

export function getReadItems(): ShelfItem[] {
  return readList(READ_KEY).sort((a, b) => (b.seenAt ?? 0) - (a.seenAt ?? 0));
}

export function isSaved(kind: string, id: string): boolean {
  return readList(SAVED_KEY).some((item) => sameItem(item, kind, id));
}

export function isRead(kind: string, id: string): boolean {
  return readList(READ_KEY).some((item) => sameItem(item, kind, id));
}

/** 返回操作后的状态：true = 已加入书架。 */
export function toggleSaved(item: ShelfItem): boolean {
  const list = readList(SAVED_KEY);
  const index = list.findIndex((entry) => sameItem(entry, item.kind, item.id));
  if (index >= 0) {
    list.splice(index, 1);
    writeList(SAVED_KEY, list);
    return false;
  }
  list.push({ ...item, savedAt: Date.now() });
  writeList(SAVED_KEY, list);
  return true;
}

export function markRead(item: ShelfItem): void {
  const list = readList(READ_KEY);
  const index = list.findIndex((entry) => sameItem(entry, item.kind, item.id));
  if (index >= 0) {
    list[index] = { ...list[index], ...item, seenAt: Date.now() };
  } else {
    list.push({ ...item, seenAt: Date.now() });
  }
  writeList(READ_KEY, list);
}

export function removeSaved(kind: string, id: string): void {
  writeList(SAVED_KEY, readList(SAVED_KEY).filter((item) => !sameItem(item, kind, id)));
}

export function removeRead(kind: string, id: string): void {
  writeList(READ_KEY, readList(READ_KEY).filter((item) => !sameItem(item, kind, id)));
}

export function clearSaved(): void {
  writeList(SAVED_KEY, []);
}

export function clearRead(): void {
  writeList(READ_KEY, []);
}

function incomingItem(raw: unknown): ShelfItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const kind = String(value.kind || '');
  const id = String(value.id || '');
  const title = String(value.title || '');
  const url = String(value.url || '');
  if ((kind !== 'csdn' && kind !== 'note' && kind !== 'repo' && kind !== 'article') || !id || !title || !url.startsWith('/') || url.startsWith('//')) {
    return null;
  }
  return {
    kind: kind as ShelfKind,
    id,
    title,
    url,
    meta: value.meta ? String(value.meta) : '',
  };
}

/** 合并导入/分享的书架项：只加入本地还没有的条目，返回新增数量。 */
export function mergeSavedItems(items: unknown[]): number {
  const list = readList(SAVED_KEY);
  let added = 0;
  for (const raw of items) {
    const item = incomingItem(raw);
    if (!item || list.some((entry) => sameItem(entry, item.kind, item.id))) continue;
    list.push({ ...item, savedAt: Date.now() });
    added++;
  }
  writeList(SAVED_KEY, list);
  return added;
}

/** 合并导入的已读记录；只加入本地还没有的条目，返回新增数量。 */
export function mergeReadItems(items: unknown[]): number {
  const list = readList(READ_KEY);
  let added = 0;
  for (const raw of items) {
    const item = incomingItem(raw);
    if (!item || list.some((entry) => sameItem(entry, item.kind, item.id))) continue;
    list.push({ ...item, seenAt: Date.now() });
    added++;
  }
  writeList(READ_KEY, list);
  return added;
}
