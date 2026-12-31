// src/lib/machine-shelf.ts
// 「仓库陈列架 · 旧机器开机」纯函数层。
// 铁律：只从 README 原文里提取已经写好的命令与输出，绝不编造任何运行结果、耗时或成功提示。
// 本文件不访问 DOM、不读 JSON 缓存、无任何副作用，可在 Node 里单独打包做单测。

export type ShelfRowKey = 'py' | 'web' | 'misc';

export type MachineSourceKind = 'bash' | 'console' | 'text-output';

export type MachineOutputOrigin = 'inline-console' | 'next-block' | null;

export interface CommandEntry {
  kind: 'command' | 'comment';
  /** command 为 commands[commandIndex] 原文；comment 为 README 里的 # 注释行原文（trim 后）。 */
  text: string;
  commandIndex?: number;
}

export interface ReadmeCommandBlock {
  id: string;
  lang: string;
  contextTitle: string;
  commands: string[];
  comments?: string[];
  output: string[];
  sourceKind: MachineSourceKind;
  /** 有序播放队列（保留 # 注释与命令在 README 中的相对顺序），供终端逐行播放。 */
  entries: CommandEntry[];
  /** 输出原文出处：块内 console 行 / 紧随的 README 文本块；没有输出则为 null。 */
  outputOrigin: MachineOutputOrigin;
  /** 代码围栏上方紧邻的一句短引导（如有，例如「运行：」），仅作界面说明。 */
  leadIn?: string;
}

export interface MachineShelfSummary {
  totalRepos: number;
  withReadme: number;
  runnableMachines: number;
  totalCommandBlocks: number;
}

export const SHELF_ROW_DEFS: ReadonlyArray<{
  key: ShelfRowKey;
  code: string;
  title: string;
  anchorId: string;
}> = [
  { key: 'py', code: 'ROW 01', title: 'Python 机排', anchorId: 'mshelf-row-py' },
  { key: 'web', code: 'ROW 02', title: 'TS · JS · 网页语言机排', anchorId: 'mshelf-row-web' },
  { key: 'misc', code: 'ROW 03', title: 'Java · 未标语言与其它机排', anchorId: 'mshelf-row-misc' },
];

const WEB_LANGS = new Set(['TypeScript', 'JavaScript', 'HTML', 'CSS', 'Astro']);

/** 按语言分三排：Python 一排；TS/JS/HTML/CSS/Astro 一排；其余（含 Java、Makefile、未标）一排。 */
export function bucketForRepo(language: string | null | undefined): ShelfRowKey {
  if (language === 'Python') return 'py';
  if (language && WEB_LANGS.has(language)) return 'web';
  return 'misc';
}

/** 细分语言台数透明文案，例如「TypeScript 5 · JavaScript 1 · HTML 3 · CSS 1 · Astro 1」。 */
export function summarizeRowLanguages(
  languages: Array<string | null | undefined>,
  preferredOrder?: string[],
): string {
  const counts = new Map<string, number>();
  for (const lang of languages) {
    const label = lang && lang.trim() ? lang.trim() : '未标语言';
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const entries = [...counts.entries()];
  entries.sort((a, b) => {
    if (preferredOrder) {
      const ia = preferredOrder.indexOf(a[0]);
      const ib = preferredOrder.indexOf(b[0]);
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    }
    return b[1] - a[1] || a[0].localeCompare(b[0]);
  });
  return entries.map(([label, n]) => `${label} ${n}`).join(' · ');
}

const SHELL_LANGS = new Set([
  'bash', 'sh', 'shell', 'zsh', 'console', 'powershell', 'ps1', 'bat', 'cmd',
]);
const POWERSHELL_LANGS = new Set(['powershell', 'ps1']);
const TEXT_LANGS = new Set(['text', 'plaintext', 'output']);

/** 常见命令动词白名单（覆盖 prompt 指定动词 + 仓库 README 里真实出现的 shell 工具）。 */
const COMMAND_VERBS = [
  'git', 'npm', 'pnpm', 'yarn', 'npx', 'pip', 'pip3', 'python', 'python3', 'uv', 'poetry',
  'docker', 'docker-compose', 'kubectl', 'helm', 'cd', 'curl', 'wget', 'node', 'java', 'javac',
  'mvn', 'mvnw', 'gradle', 'gradlew', 'go', 'cargo', 'rustc', 'make', 'cmake', 'bash', 'sh', 'zsh',
  'ollama', 'streamlit', 'uvicorn', 'gunicorn', 'playwright', 'pytest', 'vercel', 'wrangler', 'gh',
  'vite', 'astro', 'tsc', 'eslint', 'prettier', 'sqlite3',
  // 真实 README 中出现的 shell 内建与常用命令
  'cp', 'copy', 'mv', 'move', 'rm', 'del', 'mkdir', 'ls', 'dir', 'cat', 'type', 'echo', 'touch',
  'chmod', 'chown', 'ln', 'source', 'export', 'set', 'unset', 'pushd', 'popd', 'pwd', 'which',
  'where', 'find', 'grep', 'rg', 'sed', 'awk', 'xargs', 'tee', 'head', 'tail', 'wc', 'sort',
  'uniq', 'cut', 'tr', 'ps', 'kill', 'tar', 'zip', 'unzip', 'ssh', 'scp', 'env', 'printenv',
  // 真实 README 中出现的平台 / 服务 / 数据库 / 内核工具
  'mysql', 'mysqld', 'psql', 'postgres', 'createdb', 'pg_ctl', 'redis-server', 'redis-cli',
  'rabbitmq-server', 'rabbitmqctl', 'powershell', 'pwsh', 'cmd', 'xcopy', 'py', 'langgraph',
  'qemu-system-i386', 'qemu-system-x86_64', 'conda', 'pipx', 'bun', 'deno', 'tsx', 'ts-node',
  'vitest', 'jest', 'mocha', 'rollup', 'webpack', 'turbo', 'pm2', 'systemctl', 'nginx', 'dotnet',
] as const;

const VERB_RE = new RegExp(`^(?:${COMMAND_VERBS.join('|')})(?=\\b|$)`);
const CMDLET_RE = /^(?:copy|new|test|get|set|remove|move|invoke|write|read|start|stop|restart|import|export|out|add|clear|select|where|foreach|install|uninstall|enable|disable|update|rename|join|split|convertto|convertfrom|measure|compare|group|sort|format|resolve|push|pop)-[a-z][a-z0-9]*\b/i;
const PATH_EXE_RE = /^(?:\.{1,2}[\\/]|(?:[\w.-]+[\\/])*(?:bin|Scripts)[\\/])[\w.\\/-]+(?:\s|$)/;

interface RawLine {
  text: string;
  start: number;
}

interface FenceBlock {
  lang: string;
  code: string;
  contextTitle: string;
  leadIn?: string;
  openLineIdx: number;
  closeLineIdx: number;
  lineOffsets: number[]; // 每一行内容在 code 内的起始 offset
}

interface LogicalLine {
  text: string; // 命令文本（去提示符、合并续行后）或注释/其它原文
  outputText: string; // 原始行（去尾部空白）供 console 输出保留缩进
  startOff: number; // 命令文本在 code 中的起点
  rawStartOff: number; // 物理行在 code 中的起点（含缩进）
  endOff: number;
  hasPrompt: boolean;
  wasContinuation: boolean;
  kind: 'command' | 'comment' | 'other';
}

function normalizeLang(info: string): string {
  let s = info.trim();
  if (!s) return '';
  if (s.startsWith('{')) {
    s = s.replace(/^\{+/, '').replace(/\}.*$/, '').trim();
  }
  const first = s.split(/[\s,]+/)[0] || '';
  const clean = first.replace(/^\./, '').toLowerCase();
  if (clean === 'txt') return 'text';
  if (clean === 'ps') return 'powershell';
  return clean;
}

function cleanInlineMarkdown(text: string): string {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`+/g, '')
    .replace(/\*\*/g, '')
    .replace(/__+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanHeading(raw: string): string {
  let s = cleanInlineMarkdown(raw).replace(/—+/g, '·');
  // 去掉标题开头的 keycap 数字（如 1️⃣）与装饰 emoji，让货架段标签保持工业铭牌风
  for (let i = 0; i < 4; i++) {
    const next = s.replace(/^(?:[\d#*]️?⃣|\p{Extended_Pictographic}|️|‍)\s*/u, '').trim();
    if (next === s) break;
    s = next;
  }
  return s.replace(/[:：]\s*$/, '').trim();
}

function extractPrompt(rawLine: string, lang: string): { promptLen: number; hasPrompt: boolean } {
  // 注意：只把「$ 空格」当提示符，$env:VAR=... 是 PowerShell 变量而不是提示符。
  const dollar = rawLine.match(/^[ \t]*\$\s+/);
  if (dollar) return { promptLen: dollar[0].length, hasPrompt: true };
  const ps = rawLine.match(/^[ \t]*PS(?:[ \t]+[^\r\n>]*)?>\s*/i);
  if (ps) return { promptLen: ps[0].length, hasPrompt: true };
  if (lang === 'console' || POWERSHELL_LANGS.has(lang)) {
    const gt = rawLine.match(/^[ \t]*>\s+/);
    if (gt) return { promptLen: gt[0].length, hasPrompt: true };
  }
  return { promptLen: 0, hasPrompt: false };
}

function stripEnvPrefixes(input: string): { rest: string } {
  let rest = input;
  for (let guard = 0; guard < 8; guard++) {
    const bashEnv = rest.match(/^[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S*)\s+/);
    if (bashEnv) {
      rest = rest.slice(bashEnv[0].length);
      continue;
    }
    const psEnv = rest.match(/^\$env:[A-Za-z_][A-Za-z0-9_]*\s*=\s*(?:"[^"]*"|'[^']*'|[^;\s]+)\s*(?:;\s*|$)/i);
    if (psEnv) {
      rest = rest.slice(psEnv[0].length);
      continue;
    }
    break;
  }
  return { rest: rest.trim() };
}

function looksLikeCommandText(text: string, _lang: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  // 纯 .env 赋值行（KEY=value 后面没有命令）不是终端里敲的可执行命令，不伪装成命令。
  // 带命令的环境变量前缀（如 PROMPT_MODE=optimized python src/run_eval.py）在 stripEnvPrefixes 后按动词识别。
  const { rest } = stripEnvPrefixes(trimmed);
  if (!rest) return false;

  if (PATH_EXE_RE.test(rest)) return true;
  if (CMDLET_RE.test(rest)) return true;
  const withoutSudo = rest.replace(/^(?:sudo\s+|env\s+)+/, '');
  if (VERB_RE.test(withoutSudo)) return true;

  // 复合 shell 语句引导行（for ... do / while ... do / if ... then）整段分组处理；
  // 孤立的 do/done/fi 等收尾词不单独当命令。
  if (/^(?:for|while)\b.*\bdo\s*$/.test(rest) || /^if\b.*\bthen\s*$/.test(rest)) return true;
  return false;
}

/** 树形目录、ASCII 框图、流程箭头图，一律不当命令块。 */
function hasTreeOrDiagramGlyphs(text: string): boolean {
  if (/[├└┬┴┼┌┐┘┤]/.test(text)) return true;
  if (/(?:^|\n)[ \t]*│/.test(text)) return true;
  if (/┌[─-]{2,}|─{3,}┐|└[─-]{2,}/.test(text)) return true;
  return false;
}

function looksLikeShellCandidateBlock(code: string, lang: string): boolean {
  if (hasTreeOrDiagramGlyphs(code)) return false;
  const lines = code.split('\n');
  let hits = 0;
  let nonEmpty = 0;
  for (const raw of lines) {
    if (!raw.trim()) continue;
    nonEmpty++;
    const { promptLen, hasPrompt } = extractPrompt(raw, lang);
    const body = raw.slice(promptLen).trim();
    if (body.startsWith('#')) continue;
    if (hasPrompt || looksLikeCommandText(body, lang)) hits++;
  }
  if (hits === 0) return false;
  if (lang === '') {
    // 无语言围栏里混着大量对话话术、学习路线与提示词模板，必须足够像 shell 才收。
    if (/^ {0,3}#{1,6}[ \t]+\S/m.test(code)) return false;
    if (/^(?:你|用户|技能|助手|红娘)\s*[：:]/m.test(code)) return false;
    if (/[▼▲]/.test(code)) return false;
    if (nonEmpty > 0 && hits / nonEmpty < 0.6) return false;
  }
  return true;
}

function isContinuationEnd(s: string, isPs: boolean): boolean {
  return isPs ? /`\s*$/.test(s) : /\\[ \t]*$/.test(s);
}

function stripContinuationTail(s: string, isPs: boolean): string {
  return isPs ? s.replace(/`\s*$/, '').trimEnd() : s.replace(/\\[ \t]*$/, '').trimEnd();
}

function stripContinuationLead(s: string): string {
  // PowerShell 多行粘贴的后续行常带 `>> ` 提示
  return s.replace(/^[ \t]*>>\s*/, '').trim();
}

function classifyLogicalLine(text: string, hasPrompt: boolean, lang: string): LogicalLine['kind'] {
  const t = text.trim();
  if (!t) return 'other';
  if (t.startsWith('#')) return 'comment';
  if (hasPrompt) {
    // 提示符后仍是注释则按注释处理，其它提示符行视为命令
    return 'command';
  }
  return looksLikeCommandText(t, lang) ? 'command' : 'other';
}

function buildLogicalLines(fence: FenceBlock): LogicalLine[] {
  const { code, lang, lineOffsets } = fence;
  const lines = code.split('\n');
  const isPs = POWERSHELL_LANGS.has(lang);
  const result: LogicalLine[] = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const lineStart = lineOffsets[i] ?? 0;
    const rawEnd = lineStart + raw.length;
    if (!raw.trim()) continue;

    const { promptLen, hasPrompt } = extractPrompt(raw, lang);
    const afterPrompt = raw.slice(promptLen);
    if (!afterPrompt.trim()) continue;

    const leadingWs = afterPrompt.length - afterPrompt.trimStart().length;
    const contentStartOff = lineStart + promptLen + leadingWs;

    // 注释行不合并续行，也不当命令
    if (afterPrompt.trim().startsWith('#')) {
      result.push({
        text: afterPrompt.trim(),
        outputText: raw,
        startOff: contentStartOff,
        rawStartOff: lineStart,
        endOff: rawEnd,
        hasPrompt,
        wasContinuation: false,
        kind: 'comment',
      });
      continue;
    }

    let merged = afterPrompt.trim();
    let wasContinuation = false;
    let endOff = rawEnd;

    while (isContinuationEnd(merged, isPs) && i + 1 < lines.length) {
      wasContinuation = true;
      const left = stripContinuationTail(merged, isPs);
      i++;
      const nextRaw = lines[i];
      const nextStart = lineOffsets[i] ?? 0;
      endOff = nextStart + nextRaw.length;
      const piecePrompt = extractPrompt(nextRaw, lang).promptLen;
      const piece = (piecePrompt > 0 ? nextRaw.slice(piecePrompt) : stripContinuationLead(nextRaw)).trim();
      merged = piece ? left + ' ' + piece : left;
    }

    const kind = classifyLogicalLine(merged, hasPrompt, lang);
    result.push({
      text: merged,
      outputText: raw,
      startOff: contentStartOff,
      rawStartOff: lineStart,
      endOff,
      hasPrompt,
      wasContinuation,
      kind,
    });
  }
  return result;
}

function isCompoundStart(text: string): 'do' | 'fi' | null {
  const t = text.trim();
  if (/^(?:for|while)\b/.test(t) && /\bdo\s*$/.test(t)) return 'do';
  if (/^if\b/.test(t) && /\bthen\s*$/.test(t)) return 'fi';
  return null;
}

function findCompoundEnd(logical: LogicalLine[], startIdx: number, mode: 'do' | 'fi'): number {
  let depth = 0;
  for (let i = startIdx; i < logical.length; i++) {
    const t = logical[i].text.trim();
    if (logical[i].kind === 'comment') continue;
    const opener = isCompoundStart(t);
    if (opener) depth++;
    if (mode === 'do' && /^done\b/.test(t)) {
      depth--;
      if (depth <= 0) return i;
    }
    if (mode === 'fi' && /^fi\b/.test(t)) {
      depth--;
      if (depth <= 0) return i;
    }
  }
  return -1;
}

/** 是否是真实程序输出原文的样子（仅用于紧随命令块的 text / 无语言块配对，绝不自己生成）。 */
function isAcceptablePairedOutput(code: string, untagged: boolean): boolean {
  const trimmed = code.trim();
  if (!trimmed) return false;
  if (hasTreeOrDiagramGlyphs(code)) return false;
  const lines = code.split('\n').map((l) => l.trim()).filter(Boolean);

  // 排除依赖清单（fastapi==0.120.0 之类）与 Markdown 模板 / 表格
  const pinLines = lines.filter((l) => /^[A-Za-z0-9_.\[\]-]+==[\d.]+/.test(l)).length;
  if (pinLines > 0 && pinLines >= Math.ceil(lines.length * 0.4)) return false;
  if (/^ {0,3}#{1,6}[ \t]+\S/m.test(code)) return false;
  if (/\|\s*-{3,}\s*\|/.test(code)) return false;
  if (/^(?:你|用户|技能|助手|红娘)\s*[：:]/m.test(code)) return false;

  if (untagged) {
    // 无语言块没有 text 标签背书，要更严格：不含 Markdown 列表符、流程箭头与示意图符号
    if (/^[ \t]*[-*][ \t]+\S/m.test(code)) return false;
    if (/[▼▲↓→]/.test(code)) return false;
    const hasStdoutSignal = lines.some(
      (l) => /^(PASS|FAIL|OK|ERROR|WARN|INFO|Running|Ran|Collected|Uploaded|Published|Dataset\b|Agent\b|Traceback|===)/.test(l)
        || /^={3,}/.test(l)
        || /^\w+[:：]\s*\S/.test(l)
        || /\d/.test(l),
    );
    if (!hasStdoutSignal) return false;
  }
  return true;
}

function toOutputLines(code: string): string[] {
  const raw = code.split('\n');
  let start = 0;
  let end = raw.length;
  while (start < end && !raw[start].trim()) start++;
  while (end > start && !raw[end - 1].trim()) end--;
  return raw.slice(start, end);
}

function scanFences(markdown: string): FenceBlock[] {
  const lines: RawLine[] = [];
  let pos = 0;
  while (pos < markdown.length) {
    const nl = markdown.indexOf('\n', pos);
    const end = nl === -1 ? markdown.length : nl;
    lines.push({ text: markdown.slice(pos, end).replace(/\r$/, ''), start: pos });
    if (nl === -1) break;
    pos = nl + 1;
  }

  const fences: FenceBlock[] = [];
  let currentHeading = '';
  let open: { marker: string; char: string; len: number; lang: string; openIdx: number; contextTitle: string; leadIn?: string } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].text;
    if (!open) {
      const fm = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*(.*)$/);
      if (fm) {
        const marker = fm[1];
        const info = fm[2] || '';
        // CommonMark：反引号围栏的 info string 里不应再含反引号（否则可能是行内代码）
        if (marker[0] === '`' && info.includes('`')) continue;

        // 紧邻围栏上方 3 行内的短引导语（如「运行：」），排除 HTML 标签、badge、列表与链接行
        let leadIn: string | undefined;
        for (let back = i - 1; back >= Math.max(0, i - 4); back--) {
          const cand = lines[back].text.trim();
          if (!cand) continue;
          if (
            cand.length <= 48 &&
            !cand.startsWith('<') && !cand.startsWith('!') && !cand.startsWith('|') &&
            !cand.startsWith('#') && !/^[-*+]\s/.test(cand) &&
            (cand.endsWith('：') || cand.endsWith(':'))
          ) {
            leadIn = cleanInlineMarkdown(cand);
          }
          break;
        }

        open = {
          marker,
          char: marker[0],
          len: marker.length,
          lang: normalizeLang(info),
          openIdx: i,
          contextTitle: currentHeading,
          leadIn,
        };
        continue;
      }
      const hm = line.match(/^ {0,3}#{1,6}[ \t]+(.*?)[ \t]*#*[ \t]*$/);
      if (hm) {
        const cleaned = cleanHeading(hm[1]);
        if (cleaned) currentHeading = cleaned;
      }
    } else {
      const cm = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
      const isClose = Boolean(cm && cm[1][0] === open.char && cm[1].length >= open.len);
      if (isClose || i === lines.length - 1) {
        const contentStartIdx = open.openIdx + 1;
        const contentEndIdx = isClose ? i - 1 : i; // inclusive
        const contentLines: string[] = [];
        const lineOffsets: number[] = [];
        let offset = 0;
        for (let li = contentStartIdx; li <= contentEndIdx; li++) {
          const t = lines[li] ? lines[li].text : '';
          lineOffsets.push(offset);
          contentLines.push(t);
          offset += t.length + 1;
        }
        const code = contentLines.join('\n');
        fences.push({
          lang: open.lang,
          code,
          contextTitle: open.contextTitle,
          leadIn: open.leadIn,
          openLineIdx: open.openIdx,
          closeLineIdx: isClose ? i : i,
          lineOffsets,
        });
        open = null;
      }
    }
  }
  return fences;
}

function hasHeadingBetween(lines: RawLine[], startLineExclusive: number, endLineExclusive: number): boolean {
  for (let i = startLineExclusive + 1; i < endLineExclusive; i++) {
    if (/^ {0,3}#{1,6}[ \t]+\S/.test(lines[i].text)) return true;
  }
  return false;
}

function parseSingleFence(fence: FenceBlock): {
  commands: string[];
  comments: string[];
  inlineOutput: string[];
  entries: CommandEntry[];
} | null {
  const lang = fence.lang;
  const isShell = SHELL_LANGS.has(lang);
  const isText = TEXT_LANGS.has(lang);
  const isEmpty = lang === '';

  if (!isShell && !isText && !isEmpty) return null;
  if (!looksLikeShellCandidateBlock(fence.code, lang)) return null;

  const logical = buildLogicalLines(fence);
  // text 标签块只有出现明确命令提示符（$ / PS> / >）时才当命令块，否则只是输出或文本
  if (isText && !logical.some((l) => l.hasPrompt && l.kind === 'command')) return null;

  // console 会话块一旦含命令提示符，无提示符的行就是输出原文（例如以 vite / go / PASS 开头的横幅或结果），
  // 不拿动词白名单去误认输出。只有整块完全没有任何提示符时才退回动词判断。
  const consoleStrictPrompts = lang === 'console' && logical.some((l) => l.hasPrompt && l.kind === 'command');
  const effectiveKindOf = (l: LogicalLine): LogicalLine['kind'] => {
    if (!consoleStrictPrompts) return l.kind;
    if (l.kind === 'comment') return 'comment';
    return l.hasPrompt ? 'command' : 'other';
  };

  const commands: string[] = [];
  const comments: string[] = [];
  const inlineOutput: string[] = [];
  const entries: CommandEntry[] = [];

  for (let i = 0; i < logical.length; i++) {
    const item = logical[i];
    const kind = effectiveKindOf(item);
    if (kind === 'comment') {
      comments.push(item.text);
      entries.push({ kind: 'comment', text: item.text });
      continue;
    }

    // 复合 shell 语句（for ... do ... done / if ... then ... fi）整段保留原文，不拆散循环变量上下文
    const compoundMode = kind === 'command' && !item.wasContinuation ? isCompoundStart(item.text) : null;
    if (compoundMode) {
      const endIdx = findCompoundEnd(logical, i, compoundMode);
      if (endIdx > i) {
        const slice = logical.slice(i, endIdx + 1);
        const canSliceExact = slice.every((s) => !s.wasContinuation && !s.hasPrompt);
        const text = canSliceExact
          ? fence.code.slice(slice[0].rawStartOff, slice[slice.length - 1].endOff).trim()
          : slice.map((s) => s.text).join('\n');
        if (text.trim()) {
          const cmdIdx = commands.length;
          commands.push(text);
          entries.push({ kind: 'command', text, commandIndex: cmdIdx });
        }
        i = endIdx;
        continue;
      }
    }

    if (kind === 'command') {
      const cmdIdx = commands.length;
      commands.push(item.text);
      entries.push({ kind: 'command', text: item.text, commandIndex: cmdIdx });
    } else if (lang === 'console' && item.outputText.trim()) {
      // console 代码块里的非命令、非注释行 = README 自带的输出原文
      inlineOutput.push(item.outputText);
    }
  }

  if (commands.length === 0) return null;
  return { commands, comments, inlineOutput, entries };
}

/**
 * 从原始 Markdown 提取可演示命令块。
 * 只收含 >=1 条真实命令的块；注释进 comments 并按原顺序进 entries；输出只取 README 已有原文。
 */
export function extractReadmeBlocks(rawMarkdown: string | null | undefined): ReadmeCommandBlock[] {
  if (!rawMarkdown || !rawMarkdown.trim()) return [];

  const lineRecords: RawLine[] = [];
  let pos = 0;
  while (pos < rawMarkdown.length) {
    const nl = rawMarkdown.indexOf('\n', pos);
    const end = nl === -1 ? rawMarkdown.length : nl;
    lineRecords.push({ text: rawMarkdown.slice(pos, end).replace(/\r$/, ''), start: pos });
    if (nl === -1) break;
    pos = nl + 1;
  }

  const fences = scanFences(rawMarkdown);
  const parsed = fences.map((f) => parseSingleFence(f));
  const consumedAsOutput = new Set<number>();
  const result: ReadmeCommandBlock[] = [];

  for (let fi = 0; fi < fences.length; fi++) {
    const p = parsed[fi];
    if (!p) continue;
    if (consumedAsOutput.has(fi)) continue;
    const fence = fences[fi];

    let output: string[] = [];
    let outputOrigin: MachineOutputOrigin = null;
    if (p.inlineOutput.length > 0) {
      output = p.inlineOutput;
      outputOrigin = 'inline-console';
    } else {
      // 配对紧随的下一个代码块：必须是紧邻的下一个围栏、中间无标题、且非其它命令块
      const nextFence = fences[fi + 1];
      if (
        nextFence &&
        !parsed[fi + 1] &&
        (TEXT_LANGS.has(nextFence.lang) || nextFence.lang === '') &&
        !hasHeadingBetween(lineRecords, fence.closeLineIdx, nextFence.openLineIdx)
      ) {
        // 围栏之间只容许空行或极短引导说明（例如「输出：」），避免跨段落误配
        const between: string[] = [];
        for (let li = fence.closeLineIdx + 1; li < nextFence.openLineIdx; li++) {
          between.push(lineRecords[li].text.trim());
        }
        const nonBlankBetween = between.filter(Boolean);
        const bridgeClean = nonBlankBetween.every(
          (t) => t.length <= 30 && (t.endsWith('：') || t.endsWith(':')) && !t.startsWith('<') && !t.startsWith('#'),
        );
        if (bridgeClean && isAcceptablePairedOutput(nextFence.code, nextFence.lang === '')) {
          output = toOutputLines(nextFence.code);
          outputOrigin = output.length > 0 ? 'next-block' : null;
          if (outputOrigin) consumedAsOutput.add(fi + 1);
        }
      }
    }

    const lang = fence.lang;
    const sourceKind: MachineSourceKind = lang === 'console'
      ? 'console'
      : TEXT_LANGS.has(lang)
        ? 'text-output'
        : 'bash';

    result.push({
      id: `seg-${result.length + 1}`,
      lang,
      contextTitle: fence.contextTitle,
      commands: p.commands,
      comments: p.comments.length > 0 ? p.comments : undefined,
      output,
      sourceKind,
      entries: p.entries,
      outputOrigin,
      ...(fence.leadIn ? { leadIn: fence.leadIn } : {}),
    });
  }

  return result;
}

/** 计算货架汇总读数（全部真实派生，不写死非空 README 数或命令段数）。 */
export function summarizeMachineShelf(
  items: Array<{ readme?: string | null; blocks?: ReadmeCommandBlock[] }>,
): MachineShelfSummary {
  let withReadme = 0;
  let runnableMachines = 0;
  let totalCommandBlocks = 0;
  for (const item of items) {
    const hasReadme = Boolean(item.readme && item.readme.trim());
    if (hasReadme) withReadme++;
    const blocks = item.blocks ?? (hasReadme ? extractReadmeBlocks(item.readme) : []);
    if (blocks.length > 0) runnableMachines++;
    totalCommandBlocks += blocks.length;
  }
  return {
    totalRepos: items.length,
    withReadme,
    runnableMachines,
    totalCommandBlocks,
  };
}
