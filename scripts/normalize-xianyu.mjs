#!/usr/bin/env node
// scripts/normalize-xianyu.mjs
// 闲鱼快照入库后的清洗/校验步骤。闲鱼详情依赖登录会话、仓库里没有自动抓取脚本，
// 但每次重新抓取或构建前都可以跑这个脚本，把“来源快照自带的口径冲突”按证据修正并写回。
//
// 当前规则（都有快照内的直接证据，不是猜测）：
//   - 1054355097275《Nmap 网络杀伤链详解实战笔记》：描述首行写「12个攻防案例」，
//     正文写「26个真实攻防案例」，同商品试读图 01 明写「26 个 Nmap 实用案例」，
//     试读图 07 已出现「案例 12」且全文 13 页（案例序号约到 24–26）。以 26 为准，改掉旧的 12。
//
// 用法：
//   node scripts/normalize-xianyu.mjs          # 应用规则并写回 xianyu.json（幂等）
//   node scripts/normalize-xianyu.mjs --check  # 只检查，不写文件；还有待修正项时退出码 1
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_PATH = path.join(ROOT, 'src', 'data', 'xianyu.json');
const CHECK_ONLY = process.argv.includes('--check');

/** 证据见文件头。from 只在同一段文本里同时存在 to 时才替换，避免误改别的商品。 */
const TEXT_RULES = [
  {
    id: '1054355097275',
    from: '12个攻防案例',
    to: '26个攻防案例',
    confirmWith: '26个真实攻防案例',
    evidence: '试读图 01 写「26 个 Nmap 实用案例」，试读图 07 已到「案例 12」，全文 13 页；正文写 26 个真实攻防案例',
  },
];

function main() {
  let cache;
  try {
    cache = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
  } catch (e) {
    console.error(`[xianyu] 无法读取快照：${e.message}`);
    process.exitCode = 1;
    return;
  }
  let changed = 0;
  let pending = 0;
  for (const rule of TEXT_RULES) {
    const item = cache?.[rule.id];
    if (!item || typeof item !== 'object') {
      console.warn(`[xianyu] 未找到笔记 ${rule.id}，跳过清洗规则`);
      continue;
    }
    for (const field of ['detailTitle', 'description']) {
      const raw = item[field];
      if (typeof raw !== 'string' || !raw.includes(rule.from)) continue;
      if (!raw.includes(rule.confirmWith)) {
        console.warn(`[xianyu] ${rule.id}.${field} 含「${rule.from}」但没有确认口径「${rule.confirmWith}」，不替换`);
        pending++;
        continue;
      }
      const next = raw.replace(rule.from, rule.to);
      if (next !== raw) {
        console.log(`[xianyu] 清洗 ${rule.id}.${field}：「${rule.from}」→「${rule.to}」`);
        console.log(`[xianyu]   证据：${rule.evidence}`);
        pending++;
        item[field] = next;
      }
    }
  }
  if (CHECK_ONLY) {
    console.log(`[xianyu] 检查完成：待修正 ${pending} 处；未写文件。`);
    if (pending) process.exitCode = 1;
    return;
  }
  if (pending === 0) {
    console.log('[xianyu] 无需清洗：快照已是统一口径。');
    return;
  }
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2) + '\n', 'utf8');
  changed = pending;
  console.log(`[xianyu] 已写回 ${changed} 处清洗结果：${path.relative(ROOT, CACHE_PATH)}`);
}

main();
