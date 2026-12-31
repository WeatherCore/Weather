// src/lib/lake-progress.ts
// 湖心学院「浮起来」的判定口径（纯函数 + 本机读取器，页面与测试共用同一套规则）。
// 规则（满足任一即浮起）：
//   A. 已读条数过半：全站可读的 110 条（笔记目录 30 + 仓库 42 + 长文 19 + 刷题 19）中，本机已读 >= 一半（55）。
//   B. 长文读完且 SQL 过半：19 篇原创长文全部打开过，且可运行 SQL 完成数 >= 一半（15 道则 >= 8）。
// 已读数按 kind 封顶在真实总数内，避免手改 localStorage 把进度刷成 999%。

export type LakeKind = 'note' | 'repo' | 'article' | 'csdn';

export interface LakeTotals {
  note: number;
  repo: number;
  article: number;
  csdn: number;
  sqlRunnable: number;
}

export interface AcademyProgress {
  total: number;
  readTotal: number;
  readRatio: number;
  byKind: Record<LakeKind, number>;
  sqlDoneCount: number;
  sqlHalfTarget: number;
  readHalfTarget: number;
  readHalfReached: boolean;
  essayAllRead: boolean;
  sqlHalfReached: boolean;
  essaySqlReached: boolean;
  unlocked: boolean;
  /** 浮起依据的简短口径，用于毕业证/页面解释（未解锁时也可显示差多少）。 */
  reason: string;
}

const KINDS: LakeKind[] = ['note', 'repo', 'article', 'csdn'];
const READ_KEY = 'liyenia-read-v1';
const SQL_DONE_KEY = 'liyenia-sql-done-v1';

export function computeAcademyProgress(input: {
  readItems: unknown;
  sqlDone: unknown;
  totals: LakeTotals;
  runnableSqlSlugs: string[];
}): AcademyProgress {
  const { totals, runnableSqlSlugs } = input;
  const counts: Record<LakeKind, number> = { note: 0, repo: 0, article: 0, csdn: 0 };
  const seen = new Set<string>();
  if (Array.isArray(input.readItems)) {
    for (const item of input.readItems) {
      if (!item || typeof item !== 'object') continue;
      const kind = (item as { kind?: unknown }).kind;
      const id = (item as { id?: unknown }).id;
      if (typeof kind !== 'string' || !KINDS.includes(kind as LakeKind) || typeof id !== 'string' || !id) continue;
      const key = `${kind}:${id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      counts[kind as LakeKind]++;
    }
  }
  const capped: Record<LakeKind, number> = {
    note: Math.min(totals.note, counts.note),
    repo: Math.min(totals.repo, counts.repo),
    article: Math.min(totals.article, counts.article),
    csdn: Math.min(totals.csdn, counts.csdn),
  };
  const total = totals.note + totals.repo + totals.article + totals.csdn;
  const readTotal = capped.note + capped.repo + capped.article + capped.csdn;
  const readHalfTarget = Math.ceil(total / 2);
  const readHalfReached = total > 0 && readTotal >= readHalfTarget;

  const validRunnable = new Set(runnableSqlSlugs);
  const sqlSeen = new Set<string>();
  if (Array.isArray(input.sqlDone)) {
    for (const s of input.sqlDone) if (typeof s === 'string' && validRunnable.has(s)) sqlSeen.add(s);
  }
  const sqlDoneCount = Math.min(totals.sqlRunnable, sqlSeen.size);
  const sqlHalfTarget = Math.ceil(totals.sqlRunnable / 2);
  const sqlHalfReached = totals.sqlRunnable > 0 && sqlDoneCount >= sqlHalfTarget;
  const essayAllRead = totals.article > 0 && capped.article >= totals.article;
  const essaySqlReached = essayAllRead && sqlHalfReached;
  const unlocked = readHalfReached || essaySqlReached;

  const reason = readHalfReached
    ? `本机已读 ${readTotal}/${total}，已越过湖的一半。`
    : essaySqlReached
      ? `19 篇长文全部读过，SQL 已跑通 ${sqlDoneCount}/${totals.sqlRunnable}（过半）。`
      : `还差 ${Math.max(0, readHalfTarget - readTotal)} 条达到已读过半（${readTotal}/${total}）；或读完 19 篇长文（已读 ${capped.article}）并让 SQL 过半（已跑通 ${sqlDoneCount}/${totals.sqlRunnable}，过半需 ${sqlHalfTarget}）。`;

  return {
    total,
    readTotal,
    readRatio: total > 0 ? readTotal / total : 0,
    byKind: capped,
    sqlDoneCount,
    sqlHalfTarget,
    readHalfTarget,
    readHalfReached,
    essayAllRead,
    sqlHalfReached,
    essaySqlReached,
    unlocked,
    reason,
  };
}

/** 浏览器端读取本机存储并计算；调用方传入构建期算好的 totals 与可运行 SQL slug。 */
export function readAcademyProgress(totals: LakeTotals, runnableSqlSlugs: string[]): AcademyProgress {
  let readItems: unknown = [];
  let sqlDone: unknown = [];
  try { readItems = JSON.parse(localStorage.getItem(READ_KEY) || '[]'); } catch {}
  try { sqlDone = JSON.parse(localStorage.getItem(SQL_DONE_KEY) || '[]'); } catch {}
  return computeAcademyProgress({ readItems, sqlDone, totals, runnableSqlSlugs });
}
