// src/lib/sentences.ts
// 从 19 篇真实长文的 Markdown 源文里提取句子/分句：
// 供「dream 梦话」「剪报机拼贴诗」「漂流瓶塞一句文章结尾」共用。
// 这里绝不生成新句意，只做真实文本的切分与拼接；所有出处都可回指到原文章。

import type { Article } from '../data/articles';

export interface SentenceItem {
  text: string;
  slug: string;
  title: string;
}

export interface SentenceBank {
  /** 每篇文章一组干净句子，key 为 slug。 */
  bySlug: Record<string, SentenceItem[]>;
  /** 所有文章拍平的句子。 */
  all: SentenceItem[];
}

function cleanMarkdownLine(line: string): string {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/, '')
    .replace(/^>\s?/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/[*_~`]/g, '')
    .replace(/#[^\s#]{1,12}(?=\s|$)/g, '') // 去掉文末 #话题 标签，不删正文里的 #号（如 #1）
    .replace(/\s+/g, ' ')
    .trim();
}

/** 把一篇文章正文切成干净句子（不含标题、代码块、表格、图片、纯标签行）。 */
export function extractArticleSentences(raw: string, opts: { minLen?: number; maxLen?: number } = {}): string[] {
  const minLen = opts.minLen ?? 8;
  const maxLen = opts.maxLen ?? 52;
  const lines = raw.split(/\r?\n/);
  const out: string[] = [];
  let inFence = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^(```|~~~)/.test(line)) { inFence = !inFence; continue; }
    if (inFence || !line) continue;
    // 跳过 Markdown 标题本身（标题常没有句号，不适合当诗行/梦话分句）
    if (/^#{1,6}\s/.test(line)) continue;
    if (/^\|.*\|$/.test(line) || /^\|?[-:\s|]+\|?$/.test(line)) continue;
    const cleaned = cleanMarkdownLine(rawLine);
    if (!cleaned || /关键词[:：]/.test(cleaned) || /https?:\/\//.test(cleaned)) continue;
    const parts = cleaned.split(/(?<=[。！？!?；;])/g);
    for (const part of parts) {
      const s = part.trim().replace(/^[，,、：:\s]+|[\s]+$/g, '');
      if (Array.from(s).length < minLen || Array.from(s).length > maxLen) continue;
      const han = (s.match(/[\u4e00-\u9fff]/g) || []).length;
      if (han < Math.min(6, Math.floor(minLen / 2))) continue;
      if (/^[0-9.\-\s]+$/.test(s)) continue;
      out.push(s);
    }
  }
  return out;
}

export function buildSentenceBank(articles: Array<Pick<Article, 'slug' | 'title' | 'raw'>>): SentenceBank {
  const bySlug: Record<string, SentenceItem[]> = {};
  const all: SentenceItem[] = [];
  for (const article of articles) {
    const list = extractArticleSentences(article.raw)
      // 诗行长度 8–38 字更有节奏；优先保留长短句兼有
      .filter((s) => Array.from(s).length <= 44)
      .map((text) => ({ text, slug: article.slug, title: article.title }));
    bySlug[article.slug] = list;
    all.push(...list);
  }
  return { bySlug, all };
}

/**
 * 给命令行 `dream` 用的轻量句子库：每篇挑至多 8 句 8–30 字的短句（确定性排序，不随机抽样导致构建抖动），
 * 19 篇合计 ≤152 句（约 6–8KB），避免把 2000 多句内联到每个页面的命令行里。
 */
export function buildDreamBank(articles: Array<Pick<Article, 'slug' | 'title' | 'raw'>>): SentenceBank {
  const bySlug: Record<string, SentenceItem[]> = {};
  const all: SentenceItem[] = [];
  for (const article of articles) {
    const clean = extractArticleSentences(article.raw, { minLen: 8, maxLen: 30 });
    // 确定性均匀取样最多 8 句，覆盖文章前中后段
    const picked: string[] = [];
    if (clean.length <= 8) {
      picked.push(...clean);
    } else {
      for (let i = 0; i < 8; i++) {
        const idx = Math.round((i * (clean.length - 1)) / 7);
        const s = clean[idx];
        if (!picked.includes(s)) picked.push(s);
      }
    }
    const items = picked.map((text) => ({ text, slug: article.slug, title: article.title }));
    bySlug[article.slug] = items;
    all.push(...items);
  }
  return { bySlug, all };
}

/** 从长句里取一个 6–24 字的自然分句（真实原文片段）。 */
function clauseFrom(sentence: string, rng: () => number): string {
  const parts = sentence
    .split(/[，,；;。！？!?]/)
    .map((p) => p.trim().replace(/[“”"‘’'（）()]/g, ''))
    .filter((p) => Array.from(p).length >= 5 && Array.from(p).length <= 26 && /[\u4e00-\u9fff]/.test(p));
  if (parts.length) return parts[Math.floor(rng() * parts.length) % parts.length];
  return Array.from(sentence).slice(0, 20).join('');
}

export interface DreamLine {
  text: string;
  sources: Array<{ slug: string; title: string }>;
}

/**
 * 湖的「梦话」：从两篇（或一篇里的两句）真实句子里各取一个分句拼成一句梦话。
 * 每个分句都是作者写过的原文片段，不做词序改写；来源随结果返回，可点回原文。
 */
export function composeDreamLine(bank: SentenceBank, rng: () => number = Math.random): DreamLine | null {
  if (!bank.all.length) return null;
  const first = bank.all[Math.floor(rng() * bank.all.length)];
  const otherPool = bank.all.filter((s) => s.slug !== first.slug);
  const second = otherPool.length ? otherPool[Math.floor(rng() * otherPool.length)] : bank.all[Math.floor(rng() * bank.all.length)];
  const c1 = clauseFrom(first.text, rng);
  const c2 = clauseFrom(second.text, rng);
  const a = c1.replace(/[，,。\s]+$/g, '');
  const b = c2.replace(/[，,。\s]+$/g, '');
  if (!a || !b) return null;
  const text = `${a}，${b}。`;
  const sources: Array<{ slug: string; title: string }> = [{ slug: first.slug, title: first.title }];
  if (second.slug !== first.slug) sources.push({ slug: second.slug, title: second.title });
  return { text, sources };
}

export interface ArticleEnding {
  slug: string;
  title: string;
  text: string;
}

/**
 * 文章结尾的一句：优先取原文最后一句长度在 8–78 字之间的话；
 * 若最后一句太长，取它结尾处最后一个小分句（仍是原文逐字片段，前面加省略号标示是从句中接住）。
 */
export function pickArticleEnding(
  articles: Array<Pick<Article, 'slug' | 'title' | 'raw'>>,
  rng: () => number = Math.random,
): ArticleEnding | null {
  if (!articles.length) return null;
  const article = articles[Math.floor(rng() * articles.length)];
  const sentences = extractArticleSentences(article.raw, { minLen: 6, maxLen: 300 });
  for (let i = sentences.length - 1; i >= 0; i--) {
    const s = sentences[i];
    const len = Array.from(s).length;
    if (len >= 8 && len <= 78) return { slug: article.slug, title: article.title, text: s };
  }
  if (sentences.length) {
    const last = sentences[sentences.length - 1];
    const chars = Array.from(last.replace(/[。！？!?；;]+$/, ''));
    const tail = chars.slice(Math.max(0, chars.length - 58)).join('');
    return { slug: article.slug, title: article.title, text: `……${tail}。` };
  }
  return null;
}
