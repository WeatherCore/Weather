// src/lib/degree-verify.ts
// 「把湖心学院的毕业证变成一张可验证的纸」：纯链接自校验。
// 原理：证书上的数字由 base64 载荷渲染，若只比对自己永远相等；因此新链接同时携带
//   1) JSON 核心字段 read / article / sql / eggs（纸面数字来源）
//   2) JSON 内冗余摘要 sum（形如 R55-A19-S0-E3）
//   3) URL 外层独立参数 s（值应等于 sum）
//   4) JSON 内 16 位校验印 sig（覆盖落款 name、日期 date、路径 path、彩蛋与重算 sum）
// 四者交叉核对，任何一处被手改都能盖出「这张证被水泡过」。
// 诚实定位：这是纯链接自身的完整性核对，不需要账号，也不伪造密码学 PKI 签名。
// 本模块在 Node 中 import 不触碰 DOM / localStorage；renderDegreeVerifyPanel 仅在浏览器显式调用时执行。

import {
  DEGREE_MAX_DECODE_LENGTH,
  DEGREE_PARAM,
  DEGREE_SUM_PARAM,
  DEGREE_SUM_RE,
  buildDegreeShareUrl,
  cleanDegreeName,
  computeDegreeSig,
  computeDegreeSum,
  type DegreeSharePayload,
} from './degree-share';

export {
  DEGREE_SUM_RE,
  buildDegreeShareUrl,
  computeDegreeSig,
  computeDegreeSum,
} from './degree-share';

export interface DegreeCheckItem {
  key: 'read' | 'article' | 'sql' | 'eggs' | 'seal';
  label: string;
  certValue: string;
  linkValue: string;
  expectedValue?: string;
  ok: boolean;
  note?: string;
}

export interface DegreeVerifyResult {
  status: 'sealed' | 'mismatch' | 'legacy';
  stampText: '与链接一致' | '这张证被水泡过' | '旧版证书 · 无校验印';
  items: DegreeCheckItem[];
  summaryLine: string;
}

export type DegreeRenderedNumbers = Partial<Record<'read' | 'article' | 'sql' | 'eggs', string | number>>;

export interface DegreeVerifyOptions {
  /** 证书 SVG 实际渲染出的数字（来自 [data-cert-field] 的 textContent），用于真从纸上读数核对。 */
  rendered?: DegreeRenderedNumbers;
}

export type ParseDegreeInputResult =
  | { degreeParam: string; outerSum?: string }
  | { error: string };

interface ParsedSum {
  read: number;
  article: number;
  sql: number;
  eggs: number;
  canonical: boolean;
}

function parseSumString(value: unknown): ParsedSum | null {
  if (typeof value !== 'string') return null;
  const m = DEGREE_SUM_RE.exec(value);
  if (!m) return null;
  const read = Number(m[1]);
  const article = Number(m[2]);
  const sql = Number(m[3]);
  const eggs = Number(m[4]);
  if (![read, article, sql, eggs].every((n) => Number.isSafeInteger(n) && n >= 0)) return null;
  return {
    read,
    article,
    sql,
    eggs,
    canonical: `R${read}-A${article}-S${sql}-E${eggs}` === value,
  };
}

function previewText(value: unknown, max = 36): string {
  const s = typeof value === 'string' ? value : String(value ?? '');
  const clean = s.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean || '(空)';
}

/**
 * 逐项核对一张毕业证。
 * outerSum：URL 外层 ?s= 参数值（若链接带了 s 就传进来，没带传 undefined）。
 * 第三参兼容两种传法：{ rendered: { read, ... } } 或直接传 { read, article, sql } 渲染数字表。
 */
export function verifyDegree(
  payload: DegreeSharePayload,
  outerSum?: string,
  optionsOrRendered?: DegreeVerifyOptions | DegreeRenderedNumbers,
): DegreeVerifyResult {
  const p = (payload && typeof payload === 'object' ? payload : {}) as DegreeSharePayload;
  const rendered: DegreeRenderedNumbers | undefined =
    optionsOrRendered && typeof optionsOrRendered === 'object'
      ? ('rendered' in optionsOrRendered
          ? (optionsOrRendered as DegreeVerifyOptions).rendered
          : (optionsOrRendered as DegreeRenderedNumbers))
      : undefined;

  const hasInnerSum = p.sum !== undefined && p.sum !== null;
  const hasOuterSum = outerSum !== undefined && outerSum !== null;
  const hasSig = p.sig !== undefined && p.sig !== null;

  const expectedSum = computeDegreeSum(p);
  let expectedSig = '';
  try {
    expectedSig = computeDegreeSig(p);
  } catch {
    expectedSig = '';
  }

  const innerParsed = hasInnerSum ? parseSumString(p.sum) : null;
  const outerParsed = hasOuterSum ? parseSumString(outerSum) : null;
  const linkParsed = hasOuterSum ? outerParsed : innerParsed;

  const numPayload: Record<'read' | 'article' | 'sql' | 'eggs', number> = {
    read: typeof p.read === 'number' && Number.isFinite(p.read) ? p.read : NaN,
    article: typeof p.article === 'number' && Number.isFinite(p.article) ? p.article : NaN,
    sql: typeof p.sql === 'number' && Number.isFinite(p.sql) ? p.sql : NaN,
    eggs: Array.isArray(p.eggs) ? p.eggs.length : NaN,
  };

  const numericDefs: Array<{ key: 'read' | 'article' | 'sql' | 'eggs'; label: string }> = [
    { key: 'read', label: '已读数' },
    { key: 'article', label: '长文数' },
    { key: 'sql', label: 'SQL 数' },
    { key: 'eggs', label: '彩蛋数' },
  ];

  const items: DegreeCheckItem[] = [];

  for (const def of numericDefs) {
    const f = def.key;
    const payloadNum = numPayload[f];
    const rawCert = rendered && rendered[f] !== undefined ? String(rendered[f]) : String(payloadNum);
    const certClean = rawCert.trim();
    const certParsed = /^\d+$/.test(certClean) ? Number(certClean) : NaN;
    const certOk = Number.isInteger(certParsed) && certParsed === payloadNum;

    const innerFieldOk = !hasInnerSum
      || (innerParsed !== null && innerParsed.canonical && innerParsed[f] === payloadNum);
    const outerFieldOk = !hasOuterSum
      || (outerParsed !== null && outerParsed.canonical && outerParsed[f] === payloadNum);

    const ok = certOk && innerFieldOk && outerFieldOk;

    let linkValue: string;
    if (!hasInnerSum && !hasOuterSum) {
      linkValue = '未附摘要';
    } else if (linkParsed) {
      linkValue = String(linkParsed[f]);
    } else {
      linkValue = '格式不符';
    }

    let note: string | undefined;
    if (!ok) {
      if (!certOk) {
        note = '纸面上显示的数字与链接解码出的载荷不一致。';
      } else if (hasInnerSum && !innerParsed) {
        note = `链接里的 sum 摘要无法解析（当前为「${previewText(p.sum)}」）。`;
      } else if (hasInnerSum && innerParsed && !innerParsed.canonical) {
        note = '链接内 sum 摘要格式不规范（可能多加了前导零）。';
      } else if (hasOuterSum && (!outerParsed || !outerParsed.canonical)) {
        note = `网址外层 s 参数不是合法摘要（当前为「${previewText(outerSum)}」）。`;
      } else if (hasInnerSum && hasOuterSum && innerParsed && outerParsed && innerParsed[f] !== outerParsed[f]) {
        note = `内层 sum 写的是 ${innerParsed[f]}，外层 s 写的是 ${outerParsed[f]}，两处摘要互相打架。`;
      } else {
        note = `纸面数字 ${certClean} 与链接摘要里的 ${linkValue} 对不上。`;
      }
    } else if (!hasInnerSum && !hasOuterSum) {
      note = '旧版裸链接未附摘要，此项仅确认纸面与链接载荷一致。';
    }

    items.push({
      key: f,
      label: def.label,
      certValue: certClean || rawCert,
      linkValue,
      ...(linkParsed ? { expectedValue: String(linkParsed[f]) } : {}),
      ok,
      ...(note ? { note } : {}),
    });
  }

  // 第 5 项：校验印（或旧版冗余摘要核对说明）
  if (hasSig) {
    const sigStr = String(p.sig);
    const sealOk = expectedSig !== '' && sigStr === expectedSig;
    items.push({
      key: 'seal',
      label: '链接校验印',
      certValue: expectedSig,
      linkValue: sigStr,
      expectedValue: expectedSig,
      ok: sealOk,
      note: sealOk
        ? '重算校验印与链接 sig 一致，落款、日期、路径与数字均未被改动。'
        : '重算校验印与链接 sig 不符：落款、日期、路径、彩蛋或摘要可能被人改动过。',
    });
  } else if (hasInnerSum || hasOuterSum) {
    const numericAllOk = items.slice(0, 4).every((it) => it.ok);
    const shownSum = hasOuterSum ? String(outerSum) : String(p.sum);
    items.push({
      key: 'seal',
      label: '链接校验印',
      certValue: expectedSum,
      linkValue: shownSum,
      expectedValue: expectedSum,
      ok: numericAllOk,
      note: numericAllOk
        ? '旧版无防伪印，已核对冗余摘要'
        : '旧版无防伪印，且冗余摘要核对未通过。',
    });
  } else {
    items.push({
      key: 'seal',
      label: '链接校验印',
      certValue: '未附',
      linkValue: '未附',
      ok: true,
      note: '旧版 v1 链接没有 sum 与 sig 校验字段，只确认证书内容结构完整可读。',
    });
  }

  const allOk = items.every((it) => it.ok);
  if (!allOk) {
    return {
      status: 'mismatch',
      stampText: '这张证被水泡过',
      items,
      summaryLine: '这张证被水泡过 · 链接里的数字和摘要被人改动过，不要当真',
    };
  }

  if (hasSig || hasInnerSum || hasOuterSum) {
    return {
      status: 'sealed',
      stampText: '与链接一致',
      items,
      summaryLine: '与链接一致 · 可以收好这张纸',
    };
  }

  return {
    status: 'legacy',
    stampText: '旧版证书 · 无校验印',
    items,
    summaryLine: '旧版证书 · 没有附校验摘要',
  };
}

/** 手拆 query，不用 URLSearchParams 把 '+' 静默转成空格（base64url 不含 '+'，混入 '+' 必须暴露为非法）。 */
function getQueryParam(queryWithoutQ: string, key: string): string | undefined {
  const cleanQuery = queryWithoutQ.split('#')[0] ?? '';
  for (const part of cleanQuery.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const rawKey = eq === -1 ? part : part.slice(0, eq);
    let decodedKey = rawKey;
    try {
      decodedKey = decodeURIComponent(rawKey);
    } catch {
      decodedKey = rawKey;
    }
    if (decodedKey === key) {
      const rawVal = eq === -1 ? '' : part.slice(eq + 1);
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return undefined;
}

/**
 * 解析用户粘贴的三种格式：
 *   ① 完整 URL：https://.../academy/?degree=xxx&s=yyy（也兼容直接粘贴 /verify/?link=... 链接）
 *   ② 查询串：?degree=xxx&s=yyy 或 degree=xxx&s=yyy，或站内路径 /academy/?degree=xxx&s=yyy
 *   ③ 光秃秃的 base64url degree 编码串（^[A-Za-z0-9_-]+$）
 * 只负责取出 degreeParam 与 outerSum 并做基础形状检查；base64 与字段深校验由 decodeDegree 完成。
 */
export function parseDegreeInput(input: string, depth = 0): ParseDegreeInputResult {
  if (typeof input !== 'string') {
    return { error: '请粘贴毕业证链接或 degree 编码串。' };
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return { error: '输入是空的，请先粘贴一张毕业证的链接。' };
  }

  const finish = (degreeParam: string | undefined, outerSum: string | undefined, linkParam?: string): ParseDegreeInputResult => {
    if (degreeParam === undefined && linkParam !== undefined && depth < 2) {
      return parseDegreeInput(linkParam, depth + 1);
    }
    if (degreeParam === undefined || degreeParam === '') {
      return { error: '这条链接里没找到 degree 参数，或 degree 参数是空的。请确认复制的是毕业证链接。' };
    }
    if (/\s/.test(degreeParam)) {
      return { error: 'degree 编码里混进了空格或换行，链接可能被折断过，请重新完整复制。' };
    }
    if (degreeParam.length > DEGREE_MAX_DECODE_LENGTH) {
      return { error: 'degree 编码长度超过上限，不像一张正常的毕业证链接。' };
    }
    if (!/^[A-Za-z0-9_-]+$/.test(degreeParam)) {
      return { error: 'degree 编码格式不对：base64url 只包含字母、数字、-、_，不能含 +、/、= 或空格。' };
    }
    return {
      degreeParam,
      ...(outerSum !== undefined ? { outerSum } : {}),
    };
  };

  // ① 完整 http(s) URL
  if (/^https?:\/\//i.test(trimmed)) {
    let u: URL;
    try {
      u = new URL(trimmed);
    } catch {
      return { error: '这条网址本身格式不完整，请检查是否少复制了后半截。' };
    }
    const qs = u.search.replace(/^\?/, '');
    return finish(getQueryParam(qs, DEGREE_PARAM), getQueryParam(qs, DEGREE_SUM_PARAM), getQueryParam(qs, 'link'));
  }

  // ② 查询串或站内路径（带 ?）
  if (trimmed.startsWith('?')) {
    const qs = trimmed.slice(1);
    return finish(getQueryParam(qs, DEGREE_PARAM), getQueryParam(qs, DEGREE_SUM_PARAM), getQueryParam(qs, 'link'));
  }
  if (trimmed.includes('?')) {
    const qIdx = trimmed.indexOf('?');
    const qs = trimmed.slice(qIdx + 1);
    return finish(getQueryParam(qs, DEGREE_PARAM), getQueryParam(qs, DEGREE_SUM_PARAM), getQueryParam(qs, 'link'));
  }
  if (trimmed.startsWith('degree=') || trimmed.includes('&degree=')) {
    return finish(getQueryParam(trimmed, DEGREE_PARAM), getQueryParam(trimmed, DEGREE_SUM_PARAM), getQueryParam(trimmed, 'link'));
  }

  // ③ 裸 base64url 编码串（明确拒绝任何空白或非法字符混入）
  if (/^[A-Za-z0-9_-]+$/.test(trimmed)) {
    return finish(trimmed, undefined);
  }

  if (/\s/.test(trimmed) && /^[A-Za-z0-9_\-\s]+$/.test(trimmed)) {
    return { error: '这段编码里含有空格或换行，请去掉空格后再试。' };
  }

  return {
    error: '看不出这是毕业证链接还是 degree 编码串。请粘贴完整链接（含 ?degree=）或直接粘贴编码本身。',
  };
}

/** 供 academy / verify 拼一个回学院接收者视图的链接（保留原始 degree 与外层 s，不洗白被篡改内容）。 */
export function buildAcademyDegreeHref(degreeParam: string, outerSum?: string): string {
  const u = new URL('https://placeholder.local/academy/');
  u.searchParams.set(DEGREE_PARAM, degreeParam);
  if (outerSum !== undefined) u.searchParams.set(DEGREE_SUM_PARAM, outerSum);
  return `/academy/${u.search}`;
}

/** 供 academy / verify 拼 /verify/?degree=...&s=... 直达链接。 */
export function buildVerifyHref(degreeParam: string, outerSum?: string): string {
  const u = new URL('https://placeholder.local/verify/');
  u.searchParams.set(DEGREE_PARAM, degreeParam);
  if (outerSum !== undefined) u.searchParams.set(DEGREE_SUM_PARAM, outerSum);
  return `/verify/${u.search}`;
}

/**
 * 两页共用的「证书上的数字对得上吗」DOM 面板：全部用 createElement + textContent，
 * 不拼 innerHTML；文字与符号双编码（✓ 对得上 / ! 对不上），印章文字与 verifyDegree.stampText 完全一致。
 */
export function renderDegreeVerifyPanel(
  container: HTMLElement,
  result: DegreeVerifyResult,
  extra?: { verifyHref?: string },
): void {
  const doc = container.ownerDocument;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const panel = el('section', `degree-verify-panel degree-verify-panel-${result.status}`);
  panel.dataset.verifyStatus = result.status;
  panel.setAttribute('aria-label', '证书上的数字对得上吗');

  const head = el('div', 'degree-verify-head');
  head.append(
    el('p', 'degree-verify-eyebrow', 'LINK CHECK / SEAL & SUM'),
    el('h3', 'degree-verify-title', '证书上的数字对得上吗'),
    el('p', 'degree-verify-sub', '纯靠链接里的摘要与校验印核对，不需要账号。'),
  );

  const stampZone = el('div', 'degree-verify-stamp-zone');
  const stampClass = result.status === 'mismatch'
    ? 'degree-stamp degree-stamp-mismatch'
    : result.status === 'legacy'
      ? 'degree-stamp degree-stamp-legacy'
      : 'degree-stamp degree-stamp-sealed';
  const stamp = el('div', stampClass);
  stamp.dataset.stampText = result.stampText;
  stamp.append(el('span', 'degree-stamp-text', result.stampText));
  stampZone.append(stamp);

  const list = el('ul', 'degree-verify-list');
  for (const item of result.items) {
    const li = el('li', `degree-verify-item ${item.ok ? 'degree-verify-item-ok' : 'degree-verify-item-bad'}`);
    li.dataset.checkKey = item.key;
    li.dataset.ok = item.ok ? 'true' : 'false';

    const top = el('div', 'degree-verify-item-top');
    top.append(
      el('span', 'degree-verify-item-label', item.label),
      el('span', 'degree-verify-item-verdict', `${item.ok ? '✓' : '!'} ${item.ok ? '对得上' : '对不上'}`),
    );

    const vals = el('div', 'degree-verify-item-vals');
    const certBox = el('span', 'degree-verify-val');
    certBox.append(el('span', 'degree-verify-val-k', '证书上'), el('span', 'degree-verify-val-v degree-verify-cert-val', item.certValue));
    const linkBox = el('span', 'degree-verify-val');
    linkBox.append(el('span', 'degree-verify-val-k', '链接摘要'), el('span', 'degree-verify-val-v degree-verify-link-val', item.linkValue));
    vals.append(certBox, linkBox);

    li.append(top, vals);
    if (item.note) li.append(el('p', 'degree-verify-item-note', item.note));
    list.append(li);
  }

  const summaryClass = result.status === 'mismatch'
    ? 'degree-verify-summary degree-verify-summary-mismatch'
    : result.status === 'legacy'
      ? 'degree-verify-summary degree-verify-summary-legacy'
      : 'degree-verify-summary degree-verify-summary-sealed';
  const summary = el('p', summaryClass, result.summaryLine);
  summary.setAttribute('role', 'status');

  const foot = el('p', 'degree-verify-foot', '这是对链接自身摘要与校验印的完整性核对，能抓出手改参数与拼错，不等同于账号密码学签名。');

  panel.append(head, stampZone, list, summary, foot);
  if (extra?.verifyHref) {
    const more = el('a', 'degree-verify-more', '在证书校验页打开这张证 →');
    more.href = extra.verifyHref;
    panel.append(more);
  }

  container.replaceChildren(panel);
}

/** 左栏底部共用说明小注：解释为什么改链接会被抓出来，并如实说明纯链接校验定位。 */
export function createDegreeVerifyHowNote(doc: Document): HTMLDivElement {
  const box = doc.createElement('div');
  box.className = 'degree-verify-how';
  const title = doc.createElement('p');
  title.className = 'degree-verify-how-title';
  title.textContent = '为什么改链接会被抓出来？';
  box.append(title);

  const list = doc.createElement('ul');
  list.className = 'degree-verify-how-list';
  const rows: Array<[string, string]> = [
    ['01 / 纸面', '证书上的数字直接画自 base64 载荷。'],
    ['02 / 双摘要', 'JSON 内的 sum 与网址外层 s 是两处独立摘要，只改一处就会互相打架。'],
    ['03 / 校验印', 'sig 把落款、日期、路径与数字摘要一起封住；只改名字不重新盖印也会露馅。'],
  ];
  for (const [k, v] of rows) {
    const li = doc.createElement('li');
    const kEl = doc.createElement('span');
    kEl.className = 'degree-verify-how-k';
    kEl.textContent = k;
    const vEl = doc.createElement('span');
    vEl.textContent = v;
    li.append(kEl, vEl);
    list.append(li);
  }
  box.append(list);
  return box;
}

// 保持 cleanDegreeName 在本模块被 tree-shaking 前仍可经度引用（避免未使用导入告警且方便外部从 verify 模块取用）
export { cleanDegreeName };
