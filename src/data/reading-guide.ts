// src/data/reading-guide.ts
// 「先别买」导购：给同主题、内容有重叠的笔记做一组取舍说明，数据都是对现有 notes 与详情快照的解读。
// 页面只在 /notes/ 底部展示这组「同主题怎么选」，不引入新笔记、不虚构评价。
export interface GuidePair {
  /** 同一主题下要比较的笔记 id，按展示顺序。 */
  ids: string[];
  topic: string;
  /** 一句话结论：先买哪份、哪份可以等。 */
  verdict: string;
  /** 为什么：基于目录/说明里的真实内容差异。 */
  reason: string;
  /** 建议先读/先买的 id。 */
  pick: string;
  /** 建议等等再买或按需补齐的 id。 */
  wait: string;
}

export const readingGuide: GuidePair[] = [
  {
    topic: 'RAG 入门、向量库与文档解析',
    ids: ['1106005813521', '1105919795661', '1107842129936'],
    pick: '1106005813521',
    wait: '1105919795661',
    verdict: '先把 RAG 基础架构那份买下；向量库与文档解析按项目需要再补。',
    reason: '基础架构那份讲文件加载、切分、余弦相似度、FAISS 与 Prompt 设计，是从零跑通整条链路；Milvus 那份专讲向量数据库的部署、索引选型与 PyMilvus；多格式解析那份聚焦 unstructured / OCR / LlamaIndex 的进阶细节。',
  },
  {
    topic: 'Python 零基础与进阶',
    ids: ['1105943429167', '1103869119476'],
    pick: '1105943429167',
    wait: '1103869119476',
    verdict: '零基础先买入门；进阶那份等能独立写小脚本之后再补。',
    reason: '零基础那份从解释器安装、PyCharm 到类与文件读写，96 页一步一步来；进阶那份直接进入闭包装饰器、迭代器与协程，适合已经会基础语法的人。',
  },
  {
    topic: 'Nmap 扫描与杀伤链',
    ids: ['1054355097275', '1041972732696'],
    pick: '1041972732696',
    wait: '1054355097275',
    verdict: '想先把工具用熟，先买网络扫描那份；杀伤链那份是补齐「为什么这样扫」的高阶视角。',
    reason: '网络扫描那份覆盖主机发现、端口扫描、系统侦测与 Wireshark 抓包，适合练习和实验报告；杀伤链那份按真实攻防案例串起探测、NSE 脚本、横向移动，适合已经会基础扫描之后再看。',
  },
  {
    topic: 'Spring 全家桶',
    ids: ['1103854556921', '1104016690039'],
    pick: '1103854556921',
    wait: '1104016690039',
    verdict: '先买 Spring 核心那份；SpringMVC 等要写 Web 层时再补。',
    reason: 'Spring 那份覆盖 IOC、AOP、Bean 管理、动态代理、手写底层、JdbcTemplate 与声明式事务；SpringMVC 那份专讲请求映射、参数绑定、拦截器与手写 Mini-SpringMVC，是 SSM 的 Web 层。',
  },
];

export const guideNoteIds = new Set(readingGuide.flatMap((g) => g.ids));
