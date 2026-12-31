// src/lib/easter-eggs.ts
// 湖层彩蛋账本：记录这台设备的访客真正触发过哪些隐藏层。
// 只写 localStorage（liyenia-eggs-v1），不上传；读取/写入全部容错。

export interface EasterEggDef {
  id: string;
  code: string;
  name: string;
  /** 清单里的一句旁白（已解锁时显示，解锁前显示提示或隐藏，由调用方决定）。 */
  brief: string;
  hint: string;
  href: string;
  core: boolean;
}

export const EASTER_EGGS: EasterEggDef[] = [
  { id: '404', code: 'LOST', name: '雾中湖岸 · 404', brief: '在错误的坐标里，拨开过利耶尼亚的雾。', hint: '去一个湖里不存在的地址看看。', href: '/404.html', core: true },
  { id: 'sunken', code: 'DIVE', name: '湖底陈列室', brief: '潜下去看过被规则沉下去的东西。', hint: '在命令行输入 dive，或者去 /sunken/。', href: '/sunken/', core: true },
  { id: 'radio', code: 'AIR', name: '湖上电台 · 开声', brief: '让湖上的第一篇文章开口说过话。', hint: '去 /radio/ 播放任意一期。', href: '/radio/', core: true },
  { id: 'sql', code: 'SQL', name: '练习室 · 第一行查询', brief: '在浏览器里按下过运行，让 SQLite 真的算了一次。', hint: '去 /sql/ 运行一条 SQL（错了也算动手）。', href: '/sql/', core: true },
  { id: 'lightbox', code: 'PLATE', name: '试读灯箱 · 放大一页', brief: '把一页试读纸举到灯下看过。', hint: '在笔记详情页点开一张试读图。', href: '/notes/', core: true },
  { id: 'stone-chime', code: 'QIN', name: '湖心石琴', brief: '敲过岸边的六块石头，听过五声音阶。', hint: '在 404 或湖岸总图上点岸石，或按 m。', href: '/map/', core: false },
  { id: 'moon', code: 'MOON', name: '湖上的月相', brief: '看过今晚湖面的月亮和天气。', hint: '在湖岸总图看天气读数，或命令行输入 moon / weather。', href: '/map/', core: false },
  { id: 'collage', code: 'CUT', name: '剪报机 · 拼一首诗', brief: '用作者写过的句子，重新拼了一首短诗。', hint: '去 /articles/play/ 换一句或重拼。', href: '/articles/play/', core: false },
  { id: 'constellation', code: 'STAR', name: '湖上星座 · 共享词句', brief: '沿着一条词句连线，在两篇长文之间走过。', hint: '去 /articles/constellation/ 点一条连线或短语。', href: '/articles/constellation/', core: false },
  { id: 'slow-read', code: 'MIST', name: '长文起雾 · 慢读一段', brief: '让其余段落退进雾里，只读眼前这一块石碑。', hint: '在长文页打开「一段一段读」。', href: '/articles/', core: false },
  { id: 'bottle', code: 'SEA', name: '一句话的漂流瓶', brief: '把一句话装进链接，让瓶子继续往下漂。', hint: '在 /bottle/ 写一句或续一句并生成链接。', href: '/bottle/', core: false },
  { id: 'academy', code: 'ACAD', name: '湖心学院 · 浮起', brief: '读到水纹散开，看见湖心浮起学院。', hint: '本机已读过半，或读完所有长文且 SQL 过半。', href: '/academy/', core: false },
];

export const EGG_STORAGE_KEY = 'liyenia-eggs-v1';
export const EGG_EVENT = 'lake:egg';
const VALID_EGG_IDS = new Set(EASTER_EGGS.map((e) => e.id));

export function isEggId(value: unknown): value is string {
  return typeof value === 'string' && VALID_EGG_IDS.has(value);
}

export function getEggs(): string[] {
  try {
    const raw = localStorage.getItem(EGG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter(isEggId))];
  } catch {
    return [];
  }
}

/** 解锁一枚彩蛋；返回是否为本次新解锁。localStorage 不可用时仍广播事件，页面不会崩。 */
export function markEgg(id: string): boolean {
  if (!isEggId(id)) return false;
  let list: string[] = [];
  try {
    const prev = getEggs();
    list = prev.includes(id) ? prev : [...prev, id];
    if (!prev.includes(id)) localStorage.setItem(EGG_STORAGE_KEY, JSON.stringify(list));
    const isNew = !prev.includes(id);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(EGG_EVENT, { detail: { id, isNew, all: list } }));
    }
    return isNew;
  } catch {
    return false;
  }
}
