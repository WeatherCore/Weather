// src/data/github.ts
// GitHub 数据加工层。原始数据在 src/data/github.json，由 scripts/fetch-github.mjs 构建前刷新；
// 刷新失败沿用缓存（共识 Q30=A），本文件只做规则化处理，不产生任何虚构数据。
//
// 三条共识规则集中在这里，透明可调：
//  Q26 过滤：排除 fork、排除空白笔记/教程型仓库
//  Q27 类型：项目与 skill 合并一类，仅用 type 标签区分
//  Q29 方向：以 language 为主，null 时按名字关键词猜一次，仍判不出落「其它」

import cache from './github.json';
import type { Direction } from './notes';

export interface Repo {
  name: string;
  full_name: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  topics: string[];
  fork: boolean;
  archived: boolean;
  size: number;
  license: string | null;
  created_at: string | null;
  updated_at: string | null;
  pushed_at: string | null;
  homepage: string | null;
  html_url: string;
}

export interface DisplayRepo extends Repo {
  section: Direction;
  type: 'project' | 'skill';
  shortDescription: string;
}

// Q26：空白笔记/教程型仓库的名字特征。匹配即排除，不做人工名单。
export const NOTE_PATTERNS: RegExp[] = [
  /notes?/i,
  /tutorial/i,
  /\bguide\b|-guide|guide-/i,
  /playbook/i,
  /designpatterns/i,
  /typehint/i,
  /principles/i,
  /-commands?/i,
  /questions?-with-answers/i,
  /stats?/i,
  /^\d+$/,
  /^note\d+/i,
  /scrapy-spider/i,
  /python-data-analysis/i,
  /llm-powered-autonomous-agents/i,
  /tech-finds-deep-dive/i,
];

// Q29：language → 6 个技术方向，颜色沿用 src/data/sections.ts。
const LANG_MAP: Record<string, Direction> = {
  Python: 'ai-rag',
  Java: 'java-backend',
  TypeScript: 'lang-tools',
  JavaScript: 'lang-tools',
  HTML: 'lang-tools',
  CSS: 'lang-tools',
  'Jupyter Notebook': 'other',
  Makefile: 'cloud-ops',
};

// Q29：language 为 null 时的名字关键词兜底。
const NAME_HINTS: Array<[RegExp, Direction]> = [
  [/rag|agent|llm|multimodal|milvus|ollama|langgraph|openclaw|gewu|gallerymind|research|studio/i, 'ai-rag'],
  [/linux|kernel|cloud|docker|kubernetes|jenkins|minio|ops|shell/i, 'cloud-ops'],
  [/spring|java|jvm|redis|mybatis|hutool|thread|mall|ticket|seckill|ruoyi|peakpoint/i, 'java-backend'],
  [/web|nmap|security|attack|firewall|vuln|scan|surf/i, 'security'],
  [/git|pandoc|pdf|typescript|python|c\+\+|regex|terminal|scrapy|typeddict|pydantic|note/i, 'lang-tools'],
];

function toSection(repo: Repo): Direction {
  if (repo.language && LANG_MAP[repo.language]) return LANG_MAP[repo.language];
  for (const [pattern, dir] of NAME_HINTS) if (pattern.test(repo.name)) return dir;
  return 'other';
}

function toType(repo: Repo): 'project' | 'skill' {
  const text = `${repo.name} ${repo.description ?? ''}`;
  return /\bskill\b|skill\.md|agent skill|ai skill/i.test(text) ? 'skill' : 'project';
}

function truncate(text: string | null, n = 62): string {
  if (!text) return '';
  return text.length > n ? `${text.slice(0, n)}…` : text;
}

export interface RepoFilterRule {
  code: 'fork' | 'archived' | 'note-name' | null;
  label: string;
  rule: string;
}

/** 一个仓库被排除在 /github/ 之外的规则与原因（供 /sunken/ 湖底陈列室原样展示）。 */
export function repoFilterRule(repo: Pick<Repo, 'name' | 'fork' | 'archived'>): RepoFilterRule {
  if (repo.fork) {
    return { code: 'fork', label: 'fork 镜像', rule: 'Q26：排除 fork（r.fork === true），不作为原创仓库展出' };
  }
  if (repo.archived) {
    return { code: 'archived', label: '已归档', rule: 'Q26：排除 archived（r.archived === true）' };
  }
  const hit = NOTE_PATTERNS.find((p) => p.test(repo.name));
  if (hit) {
    return { code: 'note-name', label: '名字像笔记/教程', rule: `Q26：名字命中 NOTE_PATTERNS（${hit.source}）` };
  }
  return { code: null, label: '合规展出', rule: '通过 Q26 过滤' };
}

const raw = (cache.repos ?? []) as Repo[];

export const githubMeta = cache.meta;

// Q26：合规仓库全量，供 /github/ 页的 6 方向表格使用。
export const allRepos: DisplayRepo[] = raw
  .filter((r) => !r.fork && !r.archived)
  .filter((r) => !NOTE_PATTERNS.some((p) => p.test(r.name)))
  .map((r) => ({
    ...r,
    section: toSection(r),
    type: toType(r),
    shortDescription: truncate(r.description),
  }));

/** 被 Q26 规则沉到湖底的仓库（不生成站内详情页；展示时只能链到 GitHub 原地址）。 */
export const filteredRepos = raw
  .filter((r) => r.fork || r.archived || NOTE_PATTERNS.some((p) => p.test(r.name)))
  .map((r) => ({
    name: r.name,
    full_name: r.full_name,
    description: r.description,
    language: r.language,
    stargazers_count: r.stargazers_count,
    html_url: r.html_url,
    created_at: r.created_at,
    pushed_at: r.pushed_at,
    fork: r.fork,
    archived: r.archived,
    filter: repoFilterRule(r),
  }))
  .sort((a, b) => a.filter.code.localeCompare(b.filter.code) || a.name.localeCompare(b.name));

const byName = new Map(raw.map((r) => [r.name, r]));

// Q32：首页 6 个置顶，顺序照 GitHub 主页 Pinned 区块原样。
export const pinnedRepos: DisplayRepo[] = (cache.pinned ?? [])
  .map((name) => byName.get(name))
  .filter((r): r is Repo => Boolean(r))
  .map((r) => ({
    ...r,
    section: toSection(r),
    type: toType(r),
    shortDescription: truncate(r.description),
  }));

export const reposBySection = new Map<Direction, DisplayRepo[]>();
for (const r of allRepos) {
  const list = reposBySection.get(r.section) ?? [];
  list.push(r);
  reposBySection.set(r.section, list);
}
for (const list of reposBySection.values()) {
  list.sort((a, b) => b.stargazers_count - a.stargazers_count || (b.pushed_at ?? '').localeCompare(a.pushed_at ?? ''));
}

export const githubStats = {
  totalRaw: raw.length,
  displayCount: allRepos.length,
  pinnedCount: pinnedRepos.length,
  skillCount: allRepos.filter((r) => r.type === 'skill').length,
};
