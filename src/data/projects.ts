// src/data/projects.ts
// 工具与项目页的精选案例文案。所有事实都来自对应仓库 README；
// 页面只读这一份数据，不抓取额外内容。
export interface ProjectCase {
  repo: string;
  tagline: string;
  problem: string;
  approach: string;
  focus: string[];
  takeaway: string;
}

export const projectCases: ProjectCase[] = [
  {
    repo: 'Code-Probe',
    tagline: '把 Python 代码库变成可对话知识库，RAG 全流程可见',
    problem: '读陌生代码库时，想按自然语言找到“这段逻辑在哪”，普通聊天机器人答不出处。',
    approach:
      '把代码按字符切块并对齐到行边界，记录 line_start / line_end；检索用 ChromaDB，回答带文件路径和行号。FastAPI + React/TypeScript，SSE 同时推送 retrieval → prompt → chunk → done 四个阶段。',
    focus: [
      '回答能定位到源码行号，不是只给一段无法核对的答案',
      '检索、Prompt 组成与 Token 估算都在界面里实时可见',
      'JSON + ChromaDB 持久化，不需要额外数据库服务就能跑',
    ],
    takeaway: '把 RAG 从“黑盒问答”变成可以拆开观察的工程样本。',
  },
  {
    repo: 'GalleryMind',
    tagline: '有眼睛、会调工具的图像检索与多模态 Agent',
    problem: '图库大了以后，靠文件名和标签找图不灵；用户往往只能说“找一张类似这样的图”或用一句话描述。',
    approach:
      'Qwen3-VL 多模态嵌入 + Milvus + BM25 混合召回，再用 Qwen3-VL Reranker 精排；LangGraph Agent 负责工具调用与多轮对话，SSE 流式输出。前端是四页面 SPA，支持文搜图、图搜图和图文混合检索。',
    focus: [
      '多模态 RAG 走完整链路：召回、融合、精排、Agent、前端',
      '参数滑块、历史记录与一键重发，方便复现和对比检索结果',
      '不只是一个搜索引擎，而是能看图、调工具的图像管理员',
    ],
    takeaway: '把“多模态 RAG + Agent”做成一个可演示的完整体验。',
  },
  {
    repo: 'Gewu-Deep-Research',
    tagline: '主管调度、研究员并行的多 Agent 深度研究系统',
    problem: '面对开放问题，一次检索、一轮对话通常不够；需要澄清、拆解、并行找证据，最后交出一份可追溯的报告。',
    approach:
      '基于 LangGraph 的多 Agent 系统：主管子图负责拆解与调度，多个研究员子图并行 ReAct 搜索；流程覆盖澄清 → 简报 → 并行检索 → 压缩 → 带引用的报告。支持切换多家模型与搜索后端，并自带中文控制台。',
    focus: [
      '多 Agent 分工协作，而不是单个 Prompt 硬扛全部流程',
      '报告带来源引用，研究过程可观察、可追溯',
      '模型与搜索后端可配置，便于在不同环境复现',
    ],
    takeaway: '把 Deep Research 做成一套简单、可配置的开源系统，也是站内后续“问湖”RAG 的天然参照。',
  },
  {
    repo: 'PeakPoint',
    tagline: '把 Redis 高并发场景逐个落成有名字的解法',
    problem: '缓存、秒杀、Feed、签到这些高频场景，面试常问，但只背结论容易忘；普通业务 Demo 又很难把并发问题跑出来。',
    approach:
      '仿大众点评的探店后端：缓存穿透用空值缓存，击穿用逻辑过期 + 互斥锁重建，秒杀用 Lua 原子校验，削峰用 RabbitMQ；Feed 用推模式收件箱 + 滚动分页，月度签到用 BitMap。75 个源码文件带逐行意图级中文注释，并配有 ZHIDAO 导航与学习清单。',
    focus: [
      '每个并发问题都有一个具名、可运行的解法',
      '代码旁即注释，另有机制地图与压测验证入口',
      '以 Spring Boot + Redis + RabbitMQ 的 Java 后端为落点',
    ],
    takeaway: '面向 Java 后端的作品集：不只写业务，而是把峰值应对讲成一套结构。',
  },
];
