// src/lib/degree-share.ts
// 「湖心学院 · 毕业证」分享链接编解码纯函数：把一张毕业证的摘要塞进 ?degree= 查询参数，不需要服务器。
// 新编码自带冗余数字摘要 sum（JSON 内）与外层 s 查询参数、以及 16 位校验印 sig（双 seed FNV-1a）。
// 校验定位：纯靠链接自身的冗余摘要与校验印核对，防手改参数、改坏 base64 内容、转发拼错链接；
// 不是账号密码学签名。旧版只有 v1 核心字段、没有 sum/sig 的链接仍可正常解码。
// 安全边界：
//   - UTF-8 JSON -> base64url（只含 [A-Za-z0-9_-]，不含 + / =）。
//   - 编码侧清洗字段并夹在合法范围；解码侧严格校验长度（<=2400）、base64url 正则与规范填充、
//     UTF-8 fatal 解码、JSON 结构、v === 1、整数范围（read 0..110 / article 0..19 / sql 0..15）、
//     date（YYYY-MM-DD 真实日历日），非法项拒绝或按白名单清洗，任何输入都不抛异常。
//   - sum / sig 字段值若被手改坏（乱码、错值）不在解码层拒绝，原样交给 degree-verify 核对并盖「这张证被水泡过」。
//   - 本模块绝不读写 localStorage / DOM；渲染方用 textContent，SVG 用 XML 转义。

import { EASTER_EGGS, isEggId } from './easter-eggs';

export const DEGREE_PARAM = 'degree';
export const DEGREE_SUM_PARAM = 's';
export const DEGREE_SUM_RE = /^R(\d{1,3})-A(\d{1,3})-S(\d{1,3})-E(\d{1,2})$/;
export const DEGREE_SIG_RE = /^[0-9a-f]{16}$/;
export const DEGREE_MAX_NAME = 16;
export const DEGREE_MAX_ENCODE_LENGTH = 2200;
export const DEGREE_MAX_DECODE_LENGTH = 2400;
export const DEGREE_READ_MAX = 110;
export const DEGREE_ARTICLE_MAX = 19;
export const DEGREE_SQL_MAX = 15;

export type DegreePath = 'read' | 'essay-sql' | 'both';

export interface DegreeSharePayload {
  v: 1;
  /** 落款签名（1–16 字，不含控制字符；缺省或空时由展示方回退为「湖之读者」）。 */
  name?: string;
  read: number;
  article: number;
  sql: number;
  eggs: string[];
  /** 签发日期 YYYY-MM-DD（Asia/Shanghai 口径由调用方给定）。 */
  date: string;
  /** 达成路径：'read' 已读过半 / 'essay-sql' 长文全读+SQL 过半 / 'both' 两者都达成。 */
  path?: string;
  /** 冗余数字摘要（形如 R55-A19-S0-E3）。旧链接可能没有；被改动时由 verify 层判为不一致。 */
  sum?: string;
  /** 16 位小写十六进制校验印（两个不同 seed 的 FNV-1a 32 位拼接）。旧链接可能没有。 */
  sig?: string;
}

export type DecodeDegreeResult =
  | { ok: true; payload: DegreeSharePayload }
  | { ok: false; error: string };

const VALID_PATHS = new Set<string>(['read', 'essay-sql', 'both']);
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 去掉控制字符、零宽与双向控制符、孤立代理项，并把连续空白收敛为一个空格。 */
function stripUnsafeText(text: string): string {
  const withoutControl = text
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
    .replace(/\s+/g, ' ');
  let out = '';
  for (const ch of Array.from(withoutControl)) {
    const cp = ch.codePointAt(0) ?? 0;
    // 孤立 UTF-16 代理项不是合法 Unicode 标量，剔除以免编码出替换符。
    if (cp >= 0xd800 && cp <= 0xdfff) continue;
    out += ch;
  }
  return out.trim();
}

/** 落款清洗：去控制字符、压缩空白、按 Unicode 码点截断到 1–16 字；结果可能为空串（调用方省略 name）。 */
export function cleanDegreeName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return Array.from(stripUnsafeText(raw)).slice(0, DEGREE_MAX_NAME).join('').trim();
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** YYYY-MM-DD 严格校验：正则 + 真实日历日（拒绝 2026-02-30、13 月、00 日、0000 年等）。 */
export function isValidDegreeDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (!Number.isInteger(year) || year < 1 || year > 9999) return false;
  if (!Number.isInteger(month) || month < 1 || month > 12) return false;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return Number.isInteger(day) && day >= 1 && day <= daysInMonth;
}

/** 本机当前日期（Asia/Shanghai），YYYY-MM-DD。 */
export function degreeToday(now: Date = new Date()): string {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    if (isValidDegreeDate(formatted)) return formatted;
  } catch {
    // 落到 UTC 日期兜底
  }
  return now.toISOString().slice(0, 10);
}

function clampInt(value: unknown, min: number, max: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function isIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= min && value <= max;
}

/** 彩蛋 id 白名单过滤 + 去重，按 EASTER_EGGS 的固定顺序输出，最多 12 项。 */
export function cleanDegreeEggs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (isEggId(item)) seen.add(item);
  }
  return EASTER_EGGS.filter((egg) => seen.has(egg.id)).map((egg) => egg.id);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const CHUNK = 8192;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): Uint8Array | null {
  if (!BASE64URL_RE.test(encoded)) return null;
  // 规范 base64 的余数不可能为 1。
  if (encoded.length % 4 === 1) return null;
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (encoded.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    // 拒绝非规范尾部位（保证 canonical round-trip）。
    if (toBase64Url(bytes) !== encoded) return null;
    return bytes;
  } catch {
    return null;
  }
}

/** 紧凑数字摘要：R=已读、A=长文、S=SQL、E=彩蛋数，固定大写无前导零格式。 */
export function computeDegreeSum(p: DegreeSharePayload): string {
  const eggCount = Array.isArray(p?.eggs) ? p.eggs.length : 0;
  return `R${p?.read}-A${p?.article}-S${p?.sql}-E${eggCount}`;
}

function fnv1a32(bytes: Uint8Array, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * 校验印：对规范化字段串（含重算出的规范 sum，故同时覆盖 name/date/path 等落款信息）做
 * 两个不同 seed 的 FNV-1a 32 位 hash，各取 8 位小写 hex 拼成 16 位。纯 JS 同步，Node 与浏览器结果一致。
 */
export function computeDegreeSig(p: DegreeSharePayload): string {
  const eggs = Array.isArray(p?.eggs) ? p.eggs.slice().sort().join(',') : '';
  const canonical = [
    'v=1',
    `name=${cleanDegreeName(p?.name)}`,
    `read=${p?.read}`,
    `article=${p?.article}`,
    `sql=${p?.sql}`,
    `eggs=${eggs}`,
    `date=${p?.date}`,
    `path=${typeof p?.path === 'string' ? p.path : ''}`,
    `sum=${computeDegreeSum(p)}`,
  ].join('|');
  const bytes = new TextEncoder().encode(canonical);
  const a = fnv1a32(bytes, 0x811c9dc5);
  const b = fnv1a32(bytes, 0x9e3779b9);
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/**
 * 把毕业证摘要编码为 base64url 字符串。
 * 编码前做字段清洗：name 1–16 字去控制字符（清洗后为空则省略）、数字取整夹在合法范围、
 * eggs 过滤 EASTER_EGGS 合法 id 并去重、date 非合法 YYYY-MM-DD 时回退为今天（Asia/Shanghai）、
 * path 只保留白名单值，并自动写入匹配的 sum 与重算的 sig（即使调用者传了旧 sig 也重算）；编码总长上限 2200。
 */
export function encodeDegree(p: DegreeSharePayload): string {
  const input = (p ?? {}) as Partial<DegreeSharePayload>;
  const name = cleanDegreeName(input.name);
  const clean: DegreeSharePayload = {
    v: 1,
    ...(name ? { name } : {}),
    read: clampInt(input.read, 0, DEGREE_READ_MAX),
    article: clampInt(input.article, 0, DEGREE_ARTICLE_MAX),
    sql: clampInt(input.sql, 0, DEGREE_SQL_MAX),
    eggs: cleanDegreeEggs(input.eggs),
    date: isValidDegreeDate(input.date) ? input.date : degreeToday(),
  };
  if (typeof input.path === 'string' && VALID_PATHS.has(input.path)) {
    clean.path = input.path;
  }
  clean.sum = computeDegreeSum(clean);
  clean.sig = computeDegreeSig(clean);
  const json = JSON.stringify(clean);
  const encoded = toBase64Url(new TextEncoder().encode(json));
  if (encoded.length > DEGREE_MAX_ENCODE_LENGTH) {
    throw new RangeError('毕业证链接超出编码长度上限');
  }
  return encoded;
}

/**
 * 生成带 degree 与外层冗余摘要 s 两个参数的分享 URL。
 * 会先清掉基准 URL 上旧的 degree / s，避免拼出重复参数。支持绝对 URL 或以 / 开头的站内路径。
 */
export function buildDegreeShareUrl(baseUrlWithoutQuery: string, payload: DegreeSharePayload): string {
  const rawBase = String(baseUrlWithoutQuery || '').trim();
  let url: URL;
  try {
    url = new URL(rawBase);
  } catch {
    const fallbackOrigin =
      typeof window !== 'undefined' && window.location && window.location.origin
        ? window.location.origin
        : 'https://weathercore.cc.cd';
    url = new URL(rawBase || '/academy/', fallbackOrigin);
  }
  url.searchParams.delete(DEGREE_PARAM);
  url.searchParams.delete(DEGREE_SUM_PARAM);
  url.searchParams.set(DEGREE_PARAM, encodeDegree(payload));
  url.searchParams.set(DEGREE_SUM_PARAM, computeDegreeSum(payload));
  return url.href;
}

/**
 * 解码 ?degree= 参数。严格校验长度（<=2400）、base64url 正则与规范形式、UTF-8、JSON、v===1、
 * 数字整数范围（0..110 / 0..19 / 0..15，负数、NaN、Infinity、小数、字符串数字一律拒绝）、
 * date YYYY-MM-DD 真实日期；eggs 按白名单清洗去重，name 去控制字符并截断到 16 字。
 * 旧版没有 sum/sig 的链接照常解码成功（payload 不带这两键）。新字段若存在但值被改坏，也返回 ok:true
 * 并把原值带出，交由 degree-verify 盖「这张证被水泡过」。
 * 绝不抛出异常。
 */
export function decodeDegree(raw: unknown): DecodeDegreeResult {
  try {
    if (typeof raw !== 'string' || raw.length === 0) {
      return { ok: false, error: '毕业证链接是空的。' };
    }
    if (raw.length > DEGREE_MAX_DECODE_LENGTH) {
      return { ok: false, error: '毕业证链接太长了。' };
    }
    const bytes = fromBase64Url(raw);
    if (!bytes || bytes.length === 0 || bytes.length > 1800) {
      return { ok: false, error: '这张毕业证的链接编码不完整。' };
    }

    let jsonText = '';
    try {
      jsonText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return { ok: false, error: '这张毕业证的文字编码损坏。' };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return { ok: false, error: '这张毕业证的内容格式损坏。' };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: '这张毕业证的内容不是有效对象。' };
    }
    const obj = parsed as Record<string, unknown>;
    if (obj.v !== 1) {
      return { ok: false, error: '这张毕业证的版本号无法识别。' };
    }
    if (!isIntInRange(obj.read, 0, DEGREE_READ_MAX)) {
      return { ok: false, error: '毕业证上的已读数不在合法范围。' };
    }
    if (!isIntInRange(obj.article, 0, DEGREE_ARTICLE_MAX)) {
      return { ok: false, error: '毕业证上的长文数不在合法范围。' };
    }
    if (!isIntInRange(obj.sql, 0, DEGREE_SQL_MAX)) {
      return { ok: false, error: '毕业证上的 SQL 数不在合法范围。' };
    }
    if (!isValidDegreeDate(obj.date)) {
      return { ok: false, error: '毕业证上的签发日期格式不对。' };
    }
    if (!Array.isArray(obj.eggs)) {
      return { ok: false, error: '毕业证上的彩蛋名单格式不对。' };
    }

    const clean: DegreeSharePayload = {
      v: 1,
      read: obj.read,
      article: obj.article,
      sql: obj.sql,
      eggs: cleanDegreeEggs(obj.eggs),
      date: obj.date,
    };

    if (obj.name !== undefined) {
      if (typeof obj.name !== 'string') {
        return { ok: false, error: '毕业证上的落款格式不对。' };
      }
      const name = cleanDegreeName(obj.name);
      if (name) clean.name = name;
    }

    if (obj.path !== undefined) {
      if (typeof obj.path !== 'string' || !VALID_PATHS.has(obj.path)) {
        return { ok: false, error: '毕业证上的达成路径无法识别。' };
      }
      clean.path = obj.path;
    }

    if (obj.sum !== undefined) {
      clean.sum = typeof obj.sum === 'string' ? obj.sum : String(obj.sum);
    }
    if (obj.sig !== undefined) {
      clean.sig = typeof obj.sig === 'string' ? obj.sig : String(obj.sig);
    }

    return { ok: true, payload: clean };
  } catch {
    return { ok: false, error: '这张毕业证的链接无法识别。' };
  }
}
