// src/lib/sql-wrong.ts
// SQL 错题簿：只读写当前浏览器的 localStorage，不上传、不跨设备。
// 只记录题库里仍然存在、且可运行的题（mode === 'run'）；只读题解与未知 slug 一律忽略。
// 注意：这里的「未解决错题」与「已完成进度」是两套独立语义，不要用 countRunnableSqlDone
// 的完成计数来推算错题；清空 SQL 完成进度（clearSqlDone）也不会清空本错题簿。
import { sqlExercises } from '../data/sql-practice';

export const SQL_WRONG_KEY = 'liyenia-sql-wrong-v1';
export const SQL_WRONG_SQL_MAX = 1200;
export const SQL_WRONG_MESSAGE_MAX = 240;
export const SQL_WRONG_COUNT_MAX = 9999;

export interface SqlWrongRecord {
  slug: string;
  /** 未解决状态下累计失败的次数（答对后整条移除，再错从 1 重新计）。 */
  count: number;
  firstAt: number;
  lastAt: number;
  sql: string;
  message: string;
}

const runnableSqlSlugs = new Set(
  sqlExercises.filter((item) => item.mode === 'run').map((item) => item.slug),
);

/** 只有题库里真实存在、可运行的题才允许进入错题簿。 */
export function isRunnableSqlSlug(slug: string): boolean {
  return runnableSqlSlugs.has(slug);
}

function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

/** 摘要只存纯文本：压掉控制字符与换行，避免把格式/终端转义带进页面与导出的 SVG。 */
function plainSummary(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function validTime(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function sanitizeRecord(raw: unknown): SqlWrongRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const slug = typeof value.slug === 'string' ? value.slug : '';
  if (!runnableSqlSlugs.has(slug)) return null;
  const firstAt = validTime(value.firstAt);
  const lastAtRaw = validTime(value.lastAt);
  const anchor = lastAtRaw || firstAt;
  if (!anchor) return null;
  const rawCount = typeof value.count === 'number' && Number.isFinite(value.count)
    ? Math.floor(value.count)
    : 1;
  const count = Math.max(1, Math.min(SQL_WRONG_COUNT_MAX, rawCount));
  return {
    slug,
    count,
    firstAt: firstAt || anchor,
    lastAt: lastAtRaw || anchor,
    sql: clip(typeof value.sql === 'string' ? value.sql : '', SQL_WRONG_SQL_MAX),
    message: clip(plainSummary(value.message), SQL_WRONG_MESSAGE_MAX),
  };
}

/** 读取全部未解决错题，按最近一次出错时间倒序；非法/未知 slug 的记录会被忽略。 */
export function getSqlWrong(): SqlWrongRecord[] {
  try {
    const raw = localStorage.getItem(SQL_WRONG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const bySlug = new Map<string, SqlWrongRecord>();
    for (const item of parsed) {
      const record = sanitizeRecord(item);
      if (!record) continue;
      const existing = bySlug.get(record.slug);
      // 同一 slug 出现重复记录（来自被手改过的数据）只保留最近的一条，不累加次数。
      if (!existing || record.lastAt > existing.lastAt) bySlug.set(record.slug, record);
    }
    return [...bySlug.values()].sort((a, b) => b.lastAt - a.lastAt || a.slug.localeCompare(b.slug));
  } catch {
    return [];
  }
}

function writeSqlWrong(list: SqlWrongRecord[]): void {
  try {
    if (!list.length) {
      localStorage.removeItem(SQL_WRONG_KEY);
      return;
    }
    localStorage.setItem(SQL_WRONG_KEY, JSON.stringify(list));
  } catch {
    // 隐私模式或配额满时静默失败：页面仍可使用，只是不持久化。
  }
}

/**
 * 记录一次未通过的运行：count + 1，更新 lastAt / sql / message，保留 firstAt。
 * 不是可运行题时返回 null 且不写入；每次调用对应一次失败（由调用方保证不重复计数）。
 */
export function recordSqlWrong(slug: string, sql: unknown, message: unknown): SqlWrongRecord | null {
  if (!runnableSqlSlugs.has(slug)) return null;
  const now = Date.now();
  const list = getSqlWrong();
  const existing = list.find((item) => item.slug === slug);
  const cleanSql = clip(typeof sql === 'string' ? sql : '', SQL_WRONG_SQL_MAX);
  const cleanMessage = clip(plainSummary(message) || '未通过', SQL_WRONG_MESSAGE_MAX);
  const record: SqlWrongRecord = existing
    ? {
        ...existing,
        count: Math.min(SQL_WRONG_COUNT_MAX, existing.count + 1),
        lastAt: Math.max(now, existing.lastAt),
        sql: cleanSql,
        message: cleanMessage,
      }
    : { slug, count: 1, firstAt: now, lastAt: now, sql: cleanSql, message: cleanMessage };
  const next = [record, ...list.filter((item) => item.slug !== slug)]
    .sort((a, b) => b.lastAt - a.lastAt || a.slug.localeCompare(b.slug));
  writeSqlWrong(next);
  return record;
}

/** 通过/订正后移除；返回是否真的移除了记录。 */
export function removeSqlWrong(slug: string): boolean {
  const list = getSqlWrong();
  const next = list.filter((item) => item.slug !== slug);
  if (next.length === list.length) return false;
  writeSqlWrong(next);
  return true;
}

/** 清空错题簿（只删错题 key，不动完成进度与草稿）。 */
export function clearSqlWrong(): void {
  try {
    localStorage.removeItem(SQL_WRONG_KEY);
  } catch {}
}

/** 未解决错题的道数（按 slug 去重后的有效记录数）。 */
export function countPendingSqlWrong(): number {
  return getSqlWrong().length;
}
