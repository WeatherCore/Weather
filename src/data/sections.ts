// src/data/sections.ts
// 6 个技术方向栏目：由方向标签自动生成的呈现层，不是内容模型（共识 Q10/Q14）。
// 色标用于工程蓝图式视觉：浅底 + 彩色分区 + 网格边框，避免黑白灰单一强调色。

import type { Direction } from './notes';

export interface Section {
  slug: Direction;
  name: string;
  code: string;
  color: string;
  light: string;
  description: string;
}

export const sections: Section[] = [
  {
    slug: 'security',
    name: '安全攻防',
    code: 'SEC',
    color: '#A32D2D',
    light: '#FBECEB',
    description: 'Web 加固、中间人攻击、防火墙、漏洞挖掘与 Nmap 扫描',
  },
  {
    slug: 'ai-rag',
    name: 'AI · RAG · 向量库',
    code: 'AIR',
    color: '#534AB7',
    light: '#EFECFB',
    description: 'Ollama 本地部署、Milvus 向量库、多格式解析与 RAG 架构',
  },
  {
    slug: 'cloud-ops',
    name: '云原生与运维',
    code: 'OPS',
    color: '#185FA5',
    light: '#E8F1FB',
    description: 'CentOS 内核裁剪、Kubernetes、Jenkins、MinIO 与 Docker',
  },
  {
    slug: 'java-backend',
    name: 'Java 后端',
    code: 'JAV',
    color: '#854F0B',
    light: '#FAF0DC',
    description: 'Redis、Spring 全家桶、MyBatis-Plus、Hutool 与并发基础',
  },
  {
    slug: 'lang-tools',
    name: '语言与工具',
    code: 'LNG',
    color: '#0F6E56',
    light: '#E4F4EF',
    description: 'Python、TypeScript、C++、Git、Pandoc、Neo4j 与格式工具',
  },
  {
    slug: 'other',
    name: '其它',
    code: 'ETC',
    color: '#5F5E5A',
    light: '#EFEEE9',
    description: '扩展位：留给不属于上述方向的新内容与新分类',
  },
];

export const sectionBySlug = new Map(sections.map((s) => [s.slug, s]));
