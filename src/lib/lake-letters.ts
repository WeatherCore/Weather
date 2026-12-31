// src/lib/lake-letters.ts
// 「湖的信」（/daily-letter/ 与首页小卡）与「湖的未读信」（/inbox/）共用的纯函数与本机存储读取。
// 设计底线：
//  - 日信完全由北京时间 dateKey 决定，不用 Math.random()，SSR / 客户端 / Node 单测结果逐字段一致；
//  - 句子全部来自 extractArticleSentences 的真实原文句，长度满足漂流瓶 2–80 字限制；
//  - phrase 是原句里连续 8–12 字、逐字存在于 article.raw 的真实片段，供 PhraseJump 定位高亮；
//  - 收件箱候选只陈述本机与站内真实状态，不编造数字、不做红点角标；localStorage 读写全部 try/catch。
// 注意：本文件刻意不 import articles.ts / start-routes.ts / radio.ts（它们带 import.meta.glob），
// 以便在 Node 里用 esbuild 直接打包单测，也避免把整篇 raw 内联进页面。

import { dailyIndexForDateKey, shanghaiDateKey } from '../data/daily';
import { extractArticleSentences } from './sentences';
import { BOTTLE_MAX_LINE, BOTTLE_MIN_LINE, validateBottleLine } from './bottle';

export { shanghaiDateKey };

export const DAILY_LETTER_READ_KEY = 'liyenia-daily-letter-read';
export const INBOX_OPENED_KEY = 'liyenia-inbox-opened-v1';
export const INBOX_OPENED_LIMIT = 200;
export const WEATHER_CITY_STORAGE_KEY = 'liyenia-weather-city';
export const DAILY_LETTER_PER_ARTICLE = 28;

export interface LetterArticleInput {
  slug: string;
  title: string;
  raw: string;
  plain?: string;
  date?: string;
}

export interface DailyLetter {
  dateKey: string;
  slug: string;
  title: string;
  sentence: string;
  phrase: string;
}

export interface LetterBankEntry {
  slug: string;
  title: string;
  sentences: string[];
  phrases: string[];
}

/** 32 位 FNV-1a 哈希：纯函数、跨 JS 引擎稳定，绝不用随机数。 */
export function fnv1a32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 仅供极端兜底：把 Markdown 粗略转纯文本（正常 19 篇长文不会走到这条分支）。 */
function roughPlainFromRaw(raw: string): string {
  const kept: string[] = [];
  let inFence = false;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^(```|~~~)/.test(trimmed)) { inFence = !inFence; continue; }
    if (inFence || !trimmed || /^\|/.test(trimmed)) continue;
    kept.push(trimmed);
  }
  return kept
    .join(' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^[#>\-*+\s]+/gm, '')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isBottleFit(text: string): boolean {
  const len = Array.from(text).length;
  return len >= BOTTLE_MIN_LINE && len <= BOTTLE_MAX_LINE && validateBottleLine(text).ok;
}

/** 句池优先级：10–56 字 > 6–72 字 > plain 首段截取；去掉含 em dash 的句子后全部逐字保留原文。 */
function candidateSentencesForArticle(article: LetterArticleInput): string[] {
  const cleanPool = (list: string[], min: number, max: number) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const rawItem of list) {
      const s = rawItem.trim();
      const len = Array.from(s).length;
      if (!s || s.includes('—') || len < min || len > max) continue;
      if (!isBottleFit(s) || seen.has(s)) continue;
      seen.add(s);
      out.push(s);
    }
    return out;
  };

  // 优先保留在 raw 里逐字连续出现的句子（不跨 Markdown 链接/加粗/实体），
  // 这样无论按原句、去符号文本还是页面 DOM textContent 校验，都能在原文里原样找到。
  const verbatim = (s: string) => article.raw.includes(s) && !/[<>\\&]/.test(s);
  const primary = cleanPool(extractArticleSentences(article.raw, { minLen: 10, maxLen: 56 }), 10, 56).filter(verbatim);
  if (primary.length) return primary;

  const relaxed = cleanPool(extractArticleSentences(article.raw, { minLen: 6, maxLen: 72 }), 6, 72).filter(verbatim);
  if (relaxed.length) return relaxed;

  const plain = (article.plain || roughPlainFromRaw(article.raw)).replace(/\s+/g, ' ').trim();
  const firstSegment = plain.split(/(?<=[。！？!?；;])/g).find((part) => part.trim().length >= 2)?.trim() || plain;
  const chars = Array.from(firstSegment.replace(/^[，,、：:；;。！？\s]+/, '')).slice(0, 60).join('').trim();
  if (chars && isBottleFit(chars)) return [chars];
  const compact = Array.from(plain).slice(0, 40).join('').trim();
  return compact && isBottleFit(compact) ? [compact] : [];
}

/** 与原句同源的一段确定性均匀取样，像 buildDreamBank 一样避免把上千句内联到浏览器。 */
function sampleEvenly(list: string[], maxCount: number): string[] {
  if (list.length <= maxCount) return [...list];
  const out: string[] = [];
  const denom = Math.max(1, maxCount - 1);
  for (let i = 0; i < maxCount; i++) {
    const idx = Math.round((i * (list.length - 1)) / denom);
    const s = list[idx];
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

const HAN_RE = /[\u4e00-\u9fff]/g;
const EDGE_WORD_RE = /[\u4e00-\u9fffA-Za-z0-9]/;
const TIER_A_CHAR_RE = /^[\u4e00-\u9fffA-Za-z0-9，、·]+$/;
const TIER_B_CHAR_RE = /^[^\s*_`~[\]()#<>—\\]+$/;

/**
 * 从句子里挑一段连续 8–12 字的原文片段：
 * 优先 Tier A（只含汉字/字母/数字与少量顿号逗号、无空格无 Markdown 记号、逐字在 raw 中出现），
 * 保证该片段在渲染后的文章 DOM textContent 里也逐字连续，PhraseJump 能直接命中段落。
 */
export function pickPhraseForSentence(sentence: string, raw: string): string {
  const chars = Array.from(sentence);
  const n = chars.length;
  const lengths = [10, 11, 12, 9, 8];
  const tierA: string[] = [];
  const tierB: string[] = [];
  const seenA = new Set<string>();
  const seenB = new Set<string>();

  for (const len of lengths) {
    if (n < len) continue;
    for (let start = 0; start + len <= n; start++) {
      const cand = chars.slice(start, start + len).join('');
      const candChars = Array.from(cand);
      if (!EDGE_WORD_RE.test(candChars[0]) || !EDGE_WORD_RE.test(candChars[candChars.length - 1])) continue;
      if (!raw.includes(cand)) continue;
      const hanCount = (cand.match(HAN_RE) || []).length;
      if (hanCount < 4) continue;
      if (TIER_A_CHAR_RE.test(cand)) {
        if (!seenA.has(cand)) { seenA.add(cand); tierA.push(cand); }
      } else if (TIER_B_CHAR_RE.test(cand)) {
        if (!seenB.has(cand)) { seenB.add(cand); tierB.push(cand); }
      }
    }
  }

  const pool = tierA.length ? tierA : tierB;
  if (pool.length) return pool[fnv1a32(`${sentence}|phrase`) % pool.length];

  const fallback = chars.slice(0, Math.min(10, n)).join('');
  return fallback;
}

/** 构建可安全内联给浏览器的轻量日信句库（每篇至多 DAILY_LETTER_PER_ARTICLE 句真实句 + 已校验短语）。 */
export function buildLetterBank(articles: ReadonlyArray<LetterArticleInput>): LetterBankEntry[] {
  const bank: LetterBankEntry[] = [];
  for (const article of articles) {
    if (!article || !article.slug) continue;
    const pool = sampleEvenly(candidateSentencesForArticle(article), DAILY_LETTER_PER_ARTICLE);
    if (!pool.length) continue;
    bank.push({
      slug: article.slug,
      title: article.title || article.slug,
      sentences: pool,
      phrases: pool.map((s) => pickPhraseForSentence(s, article.raw)),
    });
  }
  return bank;
}

/** 从句库按北京时间 dateKey 确定性选信：文章按 daily.ts 日序，句子按 FNV-1a 哈希对句数取模。 */
export function buildDailyLetterFromBank(
  dateKey: string,
  bank: ReadonlyArray<{ slug: string; title: string; sentences: string[]; phrases?: string[] }>,
): DailyLetter {
  const usable = bank.filter((entry) => entry && entry.sentences && entry.sentences.length > 0);
  if (!usable.length) return { dateKey, slug: '', title: '', sentence: '', phrase: '' };
  const articleIndex = dailyIndexForDateKey(dateKey, usable.length);
  const entry = usable[articleIndex];
  const seed = fnv1a32(`${dateKey}|${entry.slug}`);
  const sentenceIndex = seed % entry.sentences.length;
  const sentence = entry.sentences[sentenceIndex];
  const phrase = entry.phrases && entry.phrases[sentenceIndex]
    ? entry.phrases[sentenceIndex]
    : Array.from(sentence).slice(0, 10).join('');
  return { dateKey, slug: entry.slug, title: entry.title, sentence, phrase };
}

/** 页面与 Node 单测共用的入口：直接吃真实文章对象，返回当天那一封确定的信。 */
export function buildDailyLetter(dateKey: string, articles: Array<LetterArticleInput>): DailyLetter {
  return buildDailyLetterFromBank(dateKey, buildLetterBank(articles));
}

export function dailyLetterContextHref(letter: Pick<DailyLetter, 'slug' | 'phrase'>): string {
  if (!letter.slug) return '/articles/';
  return `/articles/${encodeURIComponent(letter.slug)}/?phrase=${encodeURIComponent(letter.phrase)}`;
}

/** `2026-12-28` → `2026 年 12 月 28 日`。 */
export function formatLetterDateCn(dateKey: string): string {
  const [y, m, d] = String(dateKey || '').split('-').map(Number);
  if (!y || !m || !d) return String(dateKey || '');
  return `${y} 年 ${m} 月 ${d} 日`;
}

/** `2026-12-28` → `12月28日`（首页小卡 mono 标签用）。 */
export function formatMonthDayShort(dateKey: string): string {
  const [, m, d] = String(dateKey || '').split('-').map(Number);
  if (!m || !d) return String(dateKey || '');
  return `${m}月${d}日`;
}

/**
 * 天气式前言：只在拿到真实 WeatherReading 时返回一句湖上天气话；
 * 拉不到天气时返回空串（页面据此保持 hidden，只留日期，绝不写任何失败提示）。
 */
export function weatherPrefaceForReading(
  reading: { cityName?: string | null; label?: string | null; kind?: string | null } | null | undefined,
): string {
  if (!reading || typeof reading.cityName !== 'string' || !reading.cityName.trim()) return '';
  const city = reading.cityName.trim();
  const label = typeof reading.label === 'string' && reading.label.trim() ? reading.label.trim() : '';
  switch (reading.kind) {
    case 'rain':
    case 'storm':
      return `今天${city}${label || '小雨'}，湖面起了一层薄雾。`;
    case 'fog':
      return `今天${city}起雾，湖岸线退到了雾里。`;
    case 'snow':
      return `今天${city}落雪，湖岸安静了一层白。`;
    case 'cloudy':
      return `今天${city}${label || '多云'}，光落在湖面上很轻。`;
    case 'clear':
      return `今天${city}晴，风从湖面上过来。`;
    default:
      return '';
  }
}

/* ==========================================================================
   湖的未读信 /inbox/：候选信件纯函数
   ========================================================================== */

export interface InboxReadItem {
  kind?: string;
  id?: string;
  title?: string;
  url?: string;
  seenAt?: number;
}

export interface InboxSqlWrongInput {
  slug: string;
  count: number;
  lastAt?: number;
  firstAt?: number;
}

export interface InboxCandidate {
  id: string;
  signature: string;
  text: string;
  detail?: string;
  href: string;
  hrefLabel: string;
}

export interface InboxCandidateInput {
  readItems?: InboxReadItem[];
  eggIds?: string[];
  sqlWrong?: InboxSqlWrongInput[];
  sqlDoneSlugs?: string[];
  radioDoneSlugs?: string[];
  lastVisit?: { kind?: string; id?: string; url?: string } | null;
  favoriteSection?: string | null;

  /** 构建期从站内真实数据注入的样本与统计（全部可选默认空，缺数据时不编造）。 */
  articles?: Array<{ slug: string; title: string; date?: string }>;
  /** 可运行 SQL 的 { slug, title, planOrder }；若传入含 mode 的全量题库会自动只取 mode !== 'readonly'。 */
  sqlExercises?: Array<{ slug: string; title: string; planOrder: number; mode?: string }>;
  /** 在售笔记；若误传含 status 的全量目录会自动只算 status !== 'removed'。 */
  notesOnSale?: Array<{ id: string; title: string; images?: unknown[]; imageCount?: number; status?: string }>;
  routes?: Array<{ id: string; title: string; stepUrls: string[] }>;
  repos?: Array<{ name: string }>;
  radioTotal?: number;
  trialImageTotal?: number;
  sunkenRepoCount?: number;
  sunkenNoteCount?: number;
}

function normalizeInternalPath(url: string): string {
  try {
    const u = new URL(url, 'https://liyenia.local');
    return u.pathname.replace(/\/+$/, '') || '/';
  } catch {
    return String(url || '').split('?')[0].replace(/\/+$/, '') || '/';
  }
}

function stripSqlNumPrefix(title: string): string {
  return String(title || '').replace(/^\s*\d+\s*[.、．]\s*/, '').trim();
}

/**
 * 只讲本机真实空白的候选信生成器：每个候选仅在对应条件真实成立时产出。
 * 数字类信把真实数字写进 signature（如 unread-essays:13），数字变了能以新面貌再来；
 * 彩蛋/路线类信 signature 绑定具体目标，拆过一次就不再纠缠。
 */
export function buildInboxCandidates(input: InboxCandidateInput = {}, extraContent?: Partial<InboxCandidateInput>): InboxCandidate[] {
  // 兼容两种调用：buildInboxCandidates({ ...state, ...content }) 或 buildInboxCandidates(state, content)
  const merged: InboxCandidateInput = { ...(extraContent || {}), ...(input || {}) };
  const readItems = Array.isArray(merged.readItems) ? merged.readItems : [];
  const eggIds = new Set(Array.isArray(merged.eggIds) ? merged.eggIds : []);
  const sqlWrong = Array.isArray(merged.sqlWrong) ? merged.sqlWrong : [];
  const sqlDoneSlugs = Array.isArray(merged.sqlDoneSlugs) ? merged.sqlDoneSlugs : [];
  const radioDoneSlugs = Array.isArray(merged.radioDoneSlugs) ? merged.radioDoneSlugs : [];
  const articles = Array.isArray(merged.articles) ? merged.articles : [];
  const sqlExercises = (Array.isArray(merged.sqlExercises) ? merged.sqlExercises : []).filter(
    (ex) => ex && ex.slug && (ex.mode === undefined || ex.mode === 'run'),
  );
  const notesOnSale = (Array.isArray(merged.notesOnSale) ? merged.notesOnSale : []).filter(
    (n) => n && n.id && n.status !== 'removed',
  );
  const routes = Array.isArray(merged.routes) ? merged.routes : [];
  const repos = Array.isArray(merged.repos) ? merged.repos : [];
  const lastVisit = merged.lastVisit ?? null;

  const hasEgg = (id: string) => eggIds.has(id);
  const out: InboxCandidate[] = [];

  const readKeySet = new Set<string>();
  const readUrlSet = new Set<string>();
  for (const item of readItems) {
    if (!item || typeof item !== 'object') continue;
    if (item.kind && item.id) readKeySet.add(`${item.kind}:${item.id}`);
    if (typeof item.url === 'string' && item.url) readUrlSet.add(normalizeInternalPath(item.url));
  }
  if (lastVisit && typeof lastVisit === 'object') {
    if (lastVisit.kind && lastVisit.id) readKeySet.add(`${lastVisit.kind}:${lastVisit.id}`);
    if (typeof lastVisit.url === 'string' && lastVisit.url) readUrlSet.add(normalizeInternalPath(lastVisit.url));
  }

  const sqlDoneSet = new Set(sqlDoneSlugs.filter((s): s is string => typeof s === 'string'));
  const wrongSlugs = new Set(sqlWrong.filter((w) => w && typeof w.slug === 'string').map((w) => w.slug));

  const isArticleRead = (slug: string) => readKeySet.has(`article:${slug}`) || readUrlSet.has(`/articles/${slug}`);
  const isNoteRead = (id: string) => readKeySet.has(`note:${id}`) || readUrlSet.has(`/notes/${id}`);

  const unreadArticles = articles.filter((a) => a && a.slug && !isArticleRead(a.slug));
  const readArticleCount = articles.length - unreadArticles.length;
  const hasAnyReadArticle = readArticleCount > 0 || readItems.some((r) => r && r.kind === 'article');

  // 1. 未读长文：1..N-1 篇未读时，直接链到第一篇没拆的长文（getArticles 日期倒序的第一篇未读）。
  if (articles.length > 1 && unreadArticles.length >= 1 && unreadArticles.length <= articles.length - 1) {
    const unread = unreadArticles.length;
    const firstUnread = unreadArticles[0];
    out.push({
      id: 'unread-essays',
      signature: `unread-essays:${unread}`,
      text: `有 ${unread} 篇长文还没有读；没拆的第一篇是《${firstUnread.title}》。`,
      href: `/articles/${firstUnread.slug}/`,
      hrefLabel: '读这一篇长文',
    });
  }

  // 2. 剪报机未解锁
  if (!hasEgg('collage')) {
    out.push({
      id: 'collage',
      signature: 'egg:collage',
      text: `你还没试过剪报机：${articles.length} 篇里写过的句子，还散在各自的段落里。`,
      href: '/articles/play/',
      hrefLabel: '去剪两句看看',
    });
  }

  // 3. 湖上星座未解锁
  if (!hasEgg('constellation')) {
    out.push({
      id: 'constellation',
      signature: 'egg:constellation',
      text: `${articles.length} 篇长文之间的词句重叠还没连过线；有几句是你自己写过两遍的。`,
      href: '/articles/constellation/',
      hrefLabel: '去看词句重叠',
    });
  }

  // 4. 试读灯箱未解锁：试读页总数按真实在售笔记图片数汇总
  if (!hasEgg('lightbox')) {
    const trialImages = Number.isFinite(merged.trialImageTotal)
      ? Number(merged.trialImageTotal)
      : notesOnSale.reduce((sum, n) => {
          if (typeof n.imageCount === 'number' && Number.isFinite(n.imageCount)) return sum + n.imageCount;
          return sum + (Array.isArray(n.images) ? n.images.length : 0);
        }, 0);
    out.push({
      id: 'lightbox',
      signature: 'egg:lightbox',
      text: `货架上有 ${trialImages} 张试读页，还没有一张在灯箱里被放大看过。`,
      href: '/notes/',
      hrefLabel: '去货架翻翻试读',
    });
  }

  // 5. SQL 错题簿里有真实可运行错题：挑累计 count 最大的一道，订正后自动消失
  const runnableBySlug = new Map(sqlExercises.map((ex) => [ex.slug, ex]));
  const validWrong = sqlWrong
    .filter((w) => w && typeof w.slug === 'string' && Number.isFinite(w.count) && w.count >= 1 && runnableBySlug.has(w.slug))
    .map((w) => ({ record: w, ex: runnableBySlug.get(w.slug)! }));
  if (validWrong.length) {
    validWrong.sort((a, b) =>
      b.record.count - a.record.count ||
      (b.record.lastAt ?? 0) - (a.record.lastAt ?? 0) ||
      a.ex.planOrder - b.ex.planOrder,
    );
    const top = validWrong[0];
    const count = Math.floor(top.record.count);
    const titleClean = stripSqlNumPrefix(top.ex.title);
    out.push({
      id: 'sql-wrong',
      signature: `sql-wrong:${top.ex.slug}:${count}`,
      text: `SQL 第 ${top.ex.planOrder} 题（${titleClean}）错了 ${count} 次，还放在错题簿里。`,
      href: `/sql/?ex=${top.ex.slug}`,
      hrefLabel: '回去再跑一遍',
    });
  }

  // 6. 湖底陈列室未潜过：数字取 filteredRepos 与被沉底笔记的真实个数
  if (!hasEgg('sunken')) {
    const sunkenRepos = Number.isFinite(merged.sunkenRepoCount) ? Number(merged.sunkenRepoCount) : 31;
    const sunkenNotes = Number.isFinite(merged.sunkenNoteCount) ? Number(merged.sunkenNoteCount) : 3;
    out.push({
      id: 'sunken',
      signature: 'egg:sunken',
      text: `湖底沉着 ${sunkenRepos} 个仓库和 ${sunkenNotes} 份沉下去的笔记，你还没潜下去过。`,
      href: '/sunken/',
      hrefLabel: '潜下去看看',
    });
  }

  // 7. 湖上电台：从未开声，或听过但没听完（1..N-1 段没听到最后）
  const radioTotal = Number.isFinite(merged.radioTotal) && Number(merged.radioTotal) > 0
    ? Math.floor(Number(merged.radioTotal))
    : 19;
  const doneRadioSet = new Set(radioDoneSlugs.filter((s): s is string => typeof s === 'string'));
  const doneRadio = Math.min(radioTotal, doneRadioSet.size);
  const unheardRadio = Math.max(0, radioTotal - doneRadio);
  if (!hasEgg('radio') && doneRadio === 0) {
    out.push({
      id: 'radio',
      signature: `radio:unheard:${unheardRadio}`,
      text: `湖上电台有 ${radioTotal} 段读好的声音，还没有一段在你这里响过。`,
      href: '/radio/',
      hrefLabel: '去湖上电台听听',
    });
  } else if (unheardRadio >= 1 && unheardRadio <= radioTotal - 1) {
    out.push({
      id: 'radio',
      signature: `radio:unheard:${unheardRadio}`,
      text: `电台里还有 ${unheardRadio} 段声音，你没有听到最后。`,
      href: '/radio/',
      hrefLabel: '接着听一段',
    });
  }

  // 8. 开工路线：最多报一条「一步都还没打开过」的真实路线（比对已读 url / kind:id / SQL 跑通或错题记录）
  const isStepVisited = (stepUrl: string): boolean => {
    let u: URL;
    try { u = new URL(stepUrl, 'https://liyenia.local'); } catch { return false; }
    const path = u.pathname.replace(/\/+$/, '') || '/';
    if (path === '/sql') {
      const ex = u.searchParams.get('ex');
      if (ex && (sqlDoneSet.has(ex) || wrongSlugs.has(ex))) return true;
    }
    if (readUrlSet.has(path)) return true;
    const m = /^\/(notes|github|articles|csdn)\/([^/]+)$/.exec(path);
    if (m) {
      const kindMap: Record<string, string> = { notes: 'note', github: 'repo', articles: 'article', csdn: 'csdn' };
      const kind = kindMap[m[1]];
      const id = decodeURIComponent(m[2]);
      if (readKeySet.has(`${kind}:${id}`)) return true;
    }
    return false;
  };
  const untouchedRoute = routes.find(
    (route) => route && route.id && Array.isArray(route.stepUrls) && route.stepUrls.length > 0 && route.stepUrls.every((u) => !isStepVisited(u)),
  );
  if (untouchedRoute) {
    out.push({
      id: 'start-route',
      signature: `start-route:${untouchedRoute.id}`,
      text: `开工路线里那条「${untouchedRoute.title}」，第一步还留在岸上没迈出去。`,
      href: `/start/#route-${untouchedRoute.id}`,
      hrefLabel: '看看这条路线',
    });
  }

  // 9. 湖心石琴未敲过
  if (!hasEgg('stone-chime')) {
    out.push({
      id: 'stone-chime',
      signature: 'egg:stone-chime',
      text: '湖岸上有六块石头刻着音名，还没有人敲过它们。',
      href: '/map/',
      hrefLabel: '去敲敲岸边的石头',
    });
  }

  // 10. 漂流瓶未放过
  if (!hasEgg('bottle')) {
    out.push({
      id: 'bottle',
      signature: 'egg:bottle',
      text: '还有一只空瓶子没有放进湖里：一句话写进去，就是一条链接。',
      href: '/bottle/',
      hrefLabel: '去放一只瓶子',
    });
  }

  // 11. 慢读雾未试过，且至少读过 1 篇长文
  if (!hasEgg('slow-read') && hasAnyReadArticle) {
    out.push({
      id: 'slow-read',
      signature: 'egg:slow-read',
      text: '有长文你已经读过了，要不要换一种读法：让别的段落退进雾里，一次只读一段？',
      href: '/articles/',
      hrefLabel: '挑一篇慢慢读',
    });
  }

  // 12. 月相未看过
  if (!hasEgg('moon')) {
    out.push({
      id: 'moon',
      signature: 'egg:moon',
      text: '湖面上今天的月亮位置还没人看过。',
      href: '/map/',
      hrefLabel: '去看看湖面的月',
    });
  }

  // 13. 货架试读页还有多份从未翻开（未翻开数 ≥5 时才轻声提一句）
  if (notesOnSale.length > 0) {
    const unreadNotes = notesOnSale.filter((n) => n && n.id && !isNoteRead(n.id)).length;
    if (unreadNotes >= 5) {
      out.push({
        id: 'unread-notes',
        signature: `unread-notes:${unreadNotes}`,
        text: `货架上有 ${unreadNotes} 份笔记你还没翻开过试读页，不一定买，翻翻目录也行。`,
        href: '/notes/',
        hrefLabel: '翻翻试读目录',
      });
    }
  }

  // 14. 本机已读很多（≥80）而候选不足时的温和兜底：有真实未读仓库/题解才附真实数字
  if (readItems.length >= 80 && out.length < 3) {
    const unreadRepos = repos.filter(
      (r) => r && r.name && !readKeySet.has(`repo:${r.name}`) && !readUrlSet.has(`/github/${r.name}`),
    ).length;
    const undoneSql = sqlExercises.filter((ex) => ex && ex.slug && !sqlDoneSet.has(ex.slug)).length;
    if (unreadRepos > 0) {
      out.push({
        id: 'lake-walked-far',
        signature: `walked-far:repos:${unreadRepos}`,
        text: `你已经把湖走过大半了。还有 ${unreadRepos} 个仓库档案你还没推门进去过。`,
        href: '/github/',
        hrefLabel: '去仓库区看看',
      });
    } else if (undoneSql > 0) {
      out.push({
        id: 'lake-walked-far',
        signature: `walked-far:sql:${undoneSql}`,
        text: `你已经把湖走过大半了。练习室里还有 ${undoneSql} 道题没有跑通过。`,
        href: '/sql/',
        hrefLabel: '去练习室坐坐',
      });
    } else {
      out.push({
        id: 'lake-walked-far',
        signature: 'walked-far:quiet',
        text: '你已经把湖走过大半了。剩下的几页在最不常去的那个方向里。',
        href: '/map/',
        hrefLabel: '去湖岸总图转转',
      });
    }
  }

  return out.filter((item) => item.text && !item.text.includes('—') && !item.hrefLabel.includes('—'));
}

/* ==========================================================================
   localStorage 读取与写入（全部 try/catch，Node / 隐私模式下安全降级）
   ========================================================================== */

function safeLocalStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function getDailyLetterReadKey(): string | null {
  try {
    const store = safeLocalStorage();
    return store ? store.getItem(DAILY_LETTER_READ_KEY) : null;
  } catch {
    return null;
  }
}

export function markDailyLetterRead(dateKey: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
  try {
    safeLocalStorage()?.setItem(DAILY_LETTER_READ_KEY, dateKey);
  } catch {}
}

export function getInboxOpenedSignatures(): string[] {
  try {
    const store = safeLocalStorage();
    if (!store) return [];
    const raw = store.getItem(INBOX_OPENED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const list = parsed.filter((item): item is string => typeof item === 'string' && item.length > 0 && item.length <= 160);
    return [...new Set(list)].slice(-INBOX_OPENED_LIMIT);
  } catch {
    return [];
  }
}

export function markInboxSignatureOpened(signature: string): string[] {
  if (typeof signature !== 'string' || !signature || signature.length > 160) return getInboxOpenedSignatures();
  const next = [...getInboxOpenedSignatures().filter((item) => item !== signature), signature].slice(-INBOX_OPENED_LIMIT);
  try {
    safeLocalStorage()?.setItem(INBOX_OPENED_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

/** 供页面直接读取本机收件箱状态（只在浏览器调用；函数内部已容错）。 */
export function readLocalJsonArray(key: string): unknown[] {
  try {
    const store = safeLocalStorage();
    if (!store) return [];
    const raw = store.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function readLocalJsonObject(key: string): Record<string, unknown> | null {
  try {
    const store = safeLocalStorage();
    if (!store) return null;
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}
