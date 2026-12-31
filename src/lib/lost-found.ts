// src/lib/lost-found.ts
// 湖的「死信」失物招领：归档条目构建与查找纯函数。
// 不依赖 Astro / DOM / import.meta.glob，可在浏览器与 Node（esbuild 打包后）直接运行与单测。
// 原则：精确命中只认旧编号、原路径、末段编号与完整原名；相近线索单独分组，绝不混充死信。

export type ArchiveKind =
  | 'removed-note'
  | 'excluded-product'
  | 'sunken-repo'
  | 'template'
  | 'missing-csdn';

export interface ArchiveLink {
  href: string;
  label: string;
  external?: boolean;
}

export interface ArchiveRecord {
  key: string; // 稳定唯一 key，如 'note:1109415500043'
  code: string; // 档案编号，如 'DEAD-EX-02'
  kind: ArchiveKind;
  headline: string; // 核心那句话，按类型精确给
  title: string; // 原真实标题或名称
  originalId: string; // 旧编号 / 商品 id / 仓库名 / 文件名
  dateLabel: string; // 年份与下沉口径（快照年份 2026）
  rule: string; // 让它沉下去的真实规则与说明
  aliases: string[]; // 可精确查找的编号、路径与名称别名
  links: ArchiveLink[]; // 只放真实可打开的路由或外链
  stampLabel: string; // 归档印章字
}

export interface ArchiveRemovedNoteInput {
  id: string;
  title: string;
  detailTitle?: string;
  status?: string;
  tags?: string[];
}

export interface ArchiveFilteredRepoInput {
  name: string;
  full_name: string;
  description?: string | null;
  html_url: string;
  filter: { code?: string | null; label: string; rule: string };
}

export interface ArchiveCsdnInput {
  id: string;
  title: string;
  displayTitle?: string;
  sourceMissing?: boolean;
}

export interface ArchiveBuildInput {
  /** notes 中 status === 'removed' 的条目（若传入带 status 的全量 notes 也会在此过滤） */
  removedNotes?: ArchiveRemovedNoteInput[];
  /** notes.ts 导出的 excludedIds */
  excludedIds?: string[];
  /** github.ts 导出的 filteredRepos */
  filteredRepos?: ArchiveFilteredRepoInput[];
  /** csdn.ts 导出的 csdnPosts（仅取 sourceMissing 为真的条目） */
  csdnPosts?: ArchiveCsdnInput[];
  /** 归档口径年份，默认真实快照年份 2026 */
  snapshotYear?: number;
}

export const ARCHIVE_KIND_LABELS: Record<ArchiveKind, string> = {
  'removed-note': '已下架笔记',
  'excluded-product': '未进站商品',
  'sunken-repo': 'Q26 沉没仓库',
  template: '未装订模板',
  'missing-csdn': '原文失效题解',
};

// excludedIds 两件商品的事实口径（与 src/data/notes.ts:94-96 注释、湖底陈列室展签一致）。
const EXCLUDED_FACTS: Record<string, { title: string; isBook: boolean; rule: string }> = {
  '1043743079938': {
    title: '《Python程序设计》',
    isBook: true,
    rule:
      '共识 Q10：它在进店抓取时已售出，被 excludedIds（src/data/notes.ts 中 !excludedIds.includes(n.id)）排除在笔记目录之外；未进入 xianyu.json 快照，站内没有收录它的价格与试读快照。',
  },
  '1097301447462': {
    title: '如闪电般归来~复活啦',
    isBook: false,
    rule:
      '共识 Q10：非笔记内容不进站，被 excludedIds（src/data/notes.ts 中 !excludedIds.includes(n.id)）显式剔除；它从未生成站内笔记页，也没有入库快照与试读图。',
  },
};

function dedupeStrings(list: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const v = item.trim();
    if (!v) continue;
    const k = v.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(v);
  }
  return out;
}

function stripBookMarks(s: string): string {
  return s.replace(/[《》〈〉「」『』]/g, '');
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** 查询与别名共用的归一化：URL 取 pathname、去 query/hash、安全解码、去尾斜杠与空白、转小写。 */
function normKey(raw: string): string {
  if (typeof raw !== 'string') return '';
  let s = raw.trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) {
    try {
      s = new URL(s).pathname;
    } catch {
      // 非标准 URL 时保留原串继续清洗
    }
  }
  if (s.includes('/')) {
    s = s.split('#')[0].split('?')[0];
  }
  s = safeDecode(s);
  return s.replace(/\/+$/, '').replace(/\s+/g, '').toLowerCase();
}

function normTitle(raw: string): string {
  return stripBookMarks(normKey(raw));
}

function nonEmptyLastSegment(qNorm: string): string {
  if (!qNorm.includes('/')) return '';
  const segs = qNorm.split('/').filter(Boolean);
  return segs.length ? segs[segs.length - 1] : '';
}

export function archiveAnchorId(record: Pick<ArchiveRecord, 'key'>): string {
  return `lf-rec-${record.key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
}

export function buildArchiveRecords(input: ArchiveBuildInput): ArchiveRecord[] {
  const year = Number.isFinite(input.snapshotYear) ? Number(input.snapshotYear) : 2026;
  const records: ArchiveRecord[] = [];

  // 01 已下架笔记（保留站内历史目录页）
  const removed = (input.removedNotes ?? []).filter((n) => n && n.id && (!n.status || n.status === 'removed'));
  removed.forEach((n, index) => {
    const title = n.detailTitle || n.title;
    const stripped = stripBookMarks(title).replace(/\s+/g, '');
    const tags = (n.tags ?? []).filter((t) => typeof t === 'string' && t.trim());
    const keyWord = tags[0] ? tags[0].toLowerCase() : '';
    records.push({
      key: `note:${n.id}`,
      code: `DEAD-NOTE-${String(index + 1).padStart(2, '0')}`,
      kind: 'removed-note',
      headline: `这曾是一本书，${year} 年被沉下去了`,
      title,
      originalId: n.id,
      dateLabel: `${year} 年沉入湖底`,
      rule: `闲鱼详情同步快照把商品 ${n.id} 标记为 status = 'removed'，notes.ts 保留历史条目并生成历史目录页，但它已从在售目录撤下（/notes/ 不再列出）。`,
      aliases: dedupeStrings([
        n.id,
        `/notes/${n.id}`,
        `/notes/${n.id}/`,
        title,
        n.detailTitle,
        stripped,
        keyWord,
        ...tags,
      ]),
      links: [
        { href: `/notes/${n.id}/`, label: '看它的历史目录（保留页）' },
        { href: '/sunken/', label: '去湖底陈列室看展签' },
      ],
      stampLabel: '已下架归档',
    });
  });

  // 02 excludedIds 显式排除商品（不链不存在的 /notes/<id>/ 内链）
  const excluded = dedupeStrings(input.excludedIds ?? []);
  excluded.forEach((id, index) => {
    const fact = EXCLUDED_FACTS[id] ?? {
      title: `未入库商品（ID ${id}）`,
      isBook: false,
      rule: `共识 Q10：被 excludedIds（${id}）显式排除，未进入笔记目录与闲鱼快照。`,
    };
    const title = fact.title;
    records.push({
      key: `excluded:${id}`,
      code: `DEAD-EX-${String(index + 1).padStart(2, '0')}`,
      kind: 'excluded-product',
      headline: fact.isBook
        ? `这曾是一本书，${year} 年被沉下去了`
        : `这曾是一条商品标题，${year} 年被留在了湖外`,
      title,
      originalId: id,
      dateLabel: fact.isBook ? `${year} 年沉入湖底` : `${year} 年留在湖外`,
      rule: fact.rule,
      aliases: dedupeStrings(
        fact.isBook
          ? [
              id,
              `/${id}`,
              `/notes/${id}`,
              `/notes/${id}/`,
              'Python程序设计',
              '《Python程序设计》',
              title,
            ]
          : [id, `/${id}`, `/notes/${id}`, `/notes/${id}/`, title],
      ),
      links: [
        { href: '/sunken/', label: '去湖底陈列室看它的展签' },
        {
          href: `https://www.goofish.com/item?id=${encodeURIComponent(id)}`,
          label: '闲鱼原链接（状态以闲鱼为准）',
          external: true,
        },
      ],
      stampLabel: '从未进站',
    });
  });

  // 03 被 Q26 过滤的仓库（无站内详情页，只链 GitHub 原仓库与 /sunken/?q=）
  const repos = input.filteredRepos ?? [];
  repos.forEach((r, index) => {
    if (!r || !r.name) return;
    const desc = typeof r.description === 'string' ? r.description.trim() : '';
    records.push({
      key: `repo:${r.name}`,
      code: `DEAD-REPO-${String(index + 1).padStart(2, '0')}`,
      kind: 'sunken-repo',
      headline: `这曾是一个仓库，${year} 年沉到了湖底`,
      title: r.name,
      originalId: r.name,
      dateLabel: `${year} 年沉入湖底`,
      rule: desc ? `${r.filter.rule}；原仓库简介：${desc}` : r.filter.rule,
      aliases: dedupeStrings([
        r.name,
        r.name.toLowerCase(),
        `/github/${r.name}`,
        `/github/${r.name}/`,
        r.full_name,
      ]),
      links: [
        { href: r.html_url, label: '去 GitHub 看原仓库 ↗', external: true },
        {
          href: `/sunken/?q=${encodeURIComponent(r.name)}`,
          label: '在湖底陈列室看它的规则',
        },
      ],
      stampLabel: 'Q26 沉没',
    });
  });

  // 04 岸边的模板 _template.md
  records.push({
    key: 'template:_template.md',
    code: 'DEAD-TPL-01',
    kind: 'template',
    headline: '这不是一本书，它是岸边的模板，从未被装订进目录',
    title: '_template.md',
    originalId: '_template.md',
    dateLabel: `${year} 年规则 · 从未装订`,
    rule:
      "src/data/articles.ts 的 getArticles() 跳过文件名以 _ 开头的 Markdown 文件（.filter(([path]) => !path.split('/').pop()?.startsWith('_'))）。它是复制新长文用的样例，不进 /articles/、首页、检索与 RSS。",
    aliases: dedupeStrings([
      '_template',
      '_template.md',
      '/src/articles/_template.md',
      'src/articles/_template.md',
      '/articles/_template.md',
      '/articles/_template',
    ]),
    links: [
      { href: '/sunken/', label: '去湖底陈列室看模板展签' },
      { href: '/articles/', label: '去看真实长文目录' },
    ],
    stampLabel: '未装订模板',
  });

  // 05 CSDN sourceMissing（有才生成，不生成空组；getStaticPaths 为全部 csdnPosts 生成保留镜像页）
  const missingCsdn = (input.csdnPosts ?? []).filter((p) => p && p.id && p.sourceMissing === true);
  missingCsdn.forEach((p, index) => {
    const id = String(p.id);
    records.push({
      key: `csdn:${id}`,
      code: `DEAD-CSDN-${String(index + 1).padStart(2, '0')}`,
      kind: 'missing-csdn',
      headline: '这曾有一篇题解，后来原文在 CSDN 失效了',
      title: p.displayTitle || p.title,
      originalId: id,
      dateLabel: `${year} 年 · 原文失效后保留镜像`,
      rule: 'CSDN 原文已被作者删除或平台移除（同步快照 sourceMissing = true）；站内保留了上次同步的镜像全文，canonical 退回本站自指。',
      aliases: dedupeStrings([
        id,
        `/csdn/${id}`,
        `/csdn/${id}/`,
        p.title,
        p.displayTitle,
      ]),
      links: [
        { href: `/csdn/${id}/`, label: '读站内保留的镜像全文' },
        { href: '/csdn/', label: '回刷题目录' },
      ],
      stampLabel: '原文失效',
    });
  });

  return records;
}

export interface FindLostResult {
  exact: ArchiveRecord[];
  related: ArchiveRecord[];
}

/**
 * 查找死信：
 * 1. exact：别名精确相等（忽略大小写、尾斜杠、百分号编码、URL origin），
 *    或路径末段等于 originalId / 非路径别名，或完整 title（含/不含书名号）一致。
 * 2. related：仅当 exact 为空时，对长度 >= 3 的输入做克制的包含匹配，最多 4 条。
 */
export function findLostRecords(query: string, records: ArchiveRecord[]): FindLostResult {
  const qNorm = normKey(typeof query === 'string' ? query : '');
  if (!qNorm || !Array.isArray(records)) return { exact: [], related: [] };

  const qTitle = normTitle(query);
  const lastSeg = nonEmptyLastSegment(qNorm);

  const exact = records.filter((r) => {
    const aliasNorms = r.aliases.map((a) => normKey(a)).filter(Boolean);
    if (aliasNorms.includes(qNorm)) return true;

    if (qNorm === normKey(r.originalId)) return true;

    if (lastSeg) {
      if (lastSeg === normKey(r.originalId)) return true;
      const nonPathAliases = r.aliases
        .filter((a) => !a.includes('/'))
        .map((a) => normKey(a));
      if (nonPathAliases.includes(lastSeg)) return true;
    }

    const titleNorm = normKey(r.title);
    if (titleNorm && (titleNorm === qNorm || (qTitle && normTitle(r.title) === qTitle))) return true;

    return false;
  });

  if (exact.length > 0) return { exact, related: [] };

  if (qNorm.length < 3) return { exact: [], related: [] };
  const qTitleTrimmed = qTitle;

  const related: ArchiveRecord[] = [];
  for (const r of records) {
    const tokens = [r.title, r.originalId, ...r.aliases.filter((a) => !a.includes('/'))];
    const hit = tokens.some((token) => {
      const t = normKey(token);
      if (t.length >= 3 && (t.includes(qNorm) || qNorm.includes(t))) return true;
      const tt = normTitle(token);
      if (qTitleTrimmed.length >= 3 && tt.length >= 3 && (tt.includes(qTitleTrimmed) || qTitleTrimmed.includes(tt))) return true;
      return false;
    });
    if (hit) {
      related.push(r);
      if (related.length >= 4) break;
    }
  }

  return { exact: [], related };
}
