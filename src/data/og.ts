// src/data/og.ts
// 构建时生成 1200×630 的分享卡（OG image）：蓝图底色、六色比例条、标题、说明与域名。
// 只在构建期运行（Node），不进入客户端 bundle。
import fs from 'node:fs';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { notes } from './notes';
import { allRepos } from './github';
import { sections, sectionBySlug } from './sections';
import { getArticles, trackLabel } from './articles';
import { site } from './site';
import { csdnPosts } from './csdn';
import { sqlExercises } from './sql-practice';
import { radioEpisodes } from './radio';

export interface OgSpec {
  key: string;
  kicker: string;
  title: string;
  meta: string;
  accent: string;
}

const WHITE = '#ffffff';
const INK = '#1a2634';
const INK_2 = '#42536a';
const LINE = '#b9c7d9';
const BAR_COLORS = ['#a32d2d', '#534ab7', '#185fa5', '#854f0b', '#0f6e56'];

function clip(text: string, max: number): string {
  const chars = [...text.replace(/\s+/g, ' ').trim()];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('');
}

/** 按显示宽度折行（中文 1，ASCII 约 0.56），让 satori 的 pre-wrap 能准确控制行数。 */
function wrapText(text: string, maxUnits: number): string {
  const cjk = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/;
  let line = '';
  let units = 0;
  const out: string[] = [];
  for (const ch of [...text]) {
    const w = cjk.test(ch) ? 1 : 0.56;
    if (units + w > maxUnits && line) {
      out.push(line);
      line = ch;
      units = w;
    } else {
      line += ch;
      units += w;
    }
  }
  if (line) out.push(line);
  return out.join('\n');
}

export function ogSpecs(): OgSpec[] {
  const articles = getArticles();
  const techCount = articles.filter((a) => a.track === 'tech').length;
  const narrativeCount = articles.length - techCount;
  const specs: OgSpec[] = [
    {
      key: 'default',
      kicker: 'IDX / 001 · PUBLIC · SINGLE AUTHOR',
      title: site.name,
      meta: '技术笔记索引 · GitHub 仓库 · 原创长文 · CSDN 刷题',
      accent: '#185fa5',
    },
    {
      key: 'notes',
      kicker: `IDX / NOTES · ${notes.length} 条目录 · ${notes.filter((n) => n.status !== 'removed').length} 条在售`,
      title: '全部笔记',
      meta: '目录 · 试读 · 导读；完整版仍在闲鱼',
      accent: '#185fa5',
    },
    {
      key: 'github',
      kicker: `IDX / GITHUB · ${allRepos.length} 个合规仓库`,
      title: '更多仓库',
      meta: '按 6 个方向分区的仓库档案，README 在站内阅读',
      accent: '#185fa5',
    },
    {
      key: 'articles',
      kicker: `IDX / ARTICLES · ${articles.length} 篇`,
      title: '原创长文',
      meta: `${techCount} 篇技术轨 · ${narrativeCount} 篇叙事轨 · 内容类型不设限`,
      accent: '#534ab7',
    },
    {
      key: 'timeline',
      kicker: 'IDX / TIMELINE',
      title: '时间机器',
      meta: `${allRepos.length} 个仓库的真实 push / 创建时间，按月份排的刻度尺`,
      accent: '#185fa5',
    },
    {
      key: 'search',
      kicker: 'IDX / SEARCH · 纯前端索引 · 无后端',
      title: '全站检索台',
      meta: '笔记 · 仓库 · 原创长文 · 刷题全文，一个输入框全搜',
      accent: '#534ab7',
    },
    {
      key: 'about',
      kicker: 'IDX / ABOUT',
      title: '关于',
      meta: `${site.tagline} · ${site.location} · 公开单人作者`,
      accent: '#0f6e56',
    },
    {
      key: 'voice',
      kicker: 'IDX / VOICE · 纯前端朗读',
      title: '语音实验室',
      meta: '听文章 · 输入文字生成语音 · 浏览器本地朗读',
      accent: '#534ab7',
    },
    {
      key: 'projects',
      kicker: `IDX / PROJECTS · ${allRepos.filter((r) => r.homepage).length} 个在线工具`,
      title: '工具与项目',
      meta: '可直接体验的在线工具 · 四个旗舰项目的案例拆解',
      accent: '#185fa5',
    },
    {
      key: 'csdn',
      kicker: `IDX / CSDN · ${csdnPosts.length} 篇题解`,
      title: '刷题',
      meta: 'CSDN 题解站内全文镜像 · 按专栏分组 · 图片本地化',
      accent: '#185fa5',
    },
    {
      key: 'radio',
      kicker: 'IDX / RADIO · 湖上电台',
      title: '湖上电台',
      meta: `${radioEpisodes.length} 篇长文语音版按日期连播 · 播客 RSS /podcast.xml`,
      accent: '#534ab7',
    },
    {
      key: 'map',
      kicker: 'IDX / MAP · 湖岸总图',
      title: '湖岸总图',
      meta: '六个方向岸线 · 两座湖心岛 · 可点击的内容节点',
      accent: '#185fa5',
    },
    {
      key: 'year',
      kicker: 'IDX / YEAR · 2026 IN REVIEW',
      title: '湖的 2026',
      meta: '仓库 · CSDN · 长文 · 笔记的真实数字，不排名',
      accent: '#0f6e56',
    },
    {
      key: 'sql',
      kicker: `IDX / SQL PRACTICE · ${sqlExercises.length} 道 SQL 50 题`,
      title: 'SQL 练习室',
      meta: '浏览器内 SQLite · 本地校验 · 不需要登录',
      accent: '#185fa5',
    },
    ...sections.map((s) => ({
      key: `section-${s.slug}`,
      kicker: `${s.code} / DIRECTION`,
      title: s.name,
      meta: clip(s.description, 46),
      accent: s.color,
    })),
    ...notes.map((n) => {
      const s = sectionBySlug.get(n.section)!;
      return {
        key: `note-${n.id}`,
        kicker: `${s.code} / NOTE · ¥${n.price.toFixed(2)}`,
        title: n.detailTitle ?? n.title,
        meta: `${s.name} · 目录 / 试读 / 导读，完整版在闲鱼`,
        accent: s.color,
      };
    }),
    ...allRepos.map((r) => {
      const s = sectionBySlug.get(r.section)!;
      return {
        key: `repo-${r.name}`,
        kicker: `${s.code} / ${r.type.toUpperCase()}`,
        title: r.name,
        meta: `${r.language ?? '未标语言'} · ★ ${r.stargazers_count} · ${s.name} · README 站内阅读`,
        accent: s.color,
      };
    }),
    ...articles.map((a) => ({
      key: `article-${a.slug}`,
      kicker: `ART / ${a.type}${a.date ? ` · ${a.date}` : ''} · ${trackLabel[a.track]}轨`,
      title: a.title,
      meta: clip(a.summary ?? a.plain, 72),
      accent: a.track === 'tech' ? '#185fa5' : '#534ab7',
    })),
    ...csdnPosts.map((p) => ({
      key: `csdn-${p.id}`,
      kicker: `CSDN / 刷题 · 更新于 ${p.updatedAt || '未知日期'}`,
      title: p.title,
      meta: clip(p.summary || `${p.primaryColumnTitle} · 站内全文镜像`, 72),
      accent: '#185fa5',
    })),
  ];
  return specs;
}

function resolveFont(candidates: string[]): string | undefined {
  return candidates.find((p) => p && fs.existsSync(p));
}

function loadFonts(): { cn: Buffer; mono: Buffer } {
  const cn = resolveFont([
    process.env.OG_FONT_CN ?? '',
    'C:/Windows/Fonts/simhei.ttf',
    'C:/Windows/Fonts/Deng.ttf',
    '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
    '/System/Library/Fonts/PingFang.ttc',
  ]);
  if (!cn) throw new Error('OG 字体缺失：请通过环境变量 OG_FONT_CN 指定一个中文 ttf/otf 字体路径');
  const mono =
    resolveFont([
      process.env.OG_FONT_MONO ?? '',
      'C:/Windows/Fonts/consola.ttf',
      '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
    ]) ?? cn;
  return { cn: fs.readFileSync(cn), mono: fs.readFileSync(mono) };
}

let fontCache: { cn: Buffer; mono: Buffer } | null = null;

function vdom(spec: OgSpec) {
  const fullTitle = clip(spec.title, 56);
  const charCount = [...fullTitle].length;
  const titleSize = charCount <= 12 ? 76 : charCount <= 24 ? 62 : charCount <= 42 ? 52 : 44;
  const maxUnits = Math.max(8, Math.floor(1000 / titleSize));
  const title = wrapText(fullTitle, maxUnits);
  const meta = wrapText(clip(spec.meta, 86), Math.floor(1000 / 25));
  return {
    type: 'div',
    props: {
      style: {
        width: '1200px',
        height: '630px',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        background: WHITE,
        color: INK,
        fontFamily: 'SimHei',
        padding: '48px 64px',
        border: `2px solid ${LINE}`,
      },
      children: [
        {
          type: 'div',
          props: {
            style: { display: 'flex', height: '12px', width: '100%', marginBottom: '28px', flexShrink: 0 },
            children: BAR_COLORS.map((c, i) => ({
              type: 'div',
              props: { style: { flex: [6, 4, 6, 8, 9][i], background: c } },
            })),
          },
        },
        {
          type: 'div',
          props: {
            style: { display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center' },
            children: [
              {
                type: 'div',
                props: {
                  style: { display: 'flex', fontFamily: 'Consola', fontSize: '23px', color: INK_2, marginBottom: '22px' },
                  children: spec.kicker,
                },
              },
              {
                type: 'div',
                props: {
                  style: {
                    display: 'flex',
                    fontSize: `${titleSize}px`,
                    lineHeight: 1.25,
                    fontWeight: 700,
                    color: INK,
                    marginBottom: '24px',
                    whiteSpace: 'pre-wrap',
                  },
                  children: title,
                },
              },
              {
                type: 'div',
                props: {
                  style: { display: 'flex', fontSize: '25px', lineHeight: 1.5, color: INK_2, whiteSpace: 'pre-wrap' },
                  children: meta,
                },
              },
            ],
          },
        },
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              justifyContent: 'space-between',
              width: '100%',
              borderTop: `2px solid ${LINE}`,
              paddingTop: '16px',
              fontFamily: 'Consola',
              fontSize: '22px',
              color: INK_2,
              flexShrink: 0,
            },
            children: [
              { type: 'div', props: { style: { display: 'flex' }, children: `${site.name} · 公开学习现场` } },
              { type: 'div', props: { style: { display: 'flex' }, children: new URL(site.url).host } },
            ],
          },
        },
        {
          type: 'div',
          props: {
            style: { position: 'absolute', left: '0', top: '0', bottom: '0', width: '10px', background: spec.accent },
          },
        },
      ],
    },
  };
}

export async function renderOg(spec: OgSpec): Promise<Uint8Array> {
  if (!fontCache) fontCache = loadFonts();
  const svg = await satori(vdom(spec), {
    width: 1200,
    height: 630,
    fonts: [
      { name: 'SimHei', data: fontCache.cn, weight: 400, style: 'normal' },
      { name: 'SimHei', data: fontCache.cn, weight: 700, style: 'normal' },
      { name: 'Consola', data: fontCache.mono, weight: 400, style: 'normal' },
    ],
  });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
