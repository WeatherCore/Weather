# 湖之利耶尼亚 · 个人博客

Astro 5 纯静态个人博客。展示 30 份闲鱼笔记的目录与试读、6 个 GitHub 置顶仓库、42 个仓库详情页（含完整 README），另有全站检索台、时间线、首页可钻矩阵与轻量命令行。构建产物是 `dist/` 里的一堆静态文件，部署方式自理。

**没有后端**：无数据库、无认证、无 API 服务，检索靠构建时生成的静态 JSON + 浏览器端过滤，任何静态托管都能跑。

## 启动

```bash
npm install       # 首次或依赖变动后
npm run dev       # → http://localhost:4321，改文件即时热更新
npm run build     # → dist/；会先执行 scripts/fetch-github.mjs 刷新 GitHub 数据
npm run preview   # 本地预览构建产物
```

日常改内容只用 `npm run dev`。`dev` 不跑数据刷新，启动很快。

## 改哪里

| 想改的东西 | 文件 |
|---|---|
| 首页板块顺序、板块内容 | `src/pages/index.astro` |
| 站名、定位句、简介、GitHub/邮箱等外链 | `src/data/site.ts` |
| 6 个方向栏目名与配色 | `src/data/sections.ts` |
| 闲鱼笔记 30 条（标题/价格/标签/方向） | `src/data/notes.ts` |
| 仓库过滤规则、方向映射、type 标签 | `src/data/github.ts` |
| README 渲染与相对链接改写 | `src/data/readme.ts` |
| 蓝图/仪表盘视觉、所有 CSS | `src/styles/global.css` |
| 顶栏导航、页脚、彩色比例条、网格刻度响应 | `src/layouts/BaseLayout.astro` |
| 站点图标 / favicon（蓝图切片 A 案） | `public/favicon.svg`（矢量源）＋同目录 `favicon.ico`、`favicon-16.png`、`favicon-32.png`、`apple-touch-icon.png`、`icon-512.png`；`<link>` 写在 `src/layouts/BaseLayout.astro` 头部 |
| 首页/栏目/笔记/仓库/GitHub 页模板 | `src/pages/*.astro`、`src/pages/**/[slug].astro` |
| 检索索引内容（覆盖哪些字段） | `src/pages/search-index.json.ts` |
| 检索台页面与高亮逻辑 | `src/pages/search/index.astro` |
| 时间线分组与事件 | `src/pages/timeline/index.astro` |
| 首页可钻矩阵与前端筛选 | `src/components/MatrixBoard.astro` |
| 命令行命令集、随机漫游名单 | `src/components/CommandPalette.astro` |
| 复用组件（表格、卡片、版图、角标） | `src/components/*.astro` |
| 原创长文 | `src/articles/*.md`（参考 `_template.md`） |

加长文：复制 `_template.md` 成 `my-post.md`，填 frontmatter 的 `title`，其余字段（`type` / `tags` / `date` / `relatedProduct`）都可选。会自动出现在首页板块 05、`/articles/` 列表和 `/articles/my-post/`。下划线开头的文件不展示。

## 数据从哪来

`src/data/github.json` 是缓存，**不要手改**，由 `scripts/fetch-github.mjs` 维护：

- 抓 `github.com/WeatherCore` 主页 HTML 的 Pinned 区块 → 6 个置顶名单
- 抓 `api.github.com/users/WeatherCore/repos` → 全量仓库
- 抓 `raw.githubusercontent.com/.../main/README.md` → 42 个合规仓库的 README（用 `curl --ssl-no-revoke`，raw 域名不受 API 60 次/小时限流约束）

任一路失败都沿用上一次真实读取的缓存，不让网络抖动卡住构建；页面会显示数据状态与刷新失败提示。只补缺失的 README 而不全量刷新：

```bash
README_ONLY_MISSING=1 node scripts/fetch-github.mjs
```

闲鱼 30 条笔记写在 `src/data/notes.ts`，来自店铺页面实际读取的真实数据；两条特殊商品在 `excludedIds` 里显式排除。4 个 GitHub 仓库确实没有 README，对应详情页显示空态，不是数据缺失。

## 页面

共 93 页 + 1 个静态 JSON：首页、`/notes/` + 30 个试读详情页、`/sections/` 6 个方向页、`/github/` + 42 个仓库详情页、`/articles/` + 8 篇长文、`/about/`、`/timeline/`、`/search/`、`/search-index.json`。

## 交互功能（全是纯前端）

| 功能 | 怎么用 |
|---|---|
| 全站检索 `/search/` | 打开时懒加载 `/search-index.json`，浏览器端过滤并高亮；覆盖 30 笔记、42 仓库的标题/描述/标签/目录/README 全文。索引在 `npm run build` 时生成（约 1.1 MB）。 |
| 时间线 `/timeline/` | 42 个合规仓库的 `created_at` / `pushed_at` 组成事件，按月倒序分组；笔记没有绝对日期，只用角标做相对标记，不编造时间。 |
| 首页可钻矩阵 | 板块 02 的 6 个方向格是按钮，配合「笔记 / 项目 / skill / ★1+」筛选，在当前页直接过滤下方两栏（笔记 30 + 仓库 42），不跳页。 |
| 轻量命令行 | 顶栏 `⌘` 或 `Ctrl/Cmd + K` 打开。支持 `help`、`ls notes`、`ls repos`、`ls`、`open <名称>`、`random`；`↑` 翻历史命令，`Esc` 关闭。 |
| 随机漫游 | 顶栏 `↝`，或命令行输入 `random`，从 30 笔记 + 42 仓库里随机挑一个页面跳转。 |
| 网格刻度响应 | 鼠标移动时蓝图网格背景做 ±2px 轻微位移；无发光、无霓虹、无跟随动画。 |

## 约定

- 内容模型是 4 个可选字段（类型 / 标签 / 日期 / 关联商品），不限制内容类型；6 个方向栏目由标签自动生成，是呈现层不是内容模型。
- 闲鱼与 GitHub 两边独立，不做关联。
- 只放目录、试读与导读，笔记完整版仍在闲鱼。
- 视觉为工程蓝图 / 仪表盘：浅底、6 色分区、网格边框、密集排版；不做极简、不做黑白灰单一强调色。
