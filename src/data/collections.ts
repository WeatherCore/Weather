// src/data/collections.ts
// 长文专题：把已有长文按「怎么读」编成几条对读路线，全部指向站内真实文章。
// 不虚构文章；专题里的 slug 若对应文件不存在，会在派生时自动忽略。
export interface ArticleCollection {
  id: string;
  title: string;
  subtitle: string;
  /** 阅读顺序：先读哪篇，再带着什么问题读下一篇。 */
  items: Array<{ slug: string; note: string }>;
}

export const articleCollections: ArticleCollection[] = [
  {
    id: 'death-note',
    title: '死亡笔记对读',
    subtitle: '一个拿笔记杀人，一个只用一个字母追凶：同一场棋局的两边。',
    items: [
      { slug: 'l-lawliet', note: '先看 L：他是怎么用「我是 L」把追捕变成一场公开的赌局。' },
      { slug: 'light-yagami', note: '再看夜神月：他如何从想惩罚罪犯，走到相信自己是神。' },
    ],
  },
  {
    id: 'jojo',
    title: 'JOJO 两代人',
    subtitle: '一个把「无敌」交给了命运，一个把成长交给了路上的同伴。',
    items: [
      { slug: 'stardust-crusaders', note: '先读星辰远征军：五十天，六个人，从日本走到埃及。' },
      { slug: 'diego-brando', note: '再读迪亚哥：赢了比赛，却把自己跑丢的人。' },
      { slug: 'kujo-jotaro', note: '最后读承太郎：十七岁的无敌，四十岁的父亲。' },
    ],
  },
  {
    id: 'two-player',
    title: '双人游戏',
    subtitle: '一款讲「互相需要」，一款讲「走进你不熟的那一半」。',
    items: [
      { slug: 'it-takes-two', note: '先读《双人成行》：锤子离了钉子，只是棍子。' },
      { slug: 'split-fiction', note: '再读《双影奇境》：你卡住的那一段，恰好要另一个人来写。' },
    ],
  },
  {
    id: 'one-person',
    title: '一个人往前走的写法',
    subtitle: '星露谷、利耶尼亚、卡尔·布什比、那场答辩：方向不同，都是一个人走。',
    items: [
      { slug: 'liurnia-of-the-lakes', note: '从站名开始：没有路标的湖，也没有推荐流。' },
      { slug: 'stardew-valley', note: '看一个人四年半做出来的镇子：它从不催你。' },
      { slug: 'karl-bushby', note: '再看走了二十八年的卡尔·布什比：人不是看见终点才出发。' },
      { slug: 'the-defense-that-taught-me-business', note: '最后回到自己：那场答辩问住了我什么。' },
    ],
  },
  {
    id: 'games',
    title: '游戏不只是玩的',
    subtitle: '从洛圣都到夜之城，再到逃出生天：三篇游戏随笔串起来的一条线。',
    items: [
      { slug: 'gta5-three-men-one-city', note: '三个人，一座城，和一场永远差一点的美国梦。' },
      { slug: 'cyberpunk-2077-comeback', note: '被下架之后的一千零一十五天。' },
      { slug: 'a-way-out-ending', note: '信任是把后背交出去，然后承担结果。' },
    ],
  },
];
