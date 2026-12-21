// src/data/text.ts
// 站内共用的文本清理工具：检索索引、摘要、朗读都从同一份「纯文本」派生。
import { marked } from 'marked';

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#39': "'",
};

export function decodeEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]*);/gi, (match, name: string) => {
    const key = name.toLowerCase();
    if (ENTITIES[key]) return ENTITIES[key];
    if (key.startsWith('#x')) {
      const code = Number.parseInt(key.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (key.startsWith('#')) {
      const code = Number.parseInt(key.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return match;
  });
}

/** Markdown / HTML → 可用于检索和显示的纯文本。剥离图片、链接目标与标签，保留可读文字。 */
export function markdownToPlain(md: string): string {
  const html = marked.parse(md, { async: false, gfm: true }) as string;
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(stripped).replace(/\s+/g, ' ').trim();
}

/** HTML → 纯文本（用于 CSDN 镜像正文的站内检索）。 */
export function htmlToPlain(html: string): string {
  const stripped = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(stripped).replace(/\s+/g, ' ').trim();
}

/** 去掉 Markdown frontmatter（仅处理文件以 --- 开头的情况）。 */
export function stripFrontmatter(md: string): string {
  return md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
}

/** 粗略阅读时长（中文按 350 字/分钟）。 */
export function readingMinutes(plain: string): number {
  const chars = plain.replace(/\s+/g, '').length;
  return Math.max(1, Math.round(chars / 350));
}
