// src/data/start-routes.ts
// 「开工路线」的人工编排：访客先选「我要做成什么」，再按顺序读笔记、仓库、长文与 SQL。
// 这里只存引用（笔记 id / 仓库 name / 长文 slug / SQL 题 slug）和编排说明；
// 真实标题、链接、价格、阅读分钟数、题目难度等由 src/lib/start-routes.ts 在构建期解析。
// 找不到、已下架或重复的条目会被跳过并在构建日志里 warn，不会让页面崩掉。

export type StartStepKind = 'note' | 'repo' | 'article' | 'sql';

export type StartStep =
  | {
      kind: 'note';
      /** src/data/notes.ts 里的真实商品 id。 */
      id: string;
      why: string;
    }
  | {
      kind: 'repo';
      /** src/data/github.ts 的 allRepos 里真实的仓库 name。 */
      name: string;
      why: string;
    }
  | {
      kind: 'article';
      /** src/articles/*.md 的真实 slug。 */
      slug: string;
      why: string;
    }
  | {
      kind: 'sql';
      /** src/data/sql-practice.ts 的 sqlExercises 里真实的 slug。 */
      slug: string;
      why: string;
    };

export interface StartRouteMoreLink {
  /** 站内真实路径。 */
  href: string;
  label: string;
}

export interface StartRoute {
  /** 稳定锚点：页面 id 为 route-<id>，也写进 URL hash（#route-<id>）。 */
  id: string;
  title: string;
  /** 一句话目标：这条路线要带人做成什么。 */
  goal: string;
  /** 受众 / 路线说明。 */
  audience: string;
  steps: StartStep[];
  /**
   * 复用 readingGuide 中某一组的「先别买」提示：填该组的 pick 笔记 id。
   * 解析器按 pick 找到整组（verdict / reason / pick / wait），不硬造新组。
   */
  guidePickId?: string;
  /** 路线内的固定动作顺序（如 SQL 的「读题解 → 本地跑 → 错题回顾」）。 */
  flow?: string[];
  /** 一句路线小结。 */
  summary: string;
  /** 路线之外的站内延伸入口。 */
  more?: StartRouteMoreLink[];
}

export const startRoutes: StartRoute[] = [
  {
    id: 'rag',
    title: '搭一个 RAG 问答',
    goal: '先跑通「检索 → 生成」的最小链路，再按需要补向量库、文档解析和可信作答。',
    audience: '适合会一点 Python、想亲手做出一个能问答的 RAG 原型，但还没搭过完整链路的人。',
    steps: [
      {
        kind: 'note',
        id: '1106005813521',
        why: '先看：这份笔记讲文件加载、切分、余弦相似度、FAISS 与 Prompt 设计，是从零跑通整条链路的那份。',
      },
      {
        kind: 'repo',
        name: 'Code-Probe',
        why: '链路跑通后看工程长什么样：一个把 Python 代码库变成可对话知识库的全栈 RAG，回答带文件路径和行号引用，RAG 全流程前端可见。',
      },
      {
        kind: 'repo',
        name: 'Rag-Strict-No-Hallucination-Prompt',
        why: '检索对了，还要管住生成：这份 Prompt 内置角色定义、防幻觉约束、信息溯源与兜底应答，并严格隔离检索上下文与用户提问。',
      },
      {
        kind: 'note',
        id: '1105919795661',
        why: '可等：Milvus 那份专讲向量数据库的部署、索引选型与 PyMilvus；先用小规模把链路跑通，要换向量存储时再补。',
      },
      {
        kind: 'note',
        id: '1107842129936',
        why: '可等：多格式解析那份聚焦 unstructured / OCR / LlamaIndex 的进阶细节；当你的资料不再只有纯文本时再补。',
      },
      {
        kind: 'repo',
        name: 'Gewu-Deep-Research',
        why: '单轮问答做顺之后，再看多 Agent 怎么接力：格物基于 LangGraph，把需求澄清、研究简报、并行搜索、发现压缩做到带引用的 Markdown 报告。',
      },
    ],
    guidePickId: '1106005813521',
    summary:
      '先读基础架构那份，再对照 Code-Probe 与防幻觉 Prompt 看真实工程；Milvus 和多格式解析不是起步必需，等数据量和资料格式逼上来再补。',
    more: [{ href: '/sections/ai-rag/', label: 'AI · RAG · 向量库 栏目 →' }],
  },
  {
    id: 'java-backend',
    title: '把 Java 后端主线过一遍',
    goal: '按「Spring 核心 → 真实微服务与业务闭环 → Web / ORM 分层 → 高并发」的顺序走一遍后端主线。',
    audience: '适合 Java 语法已过关、想照着真实仓库把 Spring 生态和常见后端场景串起来的人。',
    steps: [
      {
        kind: 'note',
        id: '1103854556921',
        why: '先看：Spring 那份覆盖 IOC、AOP、Bean 管理、动态代理、手写底层、JdbcTemplate 与声明式事务，是后面读所有仓库的底座。',
      },
      {
        kind: 'repo',
        name: 'Aurora-Mall',
        why: '底座有了，看真实工程怎么拆：Aurora-Mall 是 Spring Cloud Alibaba 全栈电商，后端 13 个微服务一域一库，先去 README 看清分层与模块边界。',
      },
      {
        kind: 'repo',
        name: 'IronTicket-12306',
        why: '再把后端放进业务闭环：12306 购票项目覆盖注册登录、余票查询、抢票下单、订单管理、支付与退票，并提供单体与微服务两种架构形态。',
      },
      {
        kind: 'note',
        id: '1104016690039',
        why: '可等：读到仓库的 Controller / 请求入口时再补这份 Web 层笔记——请求映射、参数绑定、拦截器与手写 Mini-SpringMVC。',
      },
      {
        kind: 'note',
        id: '1103552173768',
        why: '可等：读到数据访问层再来补 ORM——MyBatis-Plus 那份是从 0 到 1 的全流程实战笔记，正好接上 Spring 笔记里的 JdbcTemplate。',
      },
      {
        kind: 'repo',
        name: 'PeakPoint',
        why: '最后看高并发：PeakPoint 是点评类 Redis 高并发后端，覆盖探店笔记、优惠券秒杀、点赞关注、Feed 流、BitMap 签到与 GEO 附近商铺。',
      },
    ],
    guidePickId: '1103854556921',
    summary:
      '先用 Spring 笔记打底，再拿 Aurora-Mall、IronTicket-12306 和 PeakPoint 覆盖微服务、业务闭环与高并发；SpringMVC 和 MyBatis-Plus 等写到对应层时再补。',
    more: [{ href: '/sections/java-backend/', label: 'Java 后端 栏目 →' }],
  },
  {
    id: 'sql-50',
    title: 'SQL 50：从读到跑通',
    goal: '四道可运行题从连接走到子查询，每道都走一遍「读题解 → 本地跑 → 错题回顾」。',
    audience: '适合 SQL 刚入门、想用真题把「看懂了」变成「写得出、跑得对」的人；练习室在浏览器本地判题，不用装数据库。',
    flow: ['读题解', '本地跑', '错题回顾'],
    steps: [
      {
        kind: 'sql',
        slug: '1661',
        why: '热身：把同一进程的 start / end 两行拼成一段耗时，再按机器求平均；先熟悉条件聚合。',
      },
      {
        kind: 'sql',
        slug: '1280',
        why: '补齐「没有记录也要显示 0」：Students × Subjects 交叉连接后再 LEFT JOIN Examinations，COUNT 只数考试表那一列。',
      },
      {
        kind: 'sql',
        slug: '1321',
        why: '进入聚合与窗口：先把同一天的多笔消费合成日总额，再用 7 天滑动窗口算 SUM / AVG，只保留窗口里恰好 7 天的行。',
      },
      {
        kind: 'sql',
        slug: '185',
        why: '收尾上强度：同一部门按工资并列计数取前三，可用相关子查询或 DENSE_RANK；返回列别名要按题目要求写。',
      },
    ],
    summary:
      '四道题分别练连接、条件聚合、窗口和子查询 / 排名；每道先读 CSDN 题解，再回练习室把 SQL 跑出正确结果，最后回看错因。',
    more: [
      { href: '/sql/', label: 'SQL 练习室全部题库 →' },
      { href: '/csdn/', label: '全部 CSDN 题解 →' },
    ],
  },
  {
    id: 'security-lab',
    title: '入门 Nmap 与安全实验',
    goal: '先把 Nmap 的主机发现、端口扫描与抓包练熟，再补「为什么这样扫」的攻防视角。',
    audience: '适合要开始做网络安全实验、先想把 Nmap 用法练对的人。所有扫描只应在明确授权的环境里进行。',
    steps: [
      {
        kind: 'note',
        id: '1041972732696',
        why: '先看：网络扫描那份覆盖主机发现、端口扫描、系统侦测与 Wireshark 抓包，适合边做实验边对照，先把工具用熟。',
      },
      {
        kind: 'note',
        id: '1054355097275',
        why: '可等：杀伤链那份按真实攻防案例串起探测、NSE 脚本与横向移动，是会用基础扫描之后再看的高阶视角。',
      },
    ],
    guidePickId: '1041972732696',
    summary:
      '这条路线只有两份可试读笔记，没有可配套的站内安全仓库：先把网络扫描那份练熟，杀伤链等基础扫描用顺之后再买；更多方向内容看安全攻防栏目。',
    more: [{ href: '/sections/security/', label: '安全攻防 栏目 →' }],
  },
  {
    id: 'portfolio',
    title: '把小工具做成作品集',
    goal: '先校准「一个项目该讲清什么」，再看四个真实仓库怎么把功能做成能被讲清楚的作品。',
    audience: '适合手里已有课程设计或小工具、想整理成能拿出手的作品集，但不知道先讲什么的人。',
    steps: [
      {
        kind: 'article',
        slug: 'the-defense-that-taught-me-business',
        why: '先校准标准：答辩里老师问的三件事——用户怎么进来、系统怎么知道他是谁、权限怎么判——以及那句「做项目，最该讲清楚的是业务流程」。',
      },
      {
        kind: 'repo',
        name: 'Code-Probe',
        why: '一种讲法是把过程摊开：自然语言提问得到带文件路径与行号引用的答案，RAG 全流程前端可见，别人能顺着页面核对你的每一步。',
      },
      {
        kind: 'repo',
        name: 'GalleryMind',
        why: '另一种是把入口做短：输入一句话或一张图，就能在本地图库按视觉语义检索，还能和 Agent 对话完成找图、看图。',
      },
      {
        kind: 'repo',
        name: 'PeakPoint',
        why: '如果项目是业务系统，就把场景清单当作品目录：探店笔记、优惠券秒杀、点赞关注、Feed 流、BitMap 签到、GEO 附近商铺——先讲清每个场景解决什么问题。',
      },
      {
        kind: 'repo',
        name: 'csdn-to-pdf',
        why: '小工具也能立住：只解决「CSDN 文章清净阅读并转成 PDF」这一件事，跑在 Cloudflare Workers 上，连剥掉哪些干扰都写得很具体。',
      },
    ],
    summary:
      '先读答辩那篇校准「作品集不是功能清单」，再从 Code-Probe、GalleryMind、PeakPoint、csdn-to-pdf 里各取一种把项目讲清楚的方法。',
    more: [
      { href: '/projects/', label: '工具与项目 →' },
      { href: '/github/', label: '全部仓库档案 →' },
    ],
  },
];
