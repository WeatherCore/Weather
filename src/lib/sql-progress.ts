// src/lib/sql-progress.ts
// SQL 练习室的题号映射与完成进度（localStorage）读取工具，供 /csdn/[id]/ 与 /report/ 使用。
// 进度 key 与 /sql/ 页面写入的 key 保持一致；题号解析直接读 sql-practice.ts，不另存一份。
import { sqlExercises } from '../data/sql-practice';

export const SQL_DONE_KEY = 'liyenia-sql-done-v1';
const runnableSqlSlugs = new Set(
  sqlExercises.filter((item) => item.mode === 'run').map((item) => item.slug),
);

/**
 * 全站统一的「已完成 SQL 题数」口径：只认题库里仍然存在、且可运行的题（去重）。
 * 练习室、阅读报告、书架、首页、CSDN 提示条都必须用它，不能直接拿数组长度当完成数。
 */
export function countRunnableSqlDone(done: unknown): number {
  if (!Array.isArray(done)) return 0;
  const unique = new Set<string>();
  for (const item of done) {
    if (typeof item === 'string' && runnableSqlSlugs.has(item)) unique.add(item);
  }
  return unique.size;
}

export interface SqlExerciseLink {
  slug: string;
  planOrder: number;
  title: string;
  mode: 'run' | 'readonly';
  category: string;
  difficulty: string;
}

/** CSDN 文章 id → 对应练习题（没有对应练习的文章返回 null）。 */
export function exerciseForArticle(articleId: string): SqlExerciseLink | null {
  const ex = sqlExercises.find((item) => item.articleId === articleId);
  if (!ex) return null;
  return {
    slug: ex.slug,
    planOrder: ex.planOrder,
    title: ex.title,
    mode: ex.mode,
    category: ex.category,
    difficulty: ex.difficulty,
  };
}

export function getSqlDone(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(SQL_DONE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function clearSqlDone(): void {
  try {
    localStorage.removeItem(SQL_DONE_KEY);
  } catch {}
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && key.startsWith('wy-sql-draft-')) localStorage.removeItem(key);
    }
  } catch {}
}
