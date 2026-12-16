// src/data/readme.ts
// README 转换与渲染层（共识 Q37=A）。
// 缓存里的 README 是 raw.githubusercontent.com 抓来的原始 Markdown，本文件只做规则化处理：
//  - 仓库内相对链接改写为 GitHub 绝对链接（图片走 raw 域名，其余走 blob 页）
//  - 原生 HTML / badge / 图片 / GFM 表格保留，mermaid 代码块保留为代码块
//  - 剥离 script 与内联事件属性，避免把 README 里的 HTML 原样注入页面
// 不改写锚点，也不虚构任何 README 内容。

import { marked } from 'marked';
import cache from './github.json';

const readmes = (cache.readmes ?? {}) as Record<string, string | null>;

export function getReadme(name: string): string | null {
  return readmes[name] ?? null;
}

export const readmeCount = Object.values(readmes).filter((v) => v && v.trim()).length;

function isExternal(path: string): boolean {
  return (
    /^(https?:)?\/\//i.test(path) ||
    path.startsWith('#') ||
    path.startsWith('mailto:') ||
    path.startsWith('data:')
  );
}

function clean(path: string): string {
  return path.replace(/^\.\//, '').replace(/^\//, '');
}

function rewriteHtmlAttrs(text: string, repo: string): string {
  const blob = `https://github.com/WeatherCore/${repo}/blob/main/`;
  const raw = `https://raw.githubusercontent.com/WeatherCore/${repo}/main/`;
  return text.replace(/(src|href)=(["'])([^"']+)\2/gi, (match, attr: string, quote: string, path: string) => {
    if (isExternal(path)) return match;
    const base = attr.toLowerCase() === 'src' ? raw : blob;
    return `${attr}=${quote}${base}${clean(path)}${quote}`;
  });
}

export function rewriteLinks(text: string, repo: string): string {
  const blob = `https://github.com/WeatherCore/${repo}/blob/main/`;
  const raw = `https://raw.githubusercontent.com/WeatherCore/${repo}/main/`;

  // Markdown 链接与图片：![]() 走 raw，[]() 走 blob
  const out = text.replace(/(!?\[[^\]]*\])\(([^)\s]+)\)/g, (match, label: string, path: string) => {
    if (isExternal(path)) return match;
    return `${label}(${label.startsWith('!') ? raw : blob}${clean(path)})`;
  });
  return rewriteHtmlAttrs(out, repo);
}

export function renderReadme(repo: string, text: string): string {
  const html = marked.parse(rewriteLinks(text, repo), { gfm: true }) as string;
  // 第二层兜底：嵌套 badge 链接 [![x](badge)](./LICENSE) 的 Markdown 正则会漏掉外层，
  // marked 输出后仍是相对 href，这里统一改写。
  const fixed = rewriteHtmlAttrs(html, repo);
  return fixed
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+=("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}
