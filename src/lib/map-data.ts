// src/lib/map-data.ts
// 湖岸总图的数据派生：6 个方向岸线（笔记 + 仓库）+ 湖心的两座岛（长文岛 / 刷题岛）。
// 当前共 109 个节点：29 条在售笔记 + 42 个仓库 + 19 篇长文 + 19 篇刷题。
// 全部来自站内真实数据，不新增内容；坐标是 1200×620 画布上的百分比定位点。
import { notes } from '../data/notes';
import { allRepos } from '../data/github';
import { getArticles } from '../data/articles';
import { csdnPosts } from '../data/csdn';
import { sections } from '../data/sections';

export type MapKind = 'note' | 'repo' | 'article' | 'csdn';

export interface MapNode {
  kind: MapKind;
  id: string;
  title: string;
  href: string;
  meta: string;
  section: string;
  x: number;
  y: number;
}

export interface MapShore {
  slug: string;
  code: string;
  name: string;
  color: string;
  light: string;
  /** 岸线标签的锚点（1200×620 画布坐标）。 */
  x: number;
  y: number;
  /** 该岸线的节点分布区域。 */
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** 标签在节点区的上方（top）还是下方（bottom），用来画引线。 */
  labelSide: 'top' | 'bottom';
  count: number;
  notes: number;
  repos: number;
}

export interface MapIsland {
  kind: MapKind;
  label: string;
  color: string;
  count: number;
  x: number;
  y: number;
  /** 岛的外轮廓尺寸（节点只铺在内部更小的一圈里）。 */
  rx: number;
  ry: number;
}

export const mapKinds: Array<{ kind: MapKind; label: string; color: string }> = [
  { kind: 'note', label: '笔记', color: '#854F0B' },
  { kind: 'repo', label: '仓库', color: '#185FA5' },
  { kind: 'article', label: '长文', color: '#534AB7' },
  { kind: 'csdn', label: '刷题', color: '#0F6E56' },
];

// 岸线标签放在上下两片岸地留白里，不再压在节点上；节点区沿顶部/底部两条带排开，
// 中间留给两座岛。所有坐标都在 1200×620 画布上。
const SHORE_LABEL: Record<string, { x: number; y: number; side: 'top' | 'bottom' }> = {
  security: { x: 240, y: 62, side: 'top' },
  'ai-rag': { x: 600, y: 54, side: 'top' },
  'cloud-ops': { x: 980, y: 64, side: 'top' },
  'java-backend': { x: 975, y: 576, side: 'bottom' },
  'lang-tools': { x: 560, y: 584, side: 'bottom' },
  other: { x: 190, y: 576, side: 'bottom' },
};

// 每个岸线附近可布点的椭圆区域（中心与半径）。
const SHORE_AREA: Record<string, { cx: number; cy: number; rx: number; ry: number }> = {
  security: { cx: 225, cy: 204, rx: 140, ry: 32 },
  'ai-rag': { cx: 600, cy: 192, rx: 236, ry: 32 },
  'cloud-ops': { cx: 978, cy: 204, rx: 140, ry: 32 },
  'java-backend': { cx: 976, cy: 492, rx: 140, ry: 32 },
  'lang-tools': { cx: 566, cy: 500, rx: 236, ry: 32 },
  other: { cx: 198, cy: 498, rx: 130, ry: 32 },
};

// 湖心两座岛：长文岛（左）与刷题岛（右）。
const ISLANDS: Record<'article' | 'csdn', { cx: number; cy: number; rx: number; ry: number }> = {
  article: { cx: 476, cy: 358, rx: 164, ry: 52 },
  csdn: { cx: 856, cy: 356, rx: 126, ry: 50 },
};

// 岛的外轮廓比节点区大一圈，给岛名留出位置。
const ISLAND_OUTLINE: Record<'article' | 'csdn', { rx: number; ry: number }> = {
  article: { rx: 198, ry: 90 },
  csdn: { rx: 158, ry: 86 },
};

const GOLDEN_ANGLE = 2.399963229728653;
// 节点之间的最小中心距（1200×620 画布坐标）。窄屏图纸宽 960px、点击框 24px，
// 换算后约 30 单位；取 31 让相邻点击框不重叠，桌面端节点更宽松。
const MIN_DIST = 31;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * 确定性地在一块椭圆区域内排布 count 个点：
 * 1. 用黄金角螺旋铺开初值（稳定、不随数据量突然改变形状）；
 * 2. 做若干轮互相排斥，保证任意两点的中心距不小于 MIN_DIST；
 * 3. 把点夹回椭圆内，保证节点不会跑出所属岸线/岛。
 */
function placeArea(
  area: { cx: number; cy: number; rx: number; ry: number },
  count: number,
): Array<{ x: number; y: number }> {
  if (count <= 0) return [];
  if (count === 1) return [{ x: round1(area.cx), y: round1(area.cy) }];
  const pts = Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    const angle = i * GOLDEN_ANGLE;
    const r = Math.sqrt(t) * 0.95;
    return {
      x: area.cx + Math.cos(angle) * area.rx * r,
      y: area.cy + Math.sin(angle) * area.ry * r,
    };
  });
  for (let iter = 0; iter < 140; iter++) {
    let moved = false;
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        let dx = pts[j].x - pts[i].x;
        let dy = pts[j].y - pts[i].y;
        let dist = Math.hypot(dx, dy);
        if (dist >= MIN_DIST) continue;
        if (dist < 0.001) {
          const angle = (i * 7 + j * 13) * 1.3;
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          dist = 1;
        }
        const push = ((MIN_DIST - dist) / 2) * 0.85;
        const ux = dx / dist;
        const uy = dy / dist;
        pts[i].x -= ux * push;
        pts[i].y -= uy * push;
        pts[j].x += ux * push;
        pts[j].y += uy * push;
        moved = true;
      }
    }
    for (const p of pts) {
      const nx = (p.x - area.cx) / area.rx;
      const ny = (p.y - area.cy) / area.ry;
      const m = Math.hypot(nx, ny);
      if (m > 0.98) {
        p.x = area.cx + (nx / m) * area.rx * 0.98;
        p.y = area.cy + (ny / m) * area.ry * 0.98;
      }
    }
    if (!moved) break;
  }
  return pts.map((p) => ({ x: round1(p.x), y: round1(p.y) }));
}

export function buildMapData(): { shores: MapShore[]; islands: MapIsland[]; nodes: MapNode[] } {
  const nodes: MapNode[] = [];

  const shoreNodes = new Map<string, MapNode[]>();
  for (const s of sections) shoreNodes.set(s.slug, []);

  // 笔记（只放在售的 29 条）与仓库：各自落到方向岸线。
  for (const n of notes.filter((x) => x.status !== 'removed')) {
    const node: MapNode = {
      kind: 'note',
      id: n.id,
      title: n.detailTitle ?? n.title,
      href: `/notes/${n.id}/`,
      meta: `¥${n.price.toFixed(2)} · ${n.tags.slice(0, 2).join(' / ')}`,
      section: n.section,
      x: 0,
      y: 0,
    };
    nodes.push(node);
    (shoreNodes.get(n.section) ?? shoreNodes.get('other')!).push(node);
  }
  for (const r of allRepos) {
    const node: MapNode = {
      kind: 'repo',
      id: r.name,
      title: r.name,
      href: `/github/${r.name}/`,
      meta: `${r.language ?? '未标语言'} · ★ ${r.stargazers_count}`,
      section: r.section,
      x: 0,
      y: 0,
    };
    nodes.push(node);
    (shoreNodes.get(r.section) ?? shoreNodes.get('other')!).push(node);
  }

  for (const [slug, list] of shoreNodes) {
    const area = SHORE_AREA[slug] ?? SHORE_AREA.other;
    // 先仓库后笔记：内圈是仓库，外圈是笔记，视觉上更稳。
    list.sort((a, b) => (a.kind === b.kind ? a.title.localeCompare(b.title) : a.kind === 'repo' ? -1 : 1));
    const positions = placeArea(area, list.length);
    list.forEach((node, i) => {
      const pos = positions[i];
      node.x = pos.x;
      node.y = pos.y;
    });
  }

  // 长文岛
  const articleNodes = getArticles().map((a): MapNode => ({
    kind: 'article',
    id: a.slug,
    title: a.title,
    href: `/articles/${a.slug}/`,
    meta: `${a.type} · 约 ${a.minutes} 分钟`,
    section: 'island-article',
    x: 0,
    y: 0,
  }));
  articleNodes.sort((a, b) => a.title.localeCompare(b.title));
  const articlePositions = placeArea(ISLANDS.article, articleNodes.length);
  articleNodes.forEach((node, i) => {
    const pos = articlePositions[i];
    node.x = pos.x;
    node.y = pos.y;
  });
  nodes.push(...articleNodes);

  // 刷题岛
  const csdnNodes = csdnPosts.map((p): MapNode => ({
    kind: 'csdn',
    id: p.id,
    title: p.displayTitle,
    href: `/csdn/${p.id}/`,
    meta: `${p.primaryColumnTitle} · ${p.updatedAt}`,
    section: 'island-csdn',
    x: 0,
    y: 0,
  }));
  csdnNodes.sort((a, b) => a.title.localeCompare(b.title));
  const csdnPositions = placeArea(ISLANDS.csdn, csdnNodes.length);
  csdnNodes.forEach((node, i) => {
    const pos = csdnPositions[i];
    node.x = pos.x;
    node.y = pos.y;
  });
  nodes.push(...csdnNodes);

  const shores: MapShore[] = sections.map((s) => {
    const list = shoreNodes.get(s.slug) ?? [];
    const label = SHORE_LABEL[s.slug] ?? { x: 600, y: 62, side: 'top' as const };
    const area = SHORE_AREA[s.slug] ?? SHORE_AREA.other;
    return {
      slug: s.slug,
      code: s.code,
      name: s.name,
      color: s.color,
      light: s.light,
      x: label.x,
      y: label.y,
      labelSide: label.side,
      cx: area.cx,
      cy: area.cy,
      rx: area.rx,
      ry: area.ry,
      count: list.length,
      notes: list.filter((n) => n.kind === 'note').length,
      repos: list.filter((n) => n.kind === 'repo').length,
    };
  });

  const islands: MapIsland[] = [
    {
      kind: 'article',
      label: '长文岛',
      color: '#534AB7',
      count: articleNodes.length,
      x: ISLANDS.article.cx,
      y: ISLANDS.article.cy,
      rx: ISLAND_OUTLINE.article.rx,
      ry: ISLAND_OUTLINE.article.ry,
    },
    {
      kind: 'csdn',
      label: '刷题岛',
      color: '#0F6E56',
      count: csdnNodes.length,
      x: ISLANDS.csdn.cx,
      y: ISLANDS.csdn.cy,
      rx: ISLAND_OUTLINE.csdn.rx,
      ry: ISLAND_OUTLINE.csdn.ry,
    },
  ];

  return { shores, islands, nodes };
}
