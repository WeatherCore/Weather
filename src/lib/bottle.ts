// src/lib/bottle.ts
// 「一句话的漂流瓶」链接编解码：整段旅程都塞进 URL 查询参数，不需要服务器。
// 安全边界：只接 base64url 编码的 JSON；限制句数（12 句）、单句长度（2–80 字）、编码长度（≤3600），
// 拒绝控制字符与前后空白异常；渲染方一律用 textContent，绝不 innerHTML。

export const BOTTLE_PARAM = 'p';
export const BOTTLE_MAX_CHAIN = 12;
export const BOTTLE_MAX_LINE = 80;
export const BOTTLE_MIN_LINE = 2;
export const BOTTLE_MAX_ENCODED = 3600;

export interface BottlePayload {
  v: 1;
  /** 可选：湖塞进瓶里的那句文章结尾来自哪篇长文（slug），用来在瓶口标注出处。 */
  seedSlug?: string;
  /** 依次漂流的话：第一句是开始的一句，后面是每个人续的一句。 */
  lines: string[];
}

function stripUnsafeChars(text: string): string {
  // 去掉不可见控制字符（保留正常标点、空格与中文），避免隐形字符撑爆链接或造成误导。
  return text.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\ufeff]/g, '').replace(/\s+/g, ' ').trim();
}

export function cleanBottleLine(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return stripUnsafeChars(raw).slice(0, BOTTLE_MAX_LINE + 20).trim();
}

export function validateBottleLine(raw: string): { ok: true; line: string } | { ok: false; error: string } {
  const line = stripUnsafeChars(raw);
  if (!line) return { ok: false, error: '先写一句再放进瓶子。' };
  if (Array.from(line).length < BOTTLE_MIN_LINE) return { ok: false, error: '这句话太短了，再写两个字吧。' };
  if (Array.from(line).length > BOTTLE_MAX_LINE) return { ok: false, error: `一句就好，最多 ${BOTTLE_MAX_LINE} 个字（现在 ${Array.from(line).length} 字）。` };
  return { ok: true, line };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (encoded.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export function encodeBottle(payload: BottlePayload): string {
  const lines = payload.lines.map((l) => stripUnsafeChars(l));
  const clean: BottlePayload = { v: 1, lines };
  if (payload.seedSlug && /^[a-z0-9-]{1,80}$/.test(payload.seedSlug)) clean.seedSlug = payload.seedSlug;
  return toBase64Url(new TextEncoder().encode(JSON.stringify(clean)));
}

export function decodeBottle(encoded: string | null | undefined): { ok: true; payload: BottlePayload } | { ok: false; error: string } {
  if (!encoded) return { ok: false, error: '' };
  if (encoded.length > BOTTLE_MAX_ENCODED) return { ok: false, error: '这个瓶子漂得太久，内容已经超出了湖能接住的范围。' };
  const bytes = fromBase64Url(encoded);
  if (!bytes || bytes.length > 8000) return { ok: false, error: '这只瓶子裂了（链接编码不完整）。可以往湖里重新放一只新的。' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, error: '这只瓶子里的字迹认不出来（不是有效的 JSON）。' };
  }
  if (!parsed || typeof parsed !== 'object' || (parsed as { v?: unknown }).v !== 1) {
    return { ok: false, error: '这只瓶子的版本号认不出来。' };
  }
  const rawLines = (parsed as { lines?: unknown }).lines;
  if (!Array.isArray(rawLines) || rawLines.length === 0) return { ok: false, error: '这只瓶子里还没有装话。' };
  if (rawLines.length > BOTTLE_MAX_CHAIN) return { ok: false, error: `一只瓶子最多装 ${BOTTLE_MAX_CHAIN} 句，已经装不下了。` };
  const lines: string[] = [];
  for (const item of rawLines) {
    const check = validateBottleLine(typeof item === 'string' ? item : '');
    if (!check.ok) return { ok: false, error: `瓶子里有一句不合规：${check.error}` };
    lines.push(check.line);
  }
  const rawSeed = (parsed as { seedSlug?: unknown }).seedSlug;
  const seedSlug = typeof rawSeed === 'string' && /^[a-z0-9-]{1,80}$/.test(rawSeed) ? rawSeed : undefined;
  return { ok: true, payload: { v: 1, lines, ...(seedSlug ? { seedSlug } : {}) } };
}

export function appendBottleLine(
  payload: BottlePayload,
  line: string,
): { ok: true; payload: BottlePayload } | { ok: false; error: string } {
  if (payload.lines.length >= BOTTLE_MAX_CHAIN) {
    return { ok: false, error: `这只瓶子已经装了 ${BOTTLE_MAX_CHAIN} 句，到岸了。可以把整段复制下来，另起一只新瓶子。` };
  }
  const check = validateBottleLine(line);
  if (!check.ok) return { ok: false, error: check.error };
  return { ok: true, payload: { ...payload, lines: [...payload.lines, check.line] } };
}
