// src/lib/start-routes.ts
// 构建期解析「开工路线」：按 id / name / slug 从真实数据集合取出标题、链接与元信息。
// 任何引用缺失、笔记已下架（status === 'removed'）、CSDN 题解不存在，都会在这里被过滤并 warn；
// 同一条路线里相同 href 的步骤只保留第一条；过滤后少于 2 步的路线不渲染。
import { startRoutes, type StartRoute, type StartRouteMoreLink, type StartStep, type StartStepKind } from '../data/start-routes';
import { noteById, type Note } from '../data/notes';
import { allRepos, type DisplayRepo } from '../data/github';
import { getArticles, trackLabel, type Article } from '../data/articles';
import {
  sqlExercises,
  sqlCategoryLabels,
  sqlDifficultyLabels,
  type SqlExercise,
} from '../data/sql-practice';
import { readingGuide, type GuidePair } from '../data/reading-guide';
import { sectionBySlug } from '../data/sections';
import { csdnPosts, type CsdnPost } from '../data/csdn';

export const startKinds: StartStepKind[] = ['note', 'repo', 'article', 'sql'];

export const startKindLabels: Record<StartStepKind, string> = {
  note: '试读',
  repo: '仓库',
  article: '长文',
  sql: '练习',
};

export const startKindCodes: Record<StartStepKind, string> = {
  note: 'NOTE',
  repo: 'REPO',
  article: 'ART',
  sql: 'SQL',
};

export interface ResolvedStartStep {
  /** 路线内的步骤序号，从 1 开始（去重后的顺序）。 */
  ordinal: number;
  kind: StartStepKind;
  title: string;
  href: string;
  why: string;
  /** 真实数据派生的元信息：笔记价格 / 仓库语言与星标 / 文章轨与分钟数 / SQL 难度与题号等。 */
  meta: string[];
  /** 主链接的打开动作；SQL 只有 run 模式才写「去练」。 */
  action: string;
  /** SQL 题目的配套 CSDN 题解链接（对应文章真实存在时才有）。 */
  companion?: { href: string; label: string; title: string };
}

export interface ResolvedGuideNote {
  id: string;
  title: string;
  href: string;
  price: string;
}

/** 从 readingGuide 的真实 pick / wait 解析出的「先别买」提示框。 */
export interface ResolvedGuide {
  topic: string;
  verdict: string;
  reason: string;
  pick: ResolvedGuideNote;
  wait: ResolvedGuideNote;
}

export interface ResolvedStartRoute {
  id: string;
  title: string;
  goal: string;
  audience: string;
  /** 一句路线小结。 */
  summary: string;
  flow: string[];
  steps: ResolvedStartStep[];
  guide?: ResolvedGuide;
  more: StartRouteMoreLink[];
  /** 这条路线实际覆盖到的内容类型（按 note / repo / article / sql 的固定顺序）。 */
  kinds: StartStepKind[];
  /** 每种类型的步骤数，供路线头部的小标签展示。 */
  kindCounts: Array<{ kind: StartStepKind; count: number }>;
}

export interface StartRouteStats {
  routes: number;
  steps: number;
  /** 覆盖的内容类型数（跨路线去重）。 */
  kinds: number;
  /** 跨路线按主 href 去重后的条目数。 */
  uniqueEntries: number;
}

function warn(message: string) {
  console.warn(`[start-routes] ${message}`);
}

function noteHref(note: Note): string {
  return `/notes/${note.id}/`;
}

function priceLabel(note: Note): string {
  return `¥${note.price.toFixed(2)}`;
}

function toGuideNote(note: Note): ResolvedGuideNote {
  return { id: note.id, title: note.title, href: noteHref(note), price: priceLabel(note) };
}

function findGuide(pickId: string): GuidePair | undefined {
  return readingGuide.find((guide) => guide.pick === pickId);
}

interface ResolveContext {
  routeId: string;
  articles: Map<string, Article>;
  repos: Map<string, DisplayRepo>;
  exercises: Map<string, SqlExercise>;
  csdn: Map<string, CsdnPost>;
}

function resolveStep(step: StartStep, context: ResolveContext): ResolvedStartStep | null {
  const { routeId } = context;

  if (step.kind === 'note') {
    const note = noteById.get(step.id);
    if (!note) {
      warn(`路线「${routeId}」跳过条目：笔记 ${step.id} 不在 notes 中。`);
      return null;
    }
    if (note.status === 'removed') {
      warn(`路线「${routeId}」跳过条目：笔记 ${step.id}（${note.title}）已下架（removed），不推荐。`);
      return null;
    }
    return {
      ordinal: 0,
      kind: 'note',
      title: note.title,
      href: noteHref(note),
      why: step.why,
      meta: [sectionBySlug.get(note.section)?.name ?? note.section, priceLabel(note)],
      action: '去试读',
    };
  }

  if (step.kind === 'repo') {
    const repo = context.repos.get(step.name);
    if (!repo) {
      warn(`路线「${routeId}」跳过条目：仓库 ${step.name} 不在 allRepos 中（不存在或被过滤）。`);
      return null;
    }
    const section = sectionBySlug.get(repo.section);
    return {
      ordinal: 0,
      kind: 'repo',
      title: repo.name,
      href: `/github/${repo.name}/`,
      why: step.why,
      meta: [section?.name ?? repo.section, repo.language ?? '未标语言', `★ ${repo.stargazers_count}`],
      action: '读仓库档案',
    };
  }

  if (step.kind === 'article') {
    const article = context.articles.get(step.slug);
    if (!article) {
      warn(`路线「${routeId}」跳过条目：长文 ${step.slug} 不在 src/articles 中。`);
      return null;
    }
    return {
      ordinal: 0,
      kind: 'article',
      title: article.title,
      href: `/articles/${article.slug}/`,
      why: step.why,
      meta: [`${trackLabel[article.track]}轨`, article.type, `约 ${article.minutes} 分钟`],
      action: '读这篇长文',
    };
  }

  // step.kind === 'sql'
  const exercise = context.exercises.get(step.slug);
  if (!exercise) {
    warn(`路线「${routeId}」跳过条目：SQL 题 ${step.slug} 不在 sqlExercises 中。`);
    return null;
  }

  const meta = [
    sqlDifficultyLabels[exercise.difficulty],
    sqlCategoryLabels[exercise.category],
    `SQL 50 #${exercise.planOrder}`,
    exercise.mode === 'run' ? '可运行' : '只读题解',
  ];

  let companion: ResolvedStartStep['companion'];
  const post = context.csdn.get(exercise.articleId);
  if (post) {
    companion = {
      href: `/csdn/${post.id}/`,
      label: exercise.mode === 'run' ? '先读 CSDN 题解' : '读 CSDN 题解',
      title: post.displayTitle || post.title,
    };
  } else {
    warn(
      `路线「${routeId}」的 SQL 题 ${exercise.slug} 对应 CSDN 题解 ${exercise.articleId} 不在 csdnPosts 中，已省略题解入口。`,
    );
  }

  return {
    ordinal: 0,
    kind: 'sql',
    title: exercise.title,
    href: `/sql/?ex=${exercise.slug}`,
    why: step.why,
    meta,
    action: exercise.mode === 'run' ? '去练这道题' : '看只读题面',
    companion,
  };
}

function resolveGuide(routeId: string, pickId: string): ResolvedGuide | undefined {
  const guide = findGuide(pickId);
  if (!guide) {
    warn(`路线「${routeId}」找不到 pick 为 ${pickId} 的「先别买」分组，提示框已省略。`);
    return undefined;
  }

  // 只有 pick / wait 都还是可试读的在售笔记时，才展示这组提示。
  const pick = noteById.get(guide.pick);
  const wait = noteById.get(guide.wait);
  const missing = [
    !pick || pick.status === 'removed' ? guide.pick : '',
    !wait || wait.status === 'removed' ? guide.wait : '',
  ].filter(Boolean);
  if (missing.length) {
    warn(`路线「${routeId}」的「先别买」分组缺少可用笔记 ${missing.join('、')}，提示框已省略。`);
    return undefined;
  }

  return {
    topic: guide.topic,
    verdict: guide.verdict,
    reason: guide.reason,
    pick: toGuideNote(pick!),
    wait: toGuideNote(wait!),
  };
}

function resolveRoute(route: StartRoute, context: ResolveContext): ResolvedStartRoute | null {
  const steps: ResolvedStartStep[] = [];
  const seen = new Set<string>();

  for (const rawStep of route.steps) {
    const resolved = resolveStep(rawStep, context);
    if (!resolved) continue;
    if (seen.has(resolved.href)) {
      warn(`路线「${route.id}」内条目 ${resolved.href} 重复，只保留第一次出现。`);
      continue;
    }
    seen.add(resolved.href);
    resolved.ordinal = steps.length + 1;
    steps.push(resolved);
  }

  if (steps.length < 2) {
    warn(`路线「${route.id}」过滤后只剩 ${steps.length} 步（少于 2 步），不渲染。`);
    return null;
  }

  const guide = route.guidePickId ? resolveGuide(route.id, route.guidePickId) : undefined;
  const kinds = startKinds.filter((kind) => steps.some((step) => step.kind === kind));
  const kindCounts = kinds.map((kind) => ({
    kind,
    count: steps.filter((step) => step.kind === kind).length,
  }));

  return {
    id: route.id,
    title: route.title,
    goal: route.goal,
    audience: route.audience,
    summary: route.summary,
    flow: route.flow ?? [],
    steps,
    guide,
    more: route.more ?? [],
    kinds,
    kindCounts,
  };
}

let cachedRoutes: ResolvedStartRoute[] | null = null;

export function getResolvedStartRoutes(): ResolvedStartRoute[] {
  if (cachedRoutes) return cachedRoutes;

  const context: ResolveContext = {
    routeId: '',
    articles: new Map(getArticles().map((article) => [article.slug, article])),
    repos: new Map(allRepos.map((repo) => [repo.name, repo])),
    exercises: new Map(sqlExercises.map((exercise) => [exercise.slug, exercise])),
    csdn: new Map(csdnPosts.map((post) => [post.id, post])),
  };

  const ids = new Set<string>();
  const resolved: ResolvedStartRoute[] = [];
  for (const route of startRoutes) {
    if (ids.has(route.id)) {
      warn(`路线 id「${route.id}」重复，只保留第一次出现。`);
      continue;
    }
    ids.add(route.id);
    if (!/^[a-z0-9-]+$/.test(route.id)) {
      warn(`路线 id「${route.id}」含非小写字母、数字或连字符，锚点可能不稳定。`);
    }
    const item = resolveRoute(route, { ...context, routeId: route.id });
    if (item) resolved.push(item);
  }

  cachedRoutes = resolved;
  return cachedRoutes;
}

export function getStartStats(routes: ResolvedStartRoute[]): StartRouteStats {
  const kinds = new Set<StartStepKind>();
  const hrefs = new Set<string>();
  let steps = 0;
  for (const route of routes) {
    for (const step of route.steps) {
      steps += 1;
      kinds.add(step.kind);
      hrefs.add(step.href);
    }
  }
  return { routes: routes.length, steps, kinds: kinds.size, uniqueEntries: hrefs.size };
}
