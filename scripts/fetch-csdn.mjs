#!/usr/bin/env node
// scripts/fetch-csdn.mjs
// 同步 CSDN 账号 2401_87001231 的公开文章：
//   - 从用户主页的 __INITIAL_STATE__ 读取 19 篇元数据（标题/摘要/日期/阅读/点赞/评论/收藏）
//   - 用主页下发的 cookie 抓三个专栏页，确定每篇文章的专栏归属
//   - 通过已部署的 csdn-to-pdf Worker（/api/extract）抓正文；正文图片下载到 public/csdn/<id>/
//   - 每项数据都有缓存兜底；任何网络失败都不影响构建退出码
// 用法：
//   node scripts/fetch-csdn.mjs            # 增量：列表刷新；正文只抓新增或 updateTime 变化的
//   node scripts/fetch-csdn.mjs --force    # 强制重抓全部正文与图片
//   node scripts/fetch-csdn.mjs --normalize-only  # 不联网：按 sql-practice 题号口径对账已有缓存标题
// 缓存：src/data/csdn.json；图片：public/csdn/<文章id>/

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_PATH = path.join(ROOT, 'src', 'data', 'csdn.json');
const IMAGE_ROOT = path.join(ROOT, 'public', 'csdn');
const USER = '2401_87001231';
const PROFILE_URL = `https://blog.csdn.net/${USER}?type=blog`;
const PROFILE_BASE = `https://blog.csdn.net/${USER}`;
const WORKER_BASE = (process.env.CSDN_WORKER_BASE || 'https://csdn-to-pdf.cc.cd').replace(/\/$/, '');
const SQL_PRACTICE_PATH = path.join(ROOT, 'src', 'data', 'sql-practice.ts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FORCE = process.argv.includes('--force');
const NORMALIZE_ONLY = process.argv.includes('--normalize-only');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 标题对账口径：sql-practice.ts 是站内题号与题名的唯一真源。
// 个别 CSDN 文章标题与正文/站内练习映射不一致（例如 162880222 标题写 1661、正文和练习都是 176），
// 抓取/缓存加载后以 sql-practice 的 {slug, title} 校正“系列前缀-题号. 题名”里的题号与题名；
// 只改题号不一致的条目，其他标题原样保留；联网失败沿用旧缓存时也能在本地修复。
function loadSqlTitleIndex() {
  const byArticle = new Map();
  try {
    const src = fs.readFileSync(SQL_PRACTICE_PATH, 'utf8');
    const blocks = src.split(/\{\s*\n\s*slug:/).slice(1);
    for (const block of blocks) {
      const head = block.slice(0, 900);
      const slug = head.match(/^\s*'([^']+)'/)?.[1];
      const articleId = head.match(/articleId:\s*'([^']+)'/)?.[1];
      const title = head.match(/title:\s*'([^']*)'/)?.[1];
      if (slug && articleId && title) byArticle.set(articleId, { slug, title });
    }
  } catch (e) {
    console.warn('[csdn] 读取 sql-practice 题号口径失败，标题不做对账：', e.message);
  }
  return byArticle;
}
const sqlTitleIndex = loadSqlTitleIndex();

function reconcileSqlTitle(articleId, title) {
  const ex = sqlTitleIndex.get(String(articleId || ''));
  if (!ex) return title;
  const raw = String(title || '');
  const m = raw.match(/^(.*?)(\d+)\.\s*(.+)$/);
  if (!m) return raw;
  if (m[2] === String(ex.slug)) return raw;
  const next = `${m[1]}${ex.title}`;
  console.log(`[csdn] 标题对账 ${articleId}「${raw}」→「${next}」（以 sql-practice 的 ${ex.slug} 为准）`);
  return next;
}

function reconcilePostTitles(posts) {
  let changed = 0;
  for (const [id, post] of Object.entries(posts || {})) {
    if (!post || typeof post.title !== 'string') continue;
    const next = reconcileSqlTitle(id, post.title);
    if (next !== post.title) {
      post.title = next;
      changed++;
    }
  }
  return changed;
}

// prebuild 里 GitHub 刷新可能耗时数分钟；CSDN 失败只记录日志，不能卡住构建。
process.on('uncaughtException', (e) => { console.error('[csdn] 未捕获异常：', e?.message || e); });
process.on('unhandledRejection', (e) => { console.error('[csdn] 未处理拒绝：', e?.message || e); });

const cookieJar = new Map();
function storeCookies(res) {
  const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  for (const raw of list) {
    const kv = raw.split(';')[0];
    const i = kv.indexOf('=');
    if (i > 0) cookieJar.set(kv.slice(0, i), kv.slice(i + 1));
  }
}
function cookieHeader() {
  return [...cookieJar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}
async function csdnFetch(url, { accept = 'text/html,application/xhtml+xml', referer = PROFILE_BASE, retries = 3 } = {}) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const headers = { 'User-Agent': UA, Accept: accept, 'Accept-Language': 'zh-CN,zh;q=0.9', Referer: referer };
      const cookie = cookieHeader();
      if (cookie) headers.Cookie = cookie;
      const res = await fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(30000) });
      storeCookies(res);
      const text = await res.text();
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      if (/安全验证|Security Verification/.test(text)) throw new Error('CSDN 安全验证');
      return text;
    } catch (e) {
      lastErr = e;
      if (attempt < retries) await sleep(1200 * attempt);
    }
  }
  throw lastErr;
}

function parseInitialState(html) {
  const m = html.match(/window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/);
  if (!m) throw new Error('主页里没有找到 __INITIAL_STATE__');
  return JSON.parse(m[1]);
}

function shanghaiDate(value) {
  if (!value) return '';
  const asNumber = typeof value === 'number' || /^\d+$/.test(String(value));
  const d = asNumber ? new Date(Number(value)) : new Date(String(value));
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}
function numeric(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
function articleId(url) {
  const m = String(url || '').match(/article\/details\/(\d+)/);
  return m ? m[1] : null;
}

function decodeAttr(s) {
  return String(s).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

async function fetchArticle(post) {
  const url = `${WORKER_BASE}/api/extract?url=${encodeURIComponent(post.url)}`;
  let lastErr;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Worker HTTP ${res.status}${text ? ` (${text.slice(0, 80)})` : ''}`);
      }
      const data = await res.json();
      if (!data || typeof data.html !== 'string' || !data.html.trim()) {
        throw new Error(data?.error || 'Worker 返回空正文');
      }
      return { title: data.title || post.title, html: data.html, truncated: !!data.truncated };
    } catch (e) {
      lastErr = e;
      if (attempt < 5) await sleep(1500 * attempt + Math.floor(Math.random() * 800));
    }
  }
  throw lastErr;
}

async function downloadImage(url) {
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Referer: 'https://blog.csdn.net/', Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8' },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentType = res.headers.get('content-type') || '';
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 32) throw new Error('图片过小');
      return { buf, contentType };
    } catch (e) {
      lastErr = e;
      if (attempt < 3) await sleep(1000 * attempt);
    }
  }
  throw lastErr;
}

function extFrom(url, contentType) {
  const clean = String(url).split('?')[0].toLowerCase();
  if (/\.svgz?$/.test(clean) || /image\/svg/.test(contentType)) return 'svg';
  if (/\.gif$/.test(clean) || /image\/gif/.test(contentType)) return 'gif';
  return 'webp';
}

async function saveLocalImage(id, url, index, img) {
  const ext = extFrom(url, img.contentType);
  const dest = path.join(IMAGE_ROOT, id, `${String(index).padStart(2, '0')}.${ext}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (ext === 'webp') {
    try {
      const out = await sharp(img.buf, { failOn: 'none' })
        .rotate()
        .resize({ width: 1600, withoutEnlargement: true })
        .webp({ quality: 80, effort: 4 })
        .toBuffer();
      fs.writeFileSync(dest, out);
      return `/csdn/${id}/${String(index).padStart(2, '0')}.webp`;
    } catch (e) {
      console.warn(`[csdn] 图片压缩失败，保留原图（${id}）：${e.message}`);
    }
  }
  let rawExt = ext;
  if (rawExt === 'webp') {
    const m = String(img.contentType).match(/image\/(png|jpe?g|webp)/i);
    rawExt = m ? (m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase()) : 'img';
  }
  const rawDest = path.join(IMAGE_ROOT, id, `${String(index).padStart(2, '0')}.${rawExt}`);
  fs.writeFileSync(rawDest, img.buf);
  return `/csdn/${id}/${String(index).padStart(2, '0')}.${rawExt}`;
}

/** 把正文里的远程图片改为本地路径；抓取失败的保留远程地址并加 no-referrer。返回 { html, localImages }。 */
async function localizeImages(id, html, previousImages = []) {
  const urls = [];
  const seen = new Set();
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const srcMatch = m[0].match(/\ssrc=(["'])([^"']+)\1/i);
    if (!srcMatch) continue;
    const raw = decodeAttr(srcMatch[2]).trim();
    if (!raw || /^data:/i.test(raw)) continue;
    let abs;
    try { abs = new URL(raw, PROFILE_BASE).href; } catch { continue; }
    if (!/^https?:/i.test(abs)) continue;
    if (!seen.has(abs)) { seen.add(abs); urls.push(abs); }
  }
  const map = new Map();
  const localImages = [];
  let cursor = 0;
  const queue = urls.slice();
  async function worker() {
    while (queue.length) {
      const url = queue.shift();
      const idx = ++cursor;
      try {
        const img = await downloadImage(url);
        const local = await saveLocalImage(id, url, idx, img);
        map.set(url, local);
        localImages.push(local);
      } catch (e) {
        console.warn(`[csdn] 图片失败，保留远程地址（${id}）：${e.message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  localImages.sort();
  let out = html.replace(/<img\b[^>]*>/gi, (tag) => {
    const srcMatch = tag.match(/(\ssrc=)(["'])([^"']+)\2/i);
    if (!srcMatch) return tag;
    const raw = decodeAttr(srcMatch[3]).trim();
    if (!raw || /^data:/i.test(raw)) return tag;
    let abs;
    try { abs = new URL(raw, PROFILE_BASE).href; } catch { return tag; }
    const local = map.get(abs);
    let t = local ? tag.replace(srcMatch[0], ` src="${local}"`) : tag;
    if (!/\sloading=/.test(t)) t = t.replace(/(\/?)>$/, ' loading="lazy" decoding="async"$1>');
    if (!local && !/\sreferrerpolicy=/.test(t)) t = t.replace(/(\/?)>$/, ' referrerpolicy="no-referrer"$1>');
    return t;
  });
  // 清理同一文章旧的、已不再被引用的本地图片
  const keep = new Set(localImages.map((p) => p.split('/').pop()));
  for (const old of previousImages || []) {
    const name = String(old).split('/').pop();
    if (!keep.has(name)) {
      try { fs.rmSync(path.join(IMAGE_ROOT, id, name), { force: true }); } catch {}
    }
  }
  return { html: out, localImages };
}

async function main() {
  fs.mkdirSync(IMAGE_ROOT, { recursive: true });
  let cache = { syncedAt: null, userId: USER, profileUrl: PROFILE_BASE, columns: [], posts: {} };
  if (fs.existsSync(CACHE_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
      if (parsed && typeof parsed === 'object') cache = { ...cache, ...parsed, posts: parsed.posts || {} };
    } catch (e) { console.warn('[csdn] 旧缓存解析失败，重新同步：', e.message); }
  }
  // 先对已有缓存做一次本地标题对账并落盘；即使随后网络失败，标题口径也不会继续错着。
  const initialTitleFixes = reconcilePostTitles(cache.posts);
  if (initialTitleFixes) fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2) + '\n', 'utf8');
  if (NORMALIZE_ONLY) {
    console.log(`[csdn] 仅对账模式：校正 ${initialTitleFixes} 篇标题${initialTitleFixes ? '，已写回缓存' : '（缓存无需写入）'}；未联网、未改动 syncedAt。`);
    return;
  }

  // 1) 主页 HTML + __INITIAL_STATE__
  let profileHtml;
  let state;
  try {
    profileHtml = await csdnFetch(PROFILE_URL);
    state = parseInitialState(profileHtml);
  } catch (e) {
    console.warn('[csdn] CSDN 主页抓取失败，沿用上次缓存：', e.message);
    return;
  }
  const base = state?.pageData?.data?.baseInfo;
  const lately = Array.isArray(base?.latelyList) ? base.latelyList : [];
  const columnModule = Array.isArray(base?.columnModule) ? base.columnModule : [];
  if (!lately.length) {
    console.warn('[csdn] 主页状态里没有文章列表，沿用上次缓存');
    return;
  }

  const columns = columnModule
    .filter((c) => c && c.id && c.title)
    .map((c) => ({
      id: String(c.id),
      title: String(c.title),
      url: c.url || `${PROFILE_BASE}/category_${c.id}.html`,
      declaredCount: c.sum == null ? null : Number(c.sum),
      updatedAt: shanghaiDate(c.updated_at),
    }));

  // 2) 专栏页 → 文章归属（专栏页同样受安全验证保护，Cookie 由主页下发）
  // 按专栏分别记录抓取结果：某个专栏失败时只回退该专栏，其余专栏的归属按本次结果更新。
  const membership = new Map();
  const columnOk = new Map();
  const membershipFailures = [];
  for (const c of columns) {
    try {
      const html = await csdnFetch(c.url, { referer: PROFILE_BASE });
      const listHtml = html.match(/<ul[^>]*class="[^"]*column_article_list[^"]*"[\s\S]*?<\/ul>/i)?.[0];
      if (!listHtml) throw new Error('专栏页里没有找到 column_article_list');
      const known = new Set(lately.map((a) => articleId(a.url)).filter(Boolean));
      const ids = [...new Set([...listHtml.matchAll(/article\/details\/(\d+)/g)].map((m) => m[1]))].filter((id) => known.has(id));
      for (const id of ids) {
        if (!membership.has(id)) membership.set(id, new Set());
        membership.get(id).add(c.id);
      }
      if (!ids.length) throw new Error('专栏列表里没有匹配到已知文章');
      columnOk.set(c.id, true);
    } catch (e) {
      columnOk.set(c.id, false);
      membershipFailures.push(`${c.title}: ${e.message}`);
      console.warn(`[csdn] 专栏页抓取失败（${c.title}），沿用该专栏缓存归属：${e.message}`);
    }
  }
  const membershipOk = membershipFailures.length === 0;
  if (!membershipOk && columns.length) console.warn(`[csdn] 专栏归属不完整（${membershipFailures.length}/${columns.length} 失败）`);

  const latestIds = new Set(lately.map((a) => articleId(a.url)).filter(Boolean));
  const oldPosts = cache.posts || {};
  const posts = { ...oldPosts };

  // 3) 列表元数据
  for (const a of lately) {
    const id = articleId(a.url);
    if (!id) continue;
    const prev = posts[id] || {};
    const updateTime = numeric(a.updateTime, numeric(a.postTime, numeric(a.createTime, 0)));
    const prevColumns = Array.isArray(prev.columns) ? prev.columns : [];
    const freshColumns = membership.get(id);
    const columnsFor = columns
      .filter((c) =>
        columnOk.get(c.id)
          ? Boolean(freshColumns && freshColumns.has(c.id))
          : prevColumns.includes(c.id),
      )
      .map((c) => c.id);
    posts[id] = {
      ...prev,
      id,
      title: reconcileSqlTitle(id, String(a.title || prev.title || '')),
      summary: String(a.description || ''),
      url: String(a.url || prev.url || ''),
      postTime: numeric(a.postTime, 0),
      createTime: numeric(a.createTime, 0),
      updateTime,
      publishedAt: shanghaiDate(numeric(a.postTime, numeric(a.createTime, 0))),
      updatedAt: shanghaiDate(updateTime),
      views: numeric(a.viewCount, 0),
      likes: numeric(a.diggCount, 0),
      comments: numeric(a.commentCount, 0),
      favorites: numeric(a.collectCount, 0),
      hasOriginal: !!a.hasOriginal,
      columns: columnsFor,
      sourceMissing: false,
    };
  }

  // 旧的已缓存文章如果不在最新列表里：保留镜像，标为原文失效（政策 A）
  for (const [id, p] of Object.entries(posts)) {
    if (!latestIds.has(id)) {
      p.sourceMissing = true;
      if (!p.contentStatus) p.contentStatus = p.html ? 'synced' : 'pending';
    }
  }

  // 4) 正文：增量 or --force；先写元数据缓存，后续每篇写成后再落盘
  let fetched = 0;
  let failed = 0;
  for (const a of lately) {
    const id = articleId(a.url);
    if (!id) continue;
    const p = posts[id];
    const prev = oldPosts[id] || {};
    const needsBody = FORCE || !prev.html || prev.updateTime !== p.updateTime || prev.sourceMissing;
    if (!needsBody) {
      if (!p.contentStatus) p.contentStatus = p.html ? 'synced' : 'pending';
      continue;
    }
    try {
      const body = await fetchArticle(p);
      const { html, localImages } = await localizeImages(id, body.html, prev.localImages || []);
      p.title = reconcileSqlTitle(id, body.title || p.title);
      p.html = html;
      p.localImages = localImages;
      p.truncated = !!body.truncated;
      p.contentStatus = 'synced';
      p.bodySyncedAt = new Date().toISOString();
      fetched++;
      console.log(`[csdn] 正文同步 ${id}「${p.title.slice(0, 30)}」 图片 ${localImages.length} 张${p.truncated ? '（Worker 标记截断）' : ''}`);
    } catch (e) {
      failed++;
      console.warn(`[csdn] 正文抓取失败 ${id}，沿用上次缓存：${e.message}`);
      if (!p.html) { p.contentStatus = 'pending'; p.html = ''; }
    }
    // 每篇后落盘，保证中断不丢已完成的部分
    cache = { ...cache, syncedAt: new Date().toISOString(), columns, posts };
    fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2) + '\n', 'utf8');
    await sleep(1200);
  }

  cache = {
    ...cache,
    syncedAt: new Date().toISOString(),
    userId: USER,
    profileUrl: PROFILE_BASE,
    columns,
    posts,
  };
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2) + '\n', 'utf8');
  const total = Object.keys(posts).length;
  const synced = Object.values(posts).filter((p) => p.contentStatus === 'synced' && p.html).length;
  console.log(`[csdn] 完成：${total} 篇缓存 / ${synced} 篇全文；本次抓取 ${fetched} 篇正文，失败 ${failed}；专栏归属${membershipOk ? '完整' : '不完整'}`);
}

try {
  await main();
} catch (e) {
  console.warn('[csdn] 同步异常，沿用上次缓存：', e?.message || e);
}
