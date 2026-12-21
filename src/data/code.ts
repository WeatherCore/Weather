// src/data/code.ts
// 在构建期把 CSDN 镜像里的代码块渲染成与站内 Markdown 一致的 Shiki 高亮。
// 只在 Node 构建时运行，不会进入客户端 bundle。
import { createHighlighter, type Highlighter } from 'shiki';
import { decodeEntities } from './text';

let highlighterPromise: Promise<Highlighter> | null = null;

function getHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: ['github-light'],
      langs: ['sql', 'java'],
    });
  }
  return highlighterPromise;
}

/**
 * 把 `<pre><code class="language-sql|java">…</code></pre>` 替换为 Shiki 高亮 HTML。
 * 没有语言标记的 `<pre>`（例如示例输入/输出）保持原样，交给普通 pre 样式。
 */
export async function highlightCsdnHtml(html: string): Promise<string> {
  if (!/class=["']language-(sql|java)\b/i.test(html)) return html;
  const highlighter = await getHighlighter();
  return html.replace(
    /<pre\b[^>]*>\s*<code\b[^>]*class=["']language-(sql|java)\b[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi,
    (original, lang: string, code: string) => {
      try {
        const source = decodeEntities(code.replace(/<[^>]+>/g, ''));
        return highlighter.codeToHtml(source, {
          lang: lang.toLowerCase(),
          theme: 'github-light',
        });
      } catch {
        return original;
      }
    },
  );
}
