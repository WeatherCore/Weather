// src/data/daily.ts
// 首页“每日一题”的日期与轮换规则。按北京时间自然日轮换，服务端与客户端共用同一算法。

export function shanghaiDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** 用 UTC 日序做确定性轮换：连续两天一定落在不同条目上（池子长度 > 1 时）。 */
export function dailyIndexForDateKey(dateKey: string, length: number): number {
  if (length <= 0) return 0;
  const [year, month, day] = dateKey.split('-').map(Number);
  const epochDay = Math.floor(Date.UTC(year, month - 1, day) / 86400000);
  return ((epochDay % length) + length) % length;
}
