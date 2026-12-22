// src/data/notes.ts
// 全站笔记目录数据。来自已登录的闲鱼店铺「湖之利耶尼亚」页面实际读取，
// 标题按店铺列表页原样保留（含页面自身截断），价格、商品 id、角标、链接均未推测或补全。
// 详情页快照（试读图、商品说明、想要/浏览数、在售状态）在 src/data/xianyu.json。
// 内容模型对应共识中的 4 个可选字段：type / tags / date / relatedProduct。
import xianyuCache from './xianyu.json';

export type Direction =
  | 'security'
  | 'ai-rag'
  | 'cloud-ops'
  | 'java-backend'
  | 'lang-tools'
  | 'other';

export interface NoteImage {
  src: string;
  alt?: string;
}

export interface XianyuExtra {
  images?: NoteImage[];
  description?: string;
  detailTitle?: string;
  wantCount?: number | null;
  viewCount?: number | null;
  status?: 'on-sale' | 'removed';
}

export interface Note {
  id: string;
  title: string;
  price: number;
  badges: string[];
  xianyuUrl: string;
  order: number;
  type: 'note';
  tags: string[];
  section: Direction;
  date?: string;
  relatedProduct: string;
  outline: string[];
  images: NoteImage[];
  description?: string;
  detailTitle?: string;
  wantCount: number | null;
  viewCount: number | null;
  status: 'on-sale' | 'removed';
}

// 闲鱼详情同步缓存（由 scripts/fetch-xianyu 维护）；手工维护的 notes.ts 只管在售目录。
const extraById = (xianyuCache ?? {}) as Record<string, XianyuExtra>;

const raw: Array<{
  id: string;
  title: string;
  price: number;
  badges: string[];
  section: Direction;
  tags: string[];
}> = [
  { id: '1043130154347', title: 'ipynb转PDF在线服务｜两分钟快速出结果', price: 0.99, badges: ['置顶', '热销第1名', '6人想要'], section: 'lang-tools', tags: ['ipynb', 'PDF', '在线服务'] },
  { id: '1109415500043', title: '《Ollama 本地大模型部署全套实战笔记》', price: 1.99, badges: [], section: 'ai-rag', tags: ['Ollama', '本地大模型', '部署'] },
  { id: '1108124177215', title: '《Web安全加固从0到1全套实战笔记》', price: 7.99, badges: ['24小时内发布'], section: 'security', tags: ['Web安全', '安全加固'] },
  { id: '1108014229198', title: '《局域网中间人攻击 ARP欺骗+DNS欺骗 全套实战笔记》', price: 12, badges: ['48小时内发布'], section: 'security', tags: ['ARP欺骗', 'DNS欺骗', '中间人攻击'] },
  { id: '1105919795661', title: '《Milvus从0到1向量数据库实战笔记》', price: 5.99, badges: ['48小时内发布'], section: 'ai-rag', tags: ['Milvus', '向量数据库'] },
  { id: '1105751111134', title: '《CentOS7.7 内核裁剪实验全流程笔记》', price: 11, badges: ['48小时内发布'], section: 'cloud-ops', tags: ['CentOS', '内核裁剪', 'Linux'] },
  { id: '1107842129936', title: '《大模型RAG进阶多格式文档解析实战笔记》', price: 14, badges: ['48小时内发布'], section: 'ai-rag', tags: ['RAG', '文档解析', '多格式'] },
  { id: '1105151175457', title: '《Kubernetes（k8s）基础入门笔记》', price: 0.99, badges: ['一周内发布'], section: 'cloud-ops', tags: ['Kubernetes', 'k8s', '入门'] },
  { id: '1106089050327', title: '《Neo4j 图数据库上手指南笔记》', price: 0.99, badges: ['一周内发布'], section: 'lang-tools', tags: ['Neo4j', '图数据库'] },
  { id: '1105967018265', title: '《Pandoc：从下载到熟练使用（案例讲解 + 速查表）》', price: 0.99, badges: ['一周内发布'], section: 'lang-tools', tags: ['Pandoc', '速查表', '文档转换'] },
  { id: '1106769260268', title: '《Jenkins 从安装到自动化部署全流程实战笔记》', price: 1.99, badges: ['热销第5名', '1人想要'], section: 'cloud-ops', tags: ['Jenkins', 'CI/CD', '自动化部署'] },
  { id: '1106765737314', title: '《Windows+Linux 防火墙配置攻防双向实战笔记》', price: 4.99, badges: ['一周内发布'], section: 'security', tags: ['防火墙', 'Windows', 'Linux'] },
  { id: '1105206593678', title: '《Git 从0到1全套实战笔记》', price: 9.99, badges: [], section: 'lang-tools', tags: ['Git', '版本控制'] },
  { id: '1105697188354', title: '《韩顺平-Redis 从0到1全套实战笔记》', price: 9.99, badges: ['1人想要'], section: 'java-backend', tags: ['Redis', '韩顺平', '缓存'] },
  { id: '1105000190062', title: '《TypeScript 超详细从0到1全套学习笔记》', price: 4.99, badges: [], section: 'lang-tools', tags: ['TypeScript', '前端'] },
  { id: '1106005813521', title: '《大模型RAG入门基础架构与实战 全套图文笔记》', price: 12.99, badges: [], section: 'ai-rag', tags: ['RAG', '架构', '图文笔记'] },
  { id: '1103869119476', title: '《Python 进阶篇从0到1笔记》', price: 1.99, badges: [], section: 'lang-tools', tags: ['Python', '进阶'] },
  { id: '1105943429167', title: '《Python 零基础全套图文实战笔记》', price: 4.99, badges: [], section: 'lang-tools', tags: ['Python', '零基础'] },
  { id: '1106771320777', title: '《MinIO 对象存储从0到1实战笔记》', price: 1.49, badges: [], section: 'cloud-ops', tags: ['MinIO', '对象存储'] },
  { id: '1103098967673', title: '《Docker 从入门到精通・两万字图文实战笔记》', price: 4.99, badges: [], section: 'cloud-ops', tags: ['Docker', '容器', '图文笔记'] },
  { id: '1104016690039', title: '《SpringMVC框架 从0到1全套实战笔记》', price: 9.99, badges: [], section: 'java-backend', tags: ['SpringMVC', 'Java'] },
  { id: '1103854556921', title: '《韩顺平-Spring 从0到1保姆级全套实战笔记》', price: 14.99, badges: [], section: 'java-backend', tags: ['Spring', '韩顺平', 'Java'] },
  { id: '1103552173768', title: '《MyBatis-Plus 从0到1全流程实战笔记》', price: 7.99, badges: [], section: 'java-backend', tags: ['MyBatis-Plus', 'Java', 'ORM'] },
  { id: '1099324847917', title: '《Hutool工具库从0到1全套学习笔记（总篇+四篇）》', price: 1.99, badges: [], section: 'java-backend', tags: ['Hutool', 'Java', '工具库'] },
  { id: '1102295344562', title: '《ThreadLocal线程隔离 基础+进阶全套实战笔记》', price: 0.99, badges: [], section: 'java-backend', tags: ['ThreadLocal', 'Java', '并发'] },
  { id: '1098728406075', title: '《Effective Java 90条编程准则 全五册精读笔记》', price: 1.99, badges: [], section: 'java-backend', tags: ['Effective Java', 'Java', '编程准则'] },
  { id: '1051090559749', title: '《实验-web高危漏洞挖掘与利用指导笔记》', price: 9.99, badges: ['热销第2名'], section: 'security', tags: ['Web漏洞', '漏洞挖掘', '实验'] },
  { id: '1054355097275', title: '《Nmap 网络杀伤链详解实战笔记》', price: 9.99, badges: ['5人想要'], section: 'security', tags: ['Nmap', '网络杀伤链', '实战'] },
  { id: '1027383728885', title: '《C 语言基础转 C++ 快速入门笔记 》 | 2 小时吃明', price: 4.99, badges: ['热销第4名', '3人想要'], section: 'lang-tools', tags: ['C语言', 'C++', '入门'] },
  { id: '1041972732696', title: '《实验-Nmap网络扫描实战全套笔记》', price: 4.99, badges: ['热销第3名', '8人想要'], section: 'security', tags: ['Nmap', '网络扫描', '实验'] },
];

// 不进站的两条（共识 Q10）：非笔记内容「如闪电般归来~复活啦」(1097301447462)
// 与已售出《Python程序设计》(1043743079938)。此处显式排除，避免后续同步时混入。
export const excludedIds = ['1097301447462', '1043743079938'];

function toOutline(tags: string[]): string[] {
  // 目录树由真实标签派生，不虚构章节内容。
  return [
    '笔记定位与适用读者',
    ...tags.map((t) => `${t} · 核心记录`),
    '常见问题与排错记录',
  ];
}

export const notes: Note[] = raw
  .filter((n) => !excludedIds.includes(n.id))
  .map((n, index) => ({
    ...n,
    order: index + 1,
    type: 'note' as const,
    xianyuUrl: `https://www.goofish.com/item?id=${n.id}&categoryId=50023914`,
    relatedProduct: n.id,
    outline: toOutline(n.tags),
    images: extraById[n.id]?.images ?? [],
    description: extraById[n.id]?.description,
    detailTitle: extraById[n.id]?.detailTitle,
    wantCount: extraById[n.id]?.wantCount ?? null,
    viewCount: extraById[n.id]?.viewCount ?? null,
    status: extraById[n.id]?.status ?? 'on-sale',
  }));

export const noteById = new Map(notes.map((n) => [n.id, n]));
