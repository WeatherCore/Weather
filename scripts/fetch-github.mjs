// scripts/fetch-github.mjs
// 构建前尝试刷新 GitHub 真实数据（共识 Q21/Q30/Q32）。
// 抓主页 HTML 的 Pinned 区块拿置顶名单，抓 REST API 拿全量仓库。
// 任何一路失败都沿用现有缓存，不让一次网络抖动卡住构建；绝不编造数据。

import { readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cachePath = join(root, 'src/data/github.json');
const USER = 'WeatherCore';
const HOME = `https://github.com/${USER}`;
const API = `https://api.github.com/users/${USER}/repos?per_page=100&sort=updated`;

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; personal-blog-build/1.0)',
  Accept: 'application/vnd.github+json',
};

async function get(url, ms = 8000) {
  const res = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(ms),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function parsePinned(html) {
  const list = html.match(/<ol[^>]*js-pinned-items-reorder-list[^>]*>([\s\S]*?)<\/ol>/i);
  if (!list) throw new Error('未找到 Pinned 区块');
  const names = [...list[1].matchAll(/<span[^>]*class="repo"[^>]*>([^<]+)<\/span>/gi)].map((m) =>
    m[1].trim(),
  );
  if (!names.length) throw new Error('Pinned 区块内无仓库');
  return names;
}

const fields = [
  'name', 'full_name', 'description', 'language', 'stargazers_count', 'forks_count',
  'topics', 'fork', 'archived', 'size', 'created_at', 'updated_at', 'pushed_at',
  'homepage', 'html_url',
];

function normalize(repos) {
  return repos.map((r) => {
    const o = {};
    for (const f of fields) o[f] = r[f] ?? null;
    o.license = r.license?.spdx_id ?? null;
    return o;
  });
}

let cache;
try {
  cache = JSON.parse(await readFile(cachePath, 'utf8'));
} catch {
  console.log('[github] 无可用缓存，跳过刷新');
  process.exit(0);
}

const meta = cache.meta ?? {};
meta.lastAttempt = new Date().toISOString();
const errors = [];

try {
  const html = await get(HOME);
  const pinned = parsePinned(html);
  cache.pinned = pinned;
  meta.pinnedCount = pinned.length;
  meta.pinnedRefreshed = true;
  console.log(`[github] 置顶刷新成功：${pinned.length} 个`);
} catch (e) {
  meta.pinnedRefreshed = false;
  errors.push(`pinned: ${e.message}`);
  console.log(`[github] 置顶沿用缓存（${e.message}）`);
}

try {
  const body = await get(API, 10000);
  const repos = JSON.parse(body);
  if (!Array.isArray(repos) || !repos.length) throw new Error('API 返回空数组');
  cache.repos = normalize(repos);
  meta.repoCount = cache.repos.length;
  meta.reposRefreshed = true;
  console.log(`[github] 全量刷新成功：${cache.repos.length} 条`);
} catch (e) {
  meta.reposRefreshed = false;
  errors.push(`repos: ${e.message}`);
  console.log(`[github] 全量沿用缓存（${e.message}）`);
}

// README 抓取：raw.githubusercontent.com 实测不受 REST API 的 60 次/小时限流约束，
// 本机 Node fetch 会因 schannel 吊销检查失败，故用 curl --ssl-no-revoke。
// 与 src/data/github.ts 的 NOTE_PATTERNS 保持一致：只抓合规仓库，不抓空白笔记仓库。
const run = promisify(execFile);
const NOTE_PATTERNS = [
  /notes?/i, /tutorial/i, /\bguide\b|-guide|guide-/i, /playbook/i,
  /designpatterns/i, /typehint/i, /principles/i, /-commands?/i,
  /questions?-with-answers/i, /stats?/i, /^\d+$/, /^note\d+/i,
  /scrapy-spider/i, /python-data-analysis/i, /llm-powered-autonomous-agents/i,
  /tech-finds-deep-dive/i,
];

async function fetchReadme(name) {
  const url = `https://raw.githubusercontent.com/${USER}/${name}/main/README.md`;
  const { stdout } = await run(
    'curl',
    ['--ssl-no-revoke', '-s', '--max-time', '20', '-w', '\n__HTTP__%{http_code}', url],
    { maxBuffer: 4 * 1024 * 1024 },
  );
  const idx = stdout.lastIndexOf('\n__HTTP__');
  if (idx < 0) throw new Error('curl 未返回状态码');
  const code = stdout.slice(idx + '\n__HTTP__'.length).trim();
  if (code !== '200') return null;
  return stdout.slice(0, idx);
}

async function refreshReadmes() {
  const readmes = cache.readmes ?? {};
  // 默认全量刷新（真 live）；设 README_ONLY_MISSING=1 时只补缓存里缺失的，用于网络不稳时补齐。
  const onlyMissing = process.env.README_ONLY_MISSING === '1';
  const eligible = (cache.repos ?? [])
    .filter((r) => !r.fork && !r.archived)
    .filter((r) => !NOTE_PATTERNS.some((p) => p.test(r.name)))
    .filter((r) => !onlyMissing || !(r.name in readmes))
    .map((r) => r.name);
  let ok = 0;
  const failed = [];
  for (let i = 0; i < eligible.length; i += 3) {
    const batch = eligible.slice(i, i + 3);
    await Promise.all(
      batch.map(async (name) => {
        let text = null;
        let hit = false;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            text = await fetchReadme(name);
            hit = true;
            break;
          } catch {
            // 出口间歇超时，重试一次
          }
        }
        if (!hit) {
          failed.push(name);
          return;
        }
        if (text !== null) {
          readmes[name] = text;
          ok++;
        } else if (!(name in readmes)) {
          readmes[name] = null;
        }
      }),
    );
  }
  cache.readmes = readmes;
  meta.readmeCount = ok;
  meta.readmeEligible = eligible.length;
  meta.readmeRefreshed = ok > 0;
  meta.readmeFailed = failed;
  if (ok > 0) console.log(`[github] README 刷新成功：${ok}/${eligible.length}`);
  if (failed.length) console.log(`[github] README 沿用缓存：${failed.length} 个请求失败`);
  return ok > 0;
}

let readmeOk = false;
try {
  readmeOk = await refreshReadmes();
} catch (e) {
  errors.push(`readmes: ${e.message}`);
  console.log(`[github] README 刷新异常，沿用缓存（${e.message}）`);
}

// cachedAt 只代表置顶与仓库列表这两路（页面「GitHub 数据同步」）的真实刷新时间；
// 仅 README 刷新成功不应把整体缓存时间往前推。
if (meta.pinnedRefreshed || meta.reposRefreshed) meta.cachedAt = new Date().toISOString();
meta.lastErrors = errors;
if (errors.length) meta.note = '部分数据沿用上一次真实读取的缓存（共识 Q30=A），不是编造数据。';
else delete meta.note;
cache.meta = meta;
await writeFile(cachePath, JSON.stringify(cache, null, 2) + '\n', 'utf8');
