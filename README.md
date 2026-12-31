# 湖之利耶尼亚 · 个人博客

Astro 5 纯静态个人博客。展示 30 条闲鱼笔记目录与试读（29 条在售 + 1 条已下架标记）、6 个方向栏目、6 个 GitHub 置顶仓库、42 个仓库详情页（含完整 README）、19 篇原创长文、19 篇 CSDN 题解站内全文镜像（按专栏分组），另有工具与项目页、17 篇 CSDN 镜像题组成的 SQL 50 题库（15 道可练 + 2 道只读题解）、每日一题与每日一练、本地书架（支持导出/导入/分享）与 PWA 离线阅读，以及全站检索台、时间线、首页可钻矩阵、轻量命令行、语音实验室、RSS 与自动分享卡。另新增：**湖上电台**（`/radio/` 线性连播 19 条语音版，含播客 RSS `/podcast.xml`）、**湖岸总图**（`/map/` 把 109 条内容放上六个方向岸线与两座湖心岛、可按类型与方向筛选）、**年度页「湖的 2026」**（`/year/` 只汇总站内真实数据）、**长文专题**（`/articles/collections/` 五条对读路线 + 列表题材筛选 + 详情页同专题推荐）、**「继续读」与未读漫游**（本机记录最近打开、滚动位置记忆、随机漫游优先未读）、**试读图灯箱**（键盘/滑动/焦点圈定）、**SQL 与题解双向打通**（题解页直达练习、练习室「回到这篇题解」、SQL 进度并入阅读报告与本地书架）、**「先别买」同主题导购**（`/notes/` 底部）。本轮再新增（全部本机优先、无后端）：**开工路线**（`/start/` 按目标跨笔记/仓库/长文/SQL 编排的 5 条路线、23 个步骤）、**湖上摘句**（`/excerpts/` 在长文/CSDN 镜像/仓库 README 划选存摘句并导出 Markdown/JSON）、**湖的体检单**（`/status/` 构建期真实数据源健康与一致性核对）、**SQL 错题簿**、**本机阅读证**（`/report/` 内客户端生成 SVG/PNG）、**湖岸总图已读灯**、**电台已听完标记 + 只播未听完 + 睡前定时**。抓取侧 CSDN 标题按 `sql-practice` 映射对账（`162880222` → 176. 第二高的薪水），闲鱼快照增加有证据的清洗脚本。构建产物是 `dist/` 里的一堆静态文件，部署方式自理。

**站点运行时是静态的**：无数据库、无登录；检索、SQL 练习、每日一题/每日一练与书架都在浏览器里完成。有两个边界：1）语音实验室的「输入文字，本机朗读」与 CSDN/笔记详情页的「朗读本文」会把文本提交到一个独立的语音服务（阿里云函数计算 FC），由 edge-tts 合成 Xiaoxiao 音频后返回浏览器；服务端不落盘，前者音频 5 分钟后失效、后者只存在当前页面内存。2）构建期会访问 GitHub、CSDN 与 csdn-to-pdf Worker 生成静态数据。详见下方「语音合成服务」。

## 启动

```bash
npm install       # 首次或依赖变动后
npm run dev       # → http://localhost:4321，改文件即时热更新
npm run build     # → dist/；prebuild 依次执行 fetch-github、fetch-csdn、normalize-xianyu（失败沿用缓存）
npm run preview   # 本地预览构建产物
npm run audio     # 可选：为还没有语音版的长文补生成 mp3（Python + edge-tts）
npm run csdn      # 强制重抓 CSDN 元数据、专栏归属、全文与图片（平时构建会增量同步）
npm run xianyu:normalize   # 按证据清洗已入库的闲鱼快照文本（幂等；prebuild 会自动执行）
```

日常改内容只用 `npm run dev`；`dev` 不跑数据刷新，启动很快。只构建页面、不刷新 GitHub / CSDN 缓存可以用 `npx astro build`。
`npm run build` 的 `prebuild` 现在是：GitHub 同步 → CSDN 同步 → 闲鱼快照清洗（`node scripts/normalize-xianyu.mjs`）。

## 改哪里

| 想改的东西 | 文件 |
|---|---|
| 站名、定位句、简介、GitHub/邮箱等外链、站点域名 | `src/data/site.ts`（域名同时写在 `astro.config.mjs` 的 `site`） |
| 全站骨架、顶栏导航、页面 meta/OG/Twitter、RSS 自动发现 | `src/layouts/BaseLayout.astro` |
| 6 个方向栏目名与配色 | `src/data/sections.ts` |
| 闲鱼笔记目录（标题/价格/标签/方向/角标） | `src/data/notes.ts` |
| 闲鱼详情快照（试读图/商品说明/想要浏览/下架状态） | `src/data/xianyu.json` + `public/xianyu/<商品id>/` |
| 首页板块顺序、板块内容 | `src/pages/index.astro` |
| 仓库过滤规则、方向映射、type 标签 | `src/data/github.ts`（数据缓存 `github.json` 由 `scripts/fetch-github.mjs` 维护） |
| README 渲染、目录、相对链接改写 | `src/data/readme.ts` |
| 分享卡模板与生成逻辑 | `src/data/og.ts` + `src/pages/og/[key].png.ts` |
| RSS（全部长文 / 技术轨 / 叙事轨） | `src/data/feeds.ts` + `src/pages/rss*` |
| 站点地图、robots | `src/pages/sitemap.xml.ts`、`public/robots.txt` |
| 404 页面 | `src/pages/404.astro` |
| 检索索引内容与检索台 | `src/pages/search-index.json.ts`、`src/pages/search/index.astro` |
| 时间线 | `src/pages/timeline/index.astro` |
| 首页可钻矩阵与前端筛选 | `src/components/MatrixBoard.astro` |
| 命令行、随机漫游与焦点陷阱 | `src/components/CommandPalette.astro` |
| 复用组件（表格、卡片、目录、角标） | `src/components/*.astro` |
| 文章语音版 / 生成脚本 | `public/audio/articles/`、`src/data/audio.json`、`scripts/gen-article-audio.py` |
| 通用文本清理（Markdown → 纯文本） | `src/data/text.ts` |
| 语音实验室与页面内朗读 | `src/pages/voice/index.astro`、`src/components/ListenButton.astro`、`src/data/voice.ts` |
| 工具与项目页 / 案例文案 | `src/pages/projects/index.astro`、`src/data/projects.ts` |
| SQL 练习室的题目与浏览器引擎 | `src/pages/sql/index.astro`、`src/data/sql-practice.ts`、`public/sql/` |
| 每日一题 / 每日一练的轮换规则 | `src/data/daily.ts` + 首页 `src/pages/index.astro` |
| 本地书架 / 已读进度 / 导出与分享 | `src/scripts/shelf.ts`、`src/components/ShelfActions.astro`、`src/pages/shelf/index.astro` |
| 定时触发部署 | `.github/workflows/scheduled-rebuild.yml` |
| PWA：manifest、Service Worker、离线页 | `public/manifest.webmanifest`、`src/pages/sw.js.ts`、`src/pages/offline/index.astro`、`public/pwa-*.png` |
| CSDN 刷题列表页与全文镜像页 | `src/pages/csdn/index.astro`、`src/pages/csdn/[id].astro` |
| CSDN 同步脚本、数据与图片 | `scripts/fetch-csdn.mjs`（含按 `sql-practice` 对账标题；`--normalize-only` 离线只修缓存）、`src/data/csdn.json`、`src/data/csdn.ts`、`public/csdn/<文章id>/` |
| 蓝图/仪表盘视觉、所有 CSS | 基础在 `src/styles/global.css`；增量样式在 `src/styles/`（`radio-ext`、`map-read`、`status`、`start`、`excerpts`、`sql-wrong`、`reading-cert`） |
| 原创长文 | `src/articles/*.md`（参考 `_template.md`） |
| 长文专题路线 | `src/data/collections.ts` + `src/lib/articles-collections.ts` |
| 湖上电台与播客 RSS | `src/data/radio.ts`、`src/pages/radio/index.astro`、`src/pages/podcast.xml.ts`、`src/data/audio-meta.json`（`node scripts/gen-audio-meta.mjs`）；封面 `public/podcast-cover.png`（`node scripts/gen-podcast-cover.mjs`） |
| 湖岸总图 | `src/lib/map-data.ts`、`src/pages/map/index.astro` |
| 年度页 | `src/pages/year/index.astro` |
| 「继续读」与未读漫游 | `src/lib/last-visit.ts`、`src/components/ShelfActions.astro`、`src/pages/index.astro`、`src/components/CommandPalette.astro`、`src/pages/404.astro` |
| 试读图灯箱 | `src/components/TrialLightbox.astro` + `src/pages/notes/[id].astro` 的 `data-trial-gallery` |
| SQL 与题解打通 | `src/lib/sql-progress.ts`、`src/pages/csdn/[id].astro`、`src/pages/sql/index.astro`、`src/pages/report/index.astro`、`src/pages/shelf/index.astro` |
| 「先别买」导购 | `src/data/reading-guide.ts`、`src/pages/notes/index.astro` |
| 开工路线 `/start/` | `src/data/start-routes.ts`、`src/lib/start-routes.ts`、`src/pages/start/index.astro`、`src/styles/start.css`；首页入口在 `src/pages/index.astro` |
| 湖上摘句 `/excerpts/` | `src/lib/excerpts.ts`、`src/components/ExcerptTool.astro`、`src/pages/excerpts/index.astro`、`src/styles/excerpts.css`；三张详情页挂载组件 |
| 湖的体检单 `/status/` | `src/pages/status/index.astro`、`src/styles/status.css` |
| SQL 错题簿 | `src/lib/sql-wrong.ts`、`src/pages/sql/index.astro`、`src/pages/report/index.astro`、`src/styles/sql-wrong.css` |
| 本机阅读证 | `src/pages/report/index.astro`、`src/styles/reading-cert.css` |
| 湖岸总图脚印 / 浮岛 / 天气月相 / 石琴 | `src/pages/map/index.astro`、`src/styles/map-read.css`（脚印样式）、`src/styles/map-magic.css`、`src/lib/map-data.ts` |
| 湖层设计规范与彩蛋账本 | `docs/lake-layer-design.md`、`src/lib/easter-eggs.ts`（`liyenia-eggs-v1`，全站事件桥在 `BaseLayout.astro`） |
| 湖心学院 `/academy/`（隐藏） | `src/pages/academy/index.astro`、`src/lib/lake-progress.ts`（解锁口径）、`src/lib/degree-share.ts`（毕业证链接）、`src/styles/academy.css` |
| 湖底陈列室 `/sunken/`（隐藏） | `src/pages/sunken/index.astro`、`src/styles/sunken.css`、`src/data/github.ts`（`filteredRepos` / `repoFilterRule`）、`src/data/notes.ts`（`excludedIds`） |
| 剪报机 `/articles/play/` | `src/pages/articles/play/index.astro`、`src/lib/collage.ts`、`src/styles/play.css` |
| 湖上星座 `/articles/constellation/` 与短语跳转 | `src/lib/constellation.ts`、`src/pages/articles/constellation/index.astro`、`src/components/PhraseJump.astro`、`src/styles/constellation.css`；长文详情页挂 `PhraseJump` 支持 `?phrase=` |
| 长文慢读起雾 | `src/components/SlowRead.astro`、`src/styles/slow-read.css`（挂在 `src/pages/articles/[slug].astro`） |
| 一句话的漂流瓶 `/bottle/` | `src/pages/bottle/index.astro`、`src/lib/bottle.ts`（链接编解码）、`src/styles/bottle.css` |
| 湖心石琴（404 与总图） | `src/lib/stone-chime.ts`（Web Audio 五声音阶与 `m` 键让位）、`src/styles/stone-chime.css`、`src/pages/404.astro`、`src/pages/map/index.astro` |
| 天气与月相 | `src/lib/weather-moon.ts`（open-meteo + 本地月相 + session 缓存） |
| 命令行性格 | `src/components/CommandPalette.astro`、`src/styles/command-personality.css`（`dream` 句子池在 `src/lib/sentences.ts` 的 `buildDreamBank`） |
| 湖的声音 | `src/lib/lake-sound.ts`、`src/components/LakeSound.astro`、`src/styles/lake-sound.css`（挂在 `src/pages/map/index.astro` 的 `.lake-chime-bar`） |
| 听湖海面时间轴 | `src/pages/radio/index.astro`、`src/styles/radio-surface.css`（原电台功能样式 `radio-ext.css`） |
| 检索台翻湖模式 | `src/pages/search/index.astro`、`src/styles/flip-lake.css`（摘句写入 `src/lib/excerpts.ts` 已支持 `'note'`） |
| 湖的信与未读信 | `src/lib/lake-letters.ts`、`src/pages/daily-letter/index.astro`、`src/pages/inbox/index.astro`、`src/components/DailyLetterCard.astro`、`src/styles/letters.css`（首页卡挂在 `src/pages/index.astro`） |
| 毕业证校验与 `/verify/` | `src/lib/degree-share.ts`、`src/lib/degree-verify.ts`、`src/lib/degree-svg.ts`（共用证书 SVG）、`src/pages/verify/index.astro`、`src/pages/academy/index.astro` |
| 旧机器陈列架 | `src/lib/machine-shelf.ts`、`src/pages/github/shelf/index.astro`、`src/styles/machine-shelf.css`（入口另在 `src/pages/projects/index.astro` 与 `src/pages/github/index.astro`） |
| 404 水纹记忆与失物招领 | `src/lib/lost-found.ts`、`src/pages/lost-and-found/index.astro`、`src/pages/404.astro`、`src/styles/lost-memory.css`、`src/styles/lost-and-found.css` |
| 湖的朗读会 | `src/lib/listening-plan.ts`、`src/pages/listening/index.astro`、`src/styles/listening.css` |
| 闲鱼快照清洗 | `scripts/normalize-xianyu.mjs`（`npm run xianyu:normalize`，prebuild 已接入） |
| 闲鱼快照清洗 | `scripts/normalize-xianyu.mjs`（`npm run xianyu:normalize`，prebuild 已接入） |

### 加长文

复制 `_template.md` 成 `my-post.md`，改 frontmatter 的 `title` 与 `track`（`tech` 或 `narrative`；不写时 `type: 随笔` 归叙事轨，其余归技术轨），其余字段可选。新文章会自动出现在首页、`/articles/`、文章页、全站检索、命令行、随机漫游、时间线、三个 RSS 与分享卡；不需要改任何列表代码。

给文章补预生成语音版（可选，默认用 `zh-CN-XiaoxiaoNeural`）：

```bash
python scripts/gen-article-audio.py            # 只补缺失的
python scripts/gen-article-audio.py --force    # 全部重生
TTS_VOICE=zh-CN-YunxiNeural npm run audio       # 换音色
```

生成需要能访问 edge-tts 服务；脚本会自动沿用系统/环境代理并使用系统信任库。

### 语音合成服务（阿里云函数计算 FC）

「输入文字，本机朗读」不再用浏览器 `speechSynthesis`，而是调用一个独立的 Python 云函数。所有后端代码集中在 **`voice-service/`** 目录（不进构建产物 `dist/`，访客拿不到源码）：

- `voice-service/tts.py`：原个人脚本，新增 `synthesize_bytes()`，是真正的合成内核。
- `voice-service/tts_core.py`：字数校验、代理/证书配置，音色固定为 `zh-CN-XiaoxiaoNeural`。
- `voice-service/tts_web.py`：通用 HTTP 处理（POST `/api/tts`，返回 `audio/mpeg`，含基础限流）。
- `voice-service/server.py`：本地调试入口，`python voice-service/server.py` → `http://localhost:8000/api/tts`。
- `voice-service/main.py`：**阿里云函数计算入口**（HTTP 触发器 event → base64 mp3；打包时作为 zip 根目录的 `main.py`）。
- `voice-service/requirements.txt`：`edge-tts==7.4.2`。
- `scripts/pack-aliyun.py`：把上面的文件平铺打成 `voice-aliyun-fc.zip`。

部署要点：Python 3.10+；函数超时 ≥ 60 秒（实测 200 字约 6 秒、500 字约 16 秒、800 字约 19 秒）；创建 HTTP 触发器 / API 网关拿到公网 URL。前端把地址和字数上限（800）统一放在 `src/data/voice.ts`，不再依赖 `.env`；换函数时改这里并重新构建即可（需与后端 `TTS_MAX_CHARS` 一致）。

浏览器拿到音频后创建 Blob URL 播放，5 分钟后 `revokeObjectURL`，服务端不保存任何文件；已下载到本机的文件无法远程删除。

## 数据从哪来

### GitHub

`src/data/github.json` 由 `scripts/fetch-github.mjs` 维护，**不要手改**：

- 抓 `github.com/WeatherCore` 主页 HTML 的 Pinned 区块 → 6 个置顶名单
- 抓 `api.github.com/users/WeatherCore/repos` → 全量仓库
- 抓 `raw.githubusercontent.com/.../main/README.md` → 合规仓库的 README（当前 39 份有内容，4 个仓库真实没有 README）

任一路失败都沿用上一次真实读取的缓存；页面会显示数据状态与刷新失败提示。只补缺失的 README 而不全量刷新：

```bash
README_ONLY_MISSING=1 node scripts/fetch-github.mjs
```

### 闲鱼

- `src/data/notes.ts` 是在售目录：标题、价格、商品 id、角标、标签。当前 30 条来自 2026-12-15 店铺页快照（两条特殊商品在 `excludedIds` 显式排除）。
- `src/data/xianyu.json` 是 2026-12-18 从已登录闲鱼详情页抓取的快照：试读图、商品说明、详情页上的想要/浏览数、在售状态。试读图已下载到 `public/xianyu/<商品id>/`（790px 宽 WebP，质量 80，共 238 张约 23 MB），页面不再显示“试读图占位”。
- 闲鱼详情依赖登录会话，仓库里没有自动抓取脚本；入库后的快照由 `scripts/normalize-xianyu.mjs` 做有证据的文本清洗（`npm run xianyu:normalize`，也挂在 prebuild 末尾）。当前规则：`1054355097275`《Nmap 网络杀伤链详解实战笔记》的描述首行把“12 个攻防案例”统一为“26 个攻防案例”——依据是同商品试读图 01 的“26 个 Nmap 实用案例”、试读图 07 已出现“案例 12”且全文 13 页、正文也写“26 个真实攻防案例”。脚本幂等，`--check` 只检查不写文件、有待修项退出码 1。
- 其中 29 条在售；**`1109415500043`（《Ollama 本地大模型部署全套实战笔记》）在闲鱼上已查不到，页面标记为“已下架”**，站点保留其历史目录/导读，不展示价格以外的虚假详情。它在列表里保留并带“已下架”角标；`/notes/` 页头区分“30 条目录 · 29 条在售”，首页指标为 `NOTES IN CATALOG`。若要移除或重新上架，先更新 `notes.ts` 与 `xianyu.json`。
- 这是快照，不是实时同步：想要/浏览数、价格、售出状态不会自动更新；换图片/说明需重新抓取后覆盖 `xianyu.json` 与 `public/xianyu/`。

### CSDN 刷题

`src/data/csdn.json` 由 `scripts/fetch-csdn.mjs` 维护，数据来自 CSDN 账号 `2401_87001231`（「灯光也为你倾斜」）：

- 19 篇题解的标题、摘要、更新日期、阅读/点赞/评论/收藏，来自用户主页的 SSR 状态（`__INITIAL_STATE__`）。
- 专栏归属来自主页下发的 Cookie 再抓三个 CSDN 专栏页；当前 SQL 50 专栏 15 篇、拓展思路必看系列 3 篇、动态规划（基础版）1 篇。专栏不是互斥分组：3 篇同时属于 SQL 50 与拓展思路，会在两个专栏下重复出现；另有 3 篇没有归入任何专栏，进入「未分组」；页头总数按去重后的 19 篇显示。
- 全文走已部署的 `csdn-to-pdf` Cloudflare Worker 的 `/api/extract`（`https://csdn-to-pdf.cc.cd`）；正文图片下载到 `public/csdn/<文章id>/` 并转成 WebP（1600px 上限、质量 80），当前 44 张约 0.5 MB。
- 构建/部署时自动增量同步：列表元数据每次都刷新，正文只在新增或 `updateTime` 变化时重抓；Worker/CSDN 失败沿用上次缓存、不阻塞构建；手动 `npm run csdn` 强制全量刷新。可用 `CSDN_WORKER_BASE` 环境变量替换 Worker 地址。
- 标题与站内题号对账：`scripts/fetch-csdn.mjs` 从 `src/data/sql-practice.ts` 读出 `{slug, title, articleId}` 作为题号/题名真源；文章标题里“系列前缀-题号. 题名”的题号若与映射不一致，就用练习映射校正（例如 CSDN 原文 `162880222` 的标题写 1661、但正文和站内练习都是 176. 第二高的薪水，缓存已校正为 176；CSDN 页面本身仍称 1661）。缓存加载、元数据刷新和正文抓取后都会对账；`node scripts/fetch-csdn.mjs --normalize-only` 可不联网只修缓存标题，不改 `syncedAt`。目前 17 个 SQL 映射的文章标题对账后无剩余冲突。
- 镜像页的 canonical 指向 CSDN 原文；若某篇在 CSDN 上已查不到（`sourceMissing`），站内保留上次镜像并标「CSDN 原文已失效」，canonical 退回本站自指。镜像详情页不进 sitemap，`/csdn/` 主页进。

### 湖上电台与播客 RSS

- `/radio/`：将 19 条预生成语音版按文章日期排成一条线性时间线，支持上一期 / 下一期 / 播完自动下一期；播放进度与「上次听到」存 `localStorage` 的 `liyenia-radio-v1`，刷新后显示「继续上次」提示条并可从原位置续播（只记住超过 15 秒的进度）。支持 `?ep=<slug>` 指定初始期。
- `/podcast.xml`：播客 RSS 2.0，含 `itunes:*` 标签、每条 mp3 的 `enclosure`（length 来自真实文件大小）与 `itunes:duration`（由 `scripts/gen-audio-meta.mjs` 解析 mp3 帧得到，写入 `src/data/audio-meta.json`）。重新生成文章语音后执行一次 `node scripts/gen-audio-meta.mjs`。
- `public/podcast-cover.png` 由 `scripts/gen-podcast-cover.mjs` 生成（1400×1400，需要本机中文字体）。

### 定时自动同步

`.github/workflows/scheduled-rebuild.yml` 每天北京时间约 21:17（也可在 Actions 页面手动 `workflow_dispatch`）触发一次部署：

- 真正的数据刷新仍由发布流程里的 `npm run build` 完成（`prebuild` 运行 `fetch-github.mjs` 与 `fetch-csdn.mjs`）；站点运行时不需要定时后端。
- **推荐**：在 GitHub 仓库的 Actions Secrets 里配置 `CF_DEPLOY_HOOK_URL`（Cloudflare 项目的 Deploy Hook）。工作流会直接 POST 这个地址，跳过空提交。
- 未配置时：工作流会推送一个空提交，让 Git 集成的 Cloudflare 构建重新部署。要求 Actions 有 `contents: write` 权限、默认分支没有被禁止推送的保护规则；若你的 Cloudflare 项目不由 Git push 自动构建，请先配置 Deploy Hook。
- 工作流文件是新增的，需要你推送并启用 Actions 后才会开始定时运行。
- 页面页脚显示 `数据同步 · CSDN … · GitHub …`，CSDN 刷题页与 GitHub 页也各自显示快照/缓存时间。

### 检索索引

`npm run build` 时从 `notes.ts`、`github.json` / `readme.ts`、`src/articles/*.md`、`csdn.json` 生成 `/search-index.json`：笔记标题/标签/目录/商品说明、仓库描述/README 纯文本、长文标题/摘要/正文纯文本、CSDN 题解全文纯文本，共 110 条（30 笔记 + 42 仓库 + 19 长文 + 19 刷题），首次输入时才懒加载。README、CSDN 正文与长文中的 Markdown/HTML 图片/链接目标会先转成纯文本，避免搜索片段出现 badge 垃圾。

## 页面

共 149 个 HTML 页面（含 404、书架、离线页、阅读报告页、隐藏页）+ 静态资源：

- 首页 `/`、`/about/`、`/timeline/`、`/map/`（湖岸总图）、`/year/`（年度页）、`/search/`、`/voice/`、`/radio/`（湖上电台）、`/start/`（开工路线）、`/status/`（湖的体检单）、`/404.html`
- `/notes/` + 30 个笔记试读详情页
- 6 个 `/sections/<slug>/` 方向页
- `/github/` + 42 个仓库详情页 + `/github/shelf/`（旧机器陈列架，静态路由优先于 `[name]`，两不相扰）
- `/listening/` 湖的朗读会（公开页，进 sitemap）
- `/verify/` 毕业证校验页（公开页，进 sitemap）
- `/inbox/` 湖的未读信、`/daily-letter/` 每天一封湖的信（均 `noindex`、不进 sitemap，页脚可达）
- `/lost-and-found/` 湖的失物招领（`noindex`、不进 sitemap，404 / 湖底陈列室 / 页脚可达）
- `/articles/` + 19 篇原创长文 + `/articles/collections/`（5 条长文专题）+ `/articles/play/`（剪报机拼贴诗）+ `/articles/constellation/`（湖上星座）
- `/csdn/` + 19 个 CSDN 题解全文镜像页
- `/projects/` 工具与项目（3 个在线工具、4 个精选案例）
- `/sql/` SQL 练习室（浏览器内 SQLite）
- `/shelf/` 本地书架（`noindex`，内容由浏览器生成）
- `/report/` 本地阅读报告（`noindex`，内容由浏览器生成）
- `/excerpts/` 湖上摘句（`noindex`，内容由浏览器从本机 `localStorage` 生成）
- `/bottle/` 一句话的漂流瓶（`noindex`，整段瓶子在 URL `?p=` 里，不存本机也不进 sitemap）
- 隐藏页（不进顶栏/页脚/sitemap，`noindex`）：`/sunken/` 湖底陈列室（命令行 `dive` 进入）、`/academy/` 湖心学院（达标后从 `/map/` 湖心浮岛点击进入）
- `/offline/` 离线兜底页（`noindex`）
- `/search-index.json`、`/sitemap.xml`、`/robots.txt`、3 个 RSS + `/podcast.xml`（播客 RSS，19 个 enclosure）、130 张 `/og/*.png` 分享卡（含 `/og/radio.png`、`/og/map.png`、`/og/year.png`）、19 个文章语音 mp3、`/podcast-cover.png`（1400×1400 播客封面）、44 张 CSDN 正文图片
- `/manifest.webmanifest`、Service Worker `/sw.js`、`/sql/sql-wasm.js` 与 `/sql/sql-wasm.wasm`

## 功能一览

| 功能 | 怎么用 |
|---|---|
| 全站检索 `/search/` | 懒加载 `/search-index.json`，浏览器端过滤与高亮；覆盖 30 笔记、42 仓库、19 长文、19 刷题全文；只按类型筛选；支持 `?q=...&kind=...` 分享链接。**「翻湖」模式**（`?mode=flip`）：与经典检索并列切换、共享同一份索引缓存（不重复下载）；Fisher–Yates 纯洗牌（不猜你喜欢、不排序，session 内顺序存 `sessionStorage['liyenia-flip-order-v1']`），`IntersectionObserver` 每滚到底部再翻 5 张石片；池子如实取有可读摘要的 **107 条**（跳过 1 条已下架无摘要与 2 个 README 无简介仓库并在页上写明）。每张石片是一句真实摘要（≤110 字、不改写）：「留下」调 `addExcerpt` 收进本机 `/excerpts/`（摘句库 `ExcerptKind` 已扩支持 `'note'`，笔记显示「笔记试读」，同来源同句去重）并留「已留下」戳在原地；「滑走」200ms 淡出移出 DOM、不写任何记录（候选/可见不足 3 张时自动补批）。 |
| 时间线 `/timeline/` | 42 个仓库的 `created_at` / `pushed_at`、19 篇长文日期与 19 篇 CSDN 更新日期，按月倒序；共 122 个真实时间戳。 |
| 首页可钻矩阵 | 6 个方向格 + 类型/★筛选，直接过滤下方笔记与仓库列表。 |
| 轻量命令行（有性格） | 顶栏 `⌘` 或 `Ctrl/Cmd + K`。公开命令：`help`、`ls notes`、`ls repos`、`ls articles`、`ls csdn`、`ls`、`open <名称>`、`random`、`voice`；↑/↓ 翻历史（↓ 可回到空行）；Esc 关闭并把焦点还给触发按钮。`help` 只写一半命令，最后一行是「……还有几个没写进来」（第 2 次起在清单上方给轮换线索）。**未写进 help 的性格/隐藏命令**：`dive [关键词]` 下潜进 `/sunken/`；`moon`（或 `月相`）看本地月相圆盘与月龄；`weather [城市]`（或 `天气`）问 open-meteo 湖南天气（支持长沙/株洲/湘潭/岳阳/衡阳/常德，拉不到只安静说一句，不报错）；`dream` 用两篇真实长文的分句拼一句梦话并附出处链接；`fish` 固定回答「湖里没有鱼，只有 110 条内容。」；`rm -rf /` 等 `rm` 删除命令被拒绝「湖不删除任何东西，它只是把东西沉下去。」并给出指向 `/sunken/` 的链接；另有隐藏直达 `academy` / `play` / `stars` / `bottle`。 |
| 随机漫游 | 顶栏 `↝` 或命令行 `random`，从 30 笔记 + 42 仓库 + 19 长文 + 19 刷题里随机挑页面。 |
| 笔记试读 | 每个在售笔记页展示真实试读图（懒加载，点开看大图）、闲鱼商品说明、目录树、想要/浏览快照、价格与闲鱼外链；已下架笔记有明确提示。 |
| CSDN 刷题 `/csdn/` | 19 篇题解全文镜像：按 CSDN 专栏分成 SQL 50 / 拓展思路 / 动态规划与「未分组」；同一篇可属多个专栏时在各专栏下重复出现；每篇附摘要、更新日期、阅读/点赞与 CSDN 原文链接。详情页保留完整原始标题、图片本地化，canonical 指向 CSDN 原文。 |
| CSDN 阅读增强 | 详情页目录（移动端折叠）、构建期 Shiki 语法高亮（`github-light`）、同系列上一篇/下一篇、代码复制；系列按主专栏排序。 |
| 页面内朗读「朗读本文」 | CSDN 19 篇与笔记试读 30 页均可点按钮朗读；调用现有语音服务，按约 740 字分段合成并连续播放，中间显示进度；每段最长 800 字、服务端限流 5 次/分钟，超时会自动等待重试；音频留在当前页面内存。 |
| 语音实验室 `/voice/` | 19 篇长文均有预生成 mp3；任意文字提交到语音服务，用 `edge-tts` 的 Xiaoxiao 音色合成 mp3 返回浏览器播放/下载；音频 5 分钟后失效，服务端不保存；字数上限在 `src/data/voice.ts`（默认 800，需与后端 `TTS_MAX_CHARS` 一致）。 |
| 工具与项目 `/projects/` | 从仓库 homepage 自动列出 3 个可直接打开的工具（Cloud-1998、csdn-to-pdf、ipynb-to-pdf），另有 4 个旗舰案例（Code-Probe、GalleryMind、格物、PeakPoint）按「问题 / 做法 / 看点」拆解；入口在首页 GitHub 板块、GitHub 页和页脚。 |
| SQL 练习室 `/sql/` | 站内 SQL 50 题库：收录 CSDN 已镜像的 17 / 50 篇（15 道可运行 + 2 道只读题解），按 Joins / Aggregate / Advanced Select / Subquery / String & Regex 分组；页面标明站内覆盖率并链接 LeetCode 原题单。浏览器内用 `sql.js`（SQLite WASM）建表、执行查询并与参考结果比对；支持分类侧栏、移动端选择器、完成进度（本机保存）、参考 SQL、草稿保存与“下一题”；**错题簿**：失败分支写入 `liyenia-sql-wrong-v1`（slug/次数/上次 SQL/报错），通过后自动移除，侧栏有「错 N 次」徽标、「只练错题」筛选与「清空错题」，清空 SQL 进度不会静默删错题；SQL 不会发送到服务器。 |
| 每日一题 · 每日一练 | 首页按北京时间日期从 19 篇 CSDN + 29 条在售笔记中确定性轮换一篇内容，同时从 15 道可运行 SQL 中轮换一道每日一练；服务端渲染当日推荐，浏览器端按当前日期校正。每日一练链接带 `?ex=<slug>`，直接打开对应题目。 |
| 本地书架 / 已读进度 | CSDN、笔记、仓库详情页可「加入书架」，打开详情页会自动记入已读；`/shelf/` 展示收藏、最近看过与三类内容的进度条。支持导出/导入 JSON（含书架与已读记录）、复制 Markdown 清单、生成带 `?share=` 的分享链接；分享链接只编码书架，打开后先预览、确认后才合并进本机书架。全部基于 `localStorage`，不上传、不跨设备。 |
| PWA 离线阅读 | `/manifest.webmanifest` + 构建时生成版本的 Service Worker；预缓存首页/离线页/图标，已访问过的页面与资源可离线打开，未访问页面显示离线兜底；每次构建自动更新缓存版本。 |
| 湖上电台 `/radio/` · 听湖海面时间轴 | 播放器升级为横跨整页的**横向湖面时间轴**（`.lake-wave-track`，深湖底 `#0b1e36` + 湖光 `#9fe0ff`）：19 段水位按 `audio-meta.json` 真实时长比例切分，每段内有由 slug 确定性生成的波形地形、序号/标题/时长；拖动滑块（`#lake-wave-slider`，`role="slider"`）到任意位置松手即切到那一期并跳到对应秒数（**拖动过程只画预览线不发 mp3 请求**，松手跨段才调一次 `load()` 走 `loadToken` 防竞态，同段内拖动直接改 `currentTime` 零请求）。鼠标、触屏（`touch-action: pan-y` 横滑让图纸）与键盘（←/→ ±15s、Shift ±60s、Home/End、Space/Enter 切播停）都能用；播过段落留船尾 V 形水痕（已听完段也留痕），当前段亮浅青、船桨指针实时跟走。窄屏图纸在 `.lake-wave-scroll` 内部横滚（不撑破页面）。保留原有上一期/下一期、当期细调 `#radio-seek`、音量、续播 `liyenia-radio-v1`、已听完、只播未听完、睡前定时与播客 RSS `/podcast.xml`。 |
| 湖岸总图 `/map/` | 109 条内容放在 1200×620 湖岸图上：三岸线在上、三岸线在下，中间是长文岛与刷题岛；节点确定性互斥排布；可按类型与方向筛选（`aria-pressed` 同步），清单与筛选联动并可展开/收起，支持「随机登岸」。**脚印**：读取 `liyenia-read-v1`，读过的节点变暗（opacity 0.42）、没读的亮着，图例提供「只看未读」开关（与类型/方向筛选、清单、计数、重置统一联动），不弹提示不加分数。**湖心学院浮岛**：本机已读过半（110 条中 ≥55）或长文全读且可运行 SQL 过半（15 道中 ≥8）时，湖心从水下浮起「湖心学院」岛链接通往 `/academy/`；未达标时湖心**只有一圈安静水纹**，页面没有 `/academy/` 链接也不提「学院」。**湖南天气与月相**：浏览器直连 open-meteo（免费无 key，15 分钟 session 缓存、8s 超时）取湖南实时天气（默认长沙，可切换省内 6 市并记忆选择），雨天下雨纹、起雾灰一点、雪天落雪，满月前后月相抬升水位；读数显示「此刻湖南 · 小雨 12°C · 盈凸月」，**拉不到天气就整条读数什么都不显示**（月相抬水位本地计算照常生效）。**湖心石琴**：岸边六块石片刻着宫/商/角/徵/羽/高宫，点石头或按 `m` 用 Web Audio 弹五声音阶（输入框/命令行/灯箱/修饰键下 `m` 让位）。窄屏图纸为 960px 可横向拖动的完整图纸，初始居中在湖心。 |
| 年度页 `/year/` | 「湖的 2026」：深色年度封面与月度节奏条；6 张数字卡可点进对应清单；柱状图带纵轴刻度、网格、逐月 `aria-label` 与手机端可见的月合计，零值月份不画柱，push 柱用斜纹区分；80 条事件可展开；仓库、CSDN、长文按 2026 年日期过滤，笔记/star/SQL 为快照口径，构建日期与 GitHub/CSDN 快照日期按 Asia/Shanghai 显示。 |
| 长文专题 `/articles/collections/` | 5 条对读路线（死亡笔记、JOJO、双人游戏、一个人往前走、游戏）；页头是路线目录，每条路线是「左路线说明 + 右阅读步骤」版式；显示本机已读数量、进度条与「下一站」（只读 `liyenia-read-v1`，不上传）；长文详情页显示所属专题与上一篇/下一篇路线；`/articles/` 列表可按题材筛选；详情页「同方向，还可以看」优先同专题与共享标签。 |
| 继续读与未读漫游 | 打开任意详情页会写入 `liyenia-last-visit-v1` 并刷新「上次打开」时间，首页出现「继续读」卡片（含本机已读数与 SQL 已跑通数）；详情页在 `liyenia-scroll:<path>` 记住滚动位置，只有刷新或从首页「继续读」卡片进入时恢复（普通入口从头读，用户一滚动/触摸/按键就取消延迟校正）；命令行 `random` 与 404「让湖掷一次」优先抽未读内容并排除下架笔记。 |
| 试读图灯箱 | 笔记详情页点击任意试读图打开全屏灯箱：左右切换、键盘 ←/→/Esc、触屏滑动、焦点圈定；保留 Ctrl/Cmd/中键新窗口打开原图；标题只显示「试读 01」，图片加载失败时给出明确错误提示。 |
| SQL 与题解双向打通 | 19 篇 CSDN 题解中 17 篇有对应练习：详情页显示「SQL PRACTICE」提示条（含本机完成状态，走 bfcache 返回也会刷新）与「去练习这道题」；练习室顶栏返回链接跟随当前选中的题目（`?ex=` 无效时自动规范化回真实显示的题）；「已完成 x / 15」在全站统一为「题库中存在、可运行、去重」的口径，只读题不计完成；阅读报告新增 SQL 练习进度面板，本地书架新增 SQL 进度与清空按钮。 |
| 先别买 · 同主题导购 | `/notes/` 底部列出 4 组内容重叠的笔记（RAG 三份、Python 两份、Nmap 两份、Spring 两份），以两列决策卡展示先看/可等/补充与理由，先看项高亮并给出带完整标题的主按钮；只基于站内目录与商品说明。 |
| 开工路线 `/start/` | 5 条按目标编排的路线（RAG 问答 / Java 后端 / SQL 50 / Nmap 安全实验 / 作品集工具），共 23 个步骤、21 个去重条目；每条步骤从笔记、仓库、长文、SQL 的真实数据解析，给出「先看/可等」理由与基于 `readingGuide` 的「先别买」提示，SQL 步骤同时带题解链接；构建期过滤缺失/下架项，少于 2 步的路线不渲染；目标可用锚点/`?route=` 直达，全部路线不依赖 JS 也可见；首页身份定位 panel 下新增入口。 |
| 湖上摘句 `/excerpts/` | 在长文（`.article-body`）、CSDN 镜像（`.csdn-body`）、仓库 README（`.readme-body`）中划选文字（键盘 Shift+方向键也可），点浮动「摘句」存到本机 `liyenia-excerpts-v1`；按来源分组归档、可移除/清空、每组可回原文；支持导出 Markdown / JSON（以及复制 Markdown），最多 300 条、单条上限 1200 字，重复摘同一段只更新时间；纯文本渲染、不上传、`noindex`。 |
| 湖的体检单 `/status/` | 构建期生成的真实体检：GitHub 缓存时间/lastErrors/README 完成度、CSDN 同步/正文完整度/sourceMissing/truncated、语音文件存在与字节数、SQL 题号映射、在售笔记试读图文件、检索索引条数；如实显示 GitHub 本轮 pinned/repos 抓取失败、沿用缓存的告警（不是全绿假象），并清点 110 条内容、238 张试读图、206 分钟语音、8 项核对；纯 SSR，不发起网络请求。 |
| 本机阅读证 | `/report/` 顶部「本机阅读证」面板，客户端用真实的已读/收藏/四类内容计数/最常去类型/SQL 已跑通/最近打开标题生成 1200×760 蓝图证书；可下载 SVG 与 PNG（2400×1520），0 已读时禁用下载并给空态；只在本机生成、不上传，带「只在本机生成 · 未上传」印章。 |
| 湖心学院 `/academy/`（隐藏） | 本机已读过半（110 条中 ≥55）或 19 篇长文全读且 SQL ≥8 时解锁；点 `/map/` 湖心浮起的「湖心学院」进入一张「入学通知书」（你的阅读画像 + 12 槽彩蛋清单，核心五枚 404/湖底/电台/SQL/灯箱带「五处湖岸」标记）和一张可改落款（默认「湖之读者」）、可复制链接分享/下载 SVG 与 PNG 的「毕业证」。打开 `?degree=` 分享链接的人看到的是寄来的证书，不会改动他自己的 `localStorage`；未达标直接访问只显示「还在水下」与水纹。`noindex`，不进顶栏/页脚/sitemap。 |
| 湖底陈列室 `/sunken/`（隐藏） | 摆出 35 件沉没物：1 条已下架 Ollama 笔记、2 个 `excludedIds` 商品（无快照如实标「未入库」，不编价格图）、31 个被 Q26 过滤的仓库（13 fork + 18 名字规则，每条附 `filter.rule` 规则原文，只链外部 `html_url` 不生成不存在的 `/github/<name>/` 内链）和 1 份 `_template.md`（真实源文）。带分类筛选、本地搜索（支持 `?cat=`、`?q=` 预填）与空态，入口为命令行 `dive`。`noindex`，不进顶栏/页脚/sitemap。 |
| 湖南天气与月相 | `src/lib/weather-moon.ts` 纯本地算月相（朔望月近似，月相圆盘 SVG 与 `waterLiftPx`）与 open-meteo 天气读取（8s 超时、15 分钟 `sessionStorage` 缓存、失败返回 `null` 不抛错）；在 `/map/` 驱动雨/雾/云/雪/晴视觉与「此刻湖南 · … · …」读数（失败全隐藏），在命令行驱动 `weather` 与 `moon`；城市记忆在 `localStorage['liyenia-weather-city']`（只存城市 id，非个人轨迹）。 |
| 剪报机 `/articles/play/` | 2035 句真实长文剪条（逐字在 `plain` 里核对，8–40 字无改写）：先抽 N 篇不同文章再各取一句，每行可「换一句」（优先换未出场文章）、「留住这句」锁定、4/5/6 行切换；SSR 无 JS 也有 5 行真诗；支持复制（可选附出处）与导出「湖上剪报」SVG / PNG（2400px 宽，诗句不省略号截断、均衡避头点折行），来源链接带 `?phrase=` 可跳回原文对应段。 |
| 湖上星座 `/articles/constellation/` | 构建期中文清洗切段 + 2–4 字 n-gram + IDF 加权重叠 + 左右极大公共子串提取共享短语（停用词表/黑名单过滤虚词套话）：19 颗星、46 条连线、208 条共享短语（每条短语 100% 同时出现在两边 `plain`，并附原文前后上下文对照）。点星聚焦、点连线看短语；每条短语有「A 篇里这句」「B 篇里这句」链接到 `/articles/<slug>/?phrase=...`，详情页 `PhraseJump` 自动高亮含该短语的段落并提供上一个/下一个/关闭标记；带等价边列表与键盘可达。 |
| 长文慢读起雾 | 所有长文详情页正文上方「一段一段读」开关：开启后只有当前段清晰（`filter: none`），其余段落起雾（`blur(2.4px)` + 低透明，悬停可轻看），空格走下一段、点任意段直接跳、Esc 退出；焦点在输入框/按钮/链接、有非折叠选区（保护摘句）、命令行或灯箱打开时空格全部让位；不改 padding/margin 不引起布局跳动；退出后正文 DOM 与开启前逐字符一致。 |
| 一句话的漂流瓶 `/bottle/` | 无服务器、无 localStorage、无统计无名单：第一句自己写或点「让湖先塞一句」从 19 篇真实文章结尾里挑一句（标明出处），整条链编码进 URL `?p=`（base64url，限 12 句、每句 2–80 字）；别人打开链接看到链上的话、续一句生成新链接再传下去，`pushState` + `popstate` 支持浏览器后退逐站还原；满 12 句封瓶可复制全文或以最后一句另起新瓶；坏链接显示「瓶塞坏了」可重开。`noindex`，不进 sitemap，页脚可达。 |
| 湖心石琴 | 404 雾中湖岸与 `/map/` 六段岸线各摆六块岸石（宫 C4 261.63Hz、商 D4 293.66Hz、角 E4 329.63Hz、徵 G4 392Hz、羽 A4 440Hz、高宫 C5 523.25Hz），Web Audio 正弦基频 + 两条轻泛音合成石磬声，零音频资源、首次用户手势才创建 AudioContext；点石头或按 `m` 依次弹奏，命中 `.is-struck` 高亮与状态文字并解锁彩蛋。 |
| 湖的声音（默认关闭） | `/map/` 石琴栏里的「湖声」开关（`#lake-sound-toggle`），旁注「声音只存在这台设备」。开启后用 Web Audio 内存 3 秒粉/棕混合噪声缓冲合成环境层：基础风与湖汽（低通 + 慢 LFO 呼吸），雨/雷雨加雨层，雾天低频闷软层，雪天极轻气声层（均 `setTargetAtTime` 平滑切换）；石琴每隔 **4.5–10 秒（偶尔 10–12 秒留白）**以峰值 `0.035` 极轻音量随机弹一个五声试音音（首音 0.7–1.05s 内响，不重复相邻音，偶尔跟一个轻近邻音）——像湖自己在试音，不是背景音乐。复用地图天气缓存（`fetchLakeWeather` 15 分钟缓存）与 `#lake-city-select` 联动；拉不到天气退回风与湖汽基础层。关闭后 250ms 停源断连并 `close()` AudioContext 彻底静音，用 session 令牌防快速开关竞态。 |
| 湖的「未读信」`/inbox/` | 纯本机状态（已读 `liyenia-read-v1`、彩蛋 `liyenia-eggs-v1`、SQL 错题 `liyenia-sql-wrong-v1`、SQL 完成、电台已听完、开工路线步骤 URL 等）经 `buildInboxCandidates` 生成真实「空白」句子（如「有 N 篇长文还没读，没拆的第一篇是《...》」「SQL 第 47 题（第二高的薪水）错了 2 次」「你还没试过剪报机」等 14 类规则）。每次进页面或点「换三封看看」从未拆池随机抽**最多 3 封**；**无红点角标、无进度条、无任务勾选框**。「拆开看看」跳转目标页前先把该信的 `signature` 记入 `localStorage['liyenia-inbox-opened-v1']`；点「收下了」即时移除并从剩余候选补满 ≤3 封（不够有几封显几封）。`signature` 带真实计数（如 `unread-essays:6`），数字变了将来还能以新面貌出现，刚拆过的不会赖着不走；全部拆完显示空信夹，绝不硬凑。`noindex`。 |
| 每天一封「湖的信」`/daily-letter/` + 首页「今日信」 | 按 `daily.ts` 日序选当天长文、FNV-1a(`${dateKey}|${slug}`) 从该篇真实句库选一句（10–56 字，SS/客户端/365 天确定性一致）；日期行下配天气式前言（拉到雨天显示「今天长沙小雨，湖面起了一层薄雾。」等按天气类型生成的句子，**拉不到天气前言保持隐藏只留日期**）。「把这句寄给一个人」用 `encodeBottle` 生成 `/bottle/?p=` 链接并复制（新上下文打开瓶底第一句正是这句）。首页右下角小「今日信」信笺卡：点「折起来」或「读整封」把今日日期 key 写入 `localStorage['liyenia-daily-letter-read']`，之后折叠成窄条（可再展开预览但不改已读态），次日自动换新。`noindex`。 |
| 毕业证可验证纸与 `/verify/` | `degree-share` 新链接自动带 `sum`（如 `R55-A19-S0-E3`）与 `sig`（双 seed FNV-1a 16 位 hex 校验印，覆盖落款/数字/彩蛋/日期/路径/摘要），外层 URL 同时带 `?degree=` 与 `&s=` 摘要参数；证书生成逻辑抽到共用 `src/lib/degree-svg.ts`，数字包在 `data-cert-field` 的 `<tspan>` 里。**四方核对**：证书 DOM 实际数字 ↔ JSON 字段 ↔ JSON 内 `sum` ↔ URL 外层 `s`，加 `sig` 重算核对。全对上盖「与链接一致」墨绿双线方印；任一项被改（哪怕只改落款或 `sum`）在 `/academy/` 与 `/verify/` 都盖水渍赭红印 **`这张证被水泡过`** 并逐项指出不一致（印章一并写入下载 SVG/PNG）。裸旧版 `v:1` 链接（无 `sum`/`sig`）兼容解码并盖「旧版证书 · 无校验印」，不误伤。**注意边界**：这是无账号、纯链接自身的完整性校验印（防手改参数、改坏转发、拼错链接），算法公开，不是带私钥的 PKI 数字签名（懂算法的人可以按格式重算 `sig`）。 |
| 旧机器开机陈列架 `/github/shelf/` | 把 42 个合规仓库按语言摆成三排（Python 19、TS/JS/网页语言 11、Java/未标/其它 12），机器铭牌显示「可演示 N 段命令 / README 无命令块 / README 未收录」。点开进发条模态（螺旋发条齿轮随打字转动，Tab 圈定、Esc 归还焦点）：点 **`执行`** 从该仓库真实 README 代码块提取命令以 22ms/字逐字敲入深墨绿终端屏（多命令块可切换、可暂停/继续/立刻打完/重打，旧 timer 清理）。命令只从真实代码块解析（支持 `$` 提示、常见 CLI、环境变量前缀、`\` 续行与 `for` 循环整段，排除目录树）；输出只用 README `console` 内嵌或紧随 `text` 块的原文，**README 没附输出时只打印 `[README 未附这段命令的输出，只演示命令本身]`，绝不编造运行结果**。全站 42 台中 32 台可演示共 111 段命令。`/projects/` 与 `/github/` 均已加入口。 |
| 让 404 的水纹记住你 | 增量在 404 舞台（不改 404 主体）：复用 `fetchLakeWeather`（默认长沙或记忆城市）雨天加浓雾与雨丝雨点、雪天落雪、起雾加浓雾，拉不到天气安静退回；本地月相满月亮一格（岸线提亮、湖面月光倒影）。每次访问先读上次快照 `localStorage['liyenia-404-last-v1']` 做对比写进 `#lost-memory-note`（如「上次你来这里时是雨天（小雨 12°C），这次放晴了」），再覆盖保存本次；读 `localStorage['liyenia-last-section']`（BaseLayout 点方向链接时记录）在对应岸点画不改变外接框的虚线淡脚印并在坐标卡加「上次来处」标；`liyenia-eggs-v1` 有石琴记录时文案加「岸石认得你」。 |
| 湖的「死信」失物招领 `/lost-and-found/` | 利用 35 条真实沉没数据（1 下架 Ollama、2 个 `excludedIds`、31 个被 Q26 过滤仓库、`_template.md`）做成归档证明书：输入旧路径或编号（如 **`1043743079938`**）精确命中时给出 **`这曾是一本书，2026 年被沉下去了`**（非书籍的 `1097301447462` 如实写「一条商品标题」、仓库写「一个仓库」、模板写「岸边的模板」）+ 规则原文 + 双线邮戳章 + 真实存在的链接（绝不链 `/notes/1043743079938/` 这种 404 假内链）。区分 `exact` 精确命中（编号/别名/末段路径/完整原名）与 `related` 相近线索，查无此物给「账里没有这一条」回执。支持 `?q=` 分享直达；下方 `<details>` 账簿 SSR 全量渲染 35 件无 JS 可读。404 撞到精确命中死信的旧路径（如 `/1043743079938`、`/github/408/`）会自动显示「这条坐标它来过，只是后来沉下去了」指引条；湖底陈列室 35 张卡也各有「查归档签」链接。`noindex`。 |
| 湖的「朗读会」`/listening/` | 极简仪式页：`.listening` 容器内**只有 `<h1>`「今晚，把湖读完。」一句说明文案、`<p>` 数量为 0、`<button>` 严格等于 19 个**（就是 19 个真实时长块，宽度按 `dur/maxDur` 比例不等宽排成水简）。一张可点可拖的 `<input type="range">` 总时长条（全长 12387 秒 = 03:26:27，19 段按真实时长分界）+ 19 个时长块：点第 N 块从第 N 篇开始连播，`ended` 自动接下一篇直到第 19 篇播完停在末尾不循环；点当前块暂停/继续；拖总条跳到全湖任意秒。本机记住上次听到（`liyenia-listening-v1`），重开不自动出声、只留位置刻度与虚线块，点该块从记录处续播。内联三行字幕（上一句模糊成雾、当前句高亮、下一句略淡）逐段跟读：**字幕时间按原文字数与标点停顿权重比例估算（字幕右上角标 `≈` 并在 `title`/`aria-label` 写明非逐句音频对轴）**，因为预生成 mp3 没有逐句时间戳。 |
| 数据同步 | 构建时自动刷新 GitHub / CSDN 缓存；每日 GitHub Actions 触发部署（见「定时自动同步」）；页脚显示 CSDN 与 GitHub 的同步/缓存时间。 |
| 分享卡 | 每页 `og:title/description/image`、canonical、Twitter card；构建时用 satori + resvg 生成 1200×630 蓝图卡（`/og/<key>.png`）。 |
| 订阅 | `/rss.xml` 全部长文；`/podcast.xml` 播客 RSS（19 条语音 mp3 enclosure + iTunes 标签）；`/rss/tech.xml` 技术轨（技术文章 + 仓库更新 + 在售笔记 + CSDN 刷题）；`/rss/essays.xml` 叙事轨；页面页脚与 `<link rel="alternate">` 均有入口。 |
| 阅读体验 | 文章/README 目录（移动端折叠）、代码复制、上一篇/下一篇、README/表格横向滚动、文章字号 16px/行高 1.85/46em 行宽、可减少动效、可见焦点、跳转到正文链接。 |
| 移动端 | ≤1023px 顶栏折叠为「目录」面板（桌面端 13 个站内入口 + 闲鱼外链 + 2 个图标收成单行，高 50px；窄屏品牌行 + ⌘ / ↝ / 目录按钮，展开为 3 列按钮）；320 / 360 / 390px 实测无横向溢出；表格可横滑，矩阵在手机上单列，案例卡片单列，湖岸总图窄屏可横拖完整图纸。 |

### 2026-12-28 界面与交互打磨（本轮）

不改站点信息架构与内容模型；以下改动留在工作区，未提交、未推送。

- **顶栏**：桌面端 13 个站内入口 + 闲鱼外链 + 2 个图标收成单行（高 50px），窄屏折叠成「目录」面板（Escape 关闭并把焦点还给按钮）；导航文字缩短为 仓库 / 笔记 / 长文 / 报告，链接不变；总图、年度页、电台、报告页的当前项高亮补齐/纠正。
- **湖岸总图**：重排上下岸线标签与节点区，节点用确定性互斥排布；桌面 1142px 与手机 960px 两种画布实测 0 组标签遮挡、0 组节点中心重叠；窄屏不再是 368px 的挤扁缩略图，而是可横拖的完整图纸；清单有显式「展开 / 收起」；筛选按钮同步 `aria-pressed`，空结果在图上与清单都有提示；新增「随机登岸」。
- **湖上电台**：修复「最后一条播完自动绕回第一期」「切期时旧 `loadedmetadata` 把旧进度 seek 到新一期」「加载失败被播放提示覆盖」「听完的进度仍显示继续上次」；最后一条播完停在「全部听完了」，续播按钮校验上下界；自绘进度与音量控制（无脚本时退回原生 `<audio controls>`）、ON AIR 状态与播放中动效（reduced-motion 关闭）；当前行 `aria-label` 区分播放/暂停；深色面板焦点环改浅蓝；播客 RSS 补 `itunes:category` 与 `itunes:owner`。
- **年度页**：新增深色 2026 封面（月度节奏条）；数字卡可点；图表补纵轴刻度/网格/月合计/逐月 `aria-label`，零值月份不画柱，push 柱用斜纹；手机端保留月合计（≤420px 只显示月份数字）；事件全部 80 条可展开；写明 2026 过滤口径与快照口径；构建日期与缓存日期按北京时间显示；修正试读图统计只算在售笔记。
- **长文专题**：页头改左右分栏（说明 + 路线目录）；每条路线是「左路线说明 + 右步骤」；本机已读进度、已读标记与下一站；修正「游戏不只是玩的」副标题「七篇」→「三篇」。
- **笔记导购**：4 组改为两列决策卡，先看项高亮；主按钮带完整推荐标题，去掉四个含义模糊的「再看可等的这份」。
- **其他修复**：SQL 返回链接与无效 `?ex=` 规范化、只读题不计完成、全站统一 SQL 完成数口径；清空已读/移除条目同步清「继续读」；滚动位置只在刷新或首页「继续读」进入时恢复；命令行随机/列表排除下架笔记；灯箱失败提示与标题清理；CSDN 相关区不再硬配无关笔记、仓库相关区不再硬配题解、跨类推荐名额不再被截掉；Service Worker 页面导航缓存忽略查询串，断网打开 `/radio/?ep=…` 也能命中已缓存页面。

### 2026-12-28 湖层奇思妙想（9 项 + 湖心石琴，本轮）

按用户给的 9 条想法 + 「湖心石琴」彩蛋全部实现，美化遵循 `docs/lake-layer-design.md`（ui-ux-pro-max 的 Design Read：工程蓝图骨架 + 深湖/星图/雾的克制留白；`VARIANCE 7 / MOTION 4 / DENSITY 4`；方角、系统字体栈、单一页级 accent、对比度与 reduced-motion 优先）。改动留在工作区，未做任何 git 提交或推送。

- **共用契约**：`src/lib/easter-eggs.ts`（彩蛋账本 `liyenia-eggs-v1` + `BaseLayout` 事件桥 `lake:request-egg`，自动记录 404/湖底/电台播放/SQL 运行/灯箱打开，新功能触发各自彩蛋 id）、`lake-progress.ts`（学院解锁纯函数）、`bottle.ts`（漂流瓶编解码）、`weather-moon.ts`（天气/月相）、`sentences.ts`（真实句库/梦话/结尾）、`stone-chime.ts`（石琴合成器）。纯函数部分先跑 52 项 Node 单测全过。
- **并行模块各自的实测**：命令行 59 项、湖底陈列室 47 项、湖心学院 99 项单测 + 133 项浏览器断言、总图四项魔法 52 项（另做 37 档视口宽度碰撞扫描）、404 石琴 124 项、剪报机 9 组（另做 12,210 种导出折行穷举）、湖上星座 208 条短语双向原文核对 + PhraseJump 检查、慢读与漂流瓶 28 组 + 补充检查，全部通过。
- **主代理集成时修的问题与顺手加固**：
  - 修掉 `constellation.css` 一处非法属性选择器 `.constel-star-chip[ data-active="true" ]`（esbuild CSS 压缩警告报出；多出的空格会让浏览器整条丢弃选中样式），最终构建 0 警告。
  - `articles/[slug].astro` 挂载 `<SlowRead />` 与 `<PhraseJump />`，`articles/index.astro` 档案头新增「长文专题 / 湖上星座 / 剪报机」三个互链；BaseLayout 页脚新增「剪报诗 / 湖上星座 / 漂流瓶」；`sitemap.xml` 只收录 `/articles/play/` 与 `/articles/constellation/`。
  - 404 脚本修两处隐患：畸形百分号路径 `decodeURIComponent` 抛 `URIError` 导致整段脚本中断（改 `safeDecodePath`）；`localStorage` 已读记录里的 `javascript:` / `//` 协议相对 URL 不再赋给「回到它」链接。命令行修 `ArrowDown` 历史回不到空行的老瑕疵。
  - 上一轮的「已读灯（亮环）」按本轮第 7 条「脚印」要求改为「已读变暗、未读亮着 + 只看未读」，README 对应行已同步更新。
- **最终生产构建与主代理复测**：`npx astro build` 产出 **143 页**、**0 警告 0 错误**。生产预览（4322）上：
  - 跨模块端到端链路 **50/50 通过**（隐藏页 SEO/导航隔离与 sitemap、地图未达标零链接零「学院」字样/达标浮岛/脚印/只看未读/雨天/天气拉不到全隐藏、浮岛→学院→毕业证 PNG 下载→干净上下文收证且不写本机存储、命令行 help/fish/rm 链接/weather/moon/dream/dive 直达湖底、404 六音频率序列、星座短语链接→原文高亮→慢读空格让位选区→关闭还原、漂流瓶跨三上下文接力与 `goBack()` 还原）。
  - 全量回归 **33/33 通过**：30 个路由 × 4 档视口（1440/820/390/320）共 **120 次加载**全部 HTTP 200、0 横向溢出、0 脚本错误；并复测顶栏折叠、年度图/事件、专题已读、导购、题材筛选、灯箱与错误态、SQL 返回/错题簿/统一计数/阅读证下载/清空已读联动、滚动恢复、相关推荐、播客 RSS 与电台播放。
  - 元数据核查：新公开页 canonical 自指且唯一、隐藏页 `noindex` 无 canonical、抽查页 `dupIds` 全空、`h1` 均为 1。Firefox / Safari 真机与 Web Audio 真实扬声器听感未实测（频率与节点调度用注入的 AudioContext 探针验证）。


### 2026-12-28 第三批湖层（10 个想法，用户授权审美统筹）

设计基调补充在 `docs/lake-layer-design.md` 第 7 节：仪式/信/声音/时间类功能做减法，纸折痕、水痕、印章、发条表达材质；每页单 accent 锁定。所有改动留在工作区，未做 git 提交或推送。

- **各子模块独立实测（全部通过）**：湖声 58 项（含原生 Chrome AudioContext 实测）、朗读会纯函数全 19 篇 2067 条 cue + 页面 E2E、翻湖 72 项 + 对比度/宽度补充、404 记忆与失物招领 17 组 + 单测、旧机器陈列架 75 项 + **32 台机器 111 段命令全量比对**、毕业证校验 108 项单测 + 151 项浏览器断言（含 7 类篡改矩阵）、听湖海面时间轴主套件连续 3 次 50/50 + 补充 10/10、信系（日信 + 首页卡 + 未读信）67 项与 365 天确定性单测。
- **主代理顺手修的既有 bug**：404 `#lost-suggest`（「去最近的那条路」）SSR 带 `hidden` 属性却被 `global.css` 的 `.lost-btn { display:inline-flex }` 覆盖，导致未猜中也常显——已在 404 增量样式 `lost-memory.css` 里用 `.lost .lost-btn[hidden]` 修正并在生产构建验证 `display:none`。
- **主代理在生产构建（4322）总验收**：
  - `npx astro build` 产出 **149 页**（新增 6 个路由），**0 警告 0 报错**。
  - 前两批全套回归原样重跑全绿：旧功能与 30 路由 × 4 视口回归 **33/33**（含 120 次加载 0 溢出 0 错误），第二批跨模块链路 **50/50**（电台旧控件与播放、脚印、灯箱、SQL、滚动恢复、星座 PhraseJump、慢读、漂流瓶均未回退）。
  - 第三批专属跨模块生产 E2E **69/69 通过**：6 个新页 sitemap 与 `noindex` 一致、无重复 id；湖声默认 0 AudioContext / 开启试音 / 关闭停源关上下文 / 快速开关竞态存活；听湖 19 段比例与跨 8 段拖动 0 请求风暴及松手落点、睡前定时保留；翻湖 → 留下笔记进摘句册（「笔记试读」）+ 滑走不入库 + IO 分批 + 切回经典检索；日信雨天精确前言、坏天气只留日期、「把这句寄给一个人」在新上下文瓶底第一句逐字一致、首页今日信折叠持久化、未读信每次 3 封收下即消失且刷新不复现；毕业证 `degree`+`s` 链接、篡改链接在学院与 `/verify/` 均盖「这张证被水泡过」且不写对方 localStorage、好链接盖「与链接一致」；旧机器陈列架与动态仓库路由共存、逐字打字递增、Esc 归还焦点；失物招领精确句与不链假内链、404 雨转晴记忆与方向脚印与死信自动提示；朗读会 19 按钮 0 段落严格极简、`ended` 连播与末集不循环、字幕原句高亮。16 个新旧路由 × 4 视口 64 次加载全部 200、0 溢出、0 脚本错误。

## 构建与校验
```bash
npx astro build                 # 仅构建（不刷新 GitHub / CSDN 缓存）
npm run build                   # 先刷新 GitHub / CSDN 缓存并清洗闲鱼快照再构建；网络失败沿用缓存
node scripts/fetch-csdn.mjs --force   # 与 npm run csdn 等价
```

- 分享卡需要中文字体：Windows 默认用 `C:/Windows/Fonts/simhei.ttf` 与 `consola.ttf`；其他平台可通过环境变量 `OG_FONT_CN` / `OG_FONT_MONO` 指定 ttf/otf 路径。字体缺失时 `src/pages/og/[key].png.ts` 会退回 `public/og-fallback.png`，构建不中断。
- SQL 引擎文件 `public/sql/sql-wasm.js` 与 `sql-wasm.wasm` 来自 `sql.js@1.17.0`；升级时从 `node_modules/sql.js/dist/` 重新复制这两个文件并构建。
- 站点域名写在 `astro.config.mjs` 的 `site`（当前 `https://weathercore.cc.cd`）。`canonical`、OG 地址、sitemap 与 RSS 链接都由它生成；换域名时一并修改 `src/data/site.ts` 的 `url`、`public/robots.txt` 的 `Sitemap` 地址，并重跑 `node scripts/gen-podcast-cover.mjs` 更新播客封面上的域名（OG 分享卡页脚域名自动取 `site.url` 的 host）。
- 自定义 404 已生成 `dist/404.html`。Cloudflare Pages 只有在输出根目录存在 `404.html` 时才按真实 404 处理，否则会把站点当 SPA、对不存在的路径返回首页 200；部署后请验证 `/robots.txt`、`/sitemap.xml`、`/rss.xml` 与不存在的路径。
- CSDN 同步已在本地验证：19 篇全文与 44 张正文图片落盘；二次增量运行不再重抓正文；专栏归属完整（SQL 50 15、拓展思路 3、动态规划 1，另 3 篇未分组）；Worker 偶发 502 时由重试补齐，失败时保留缓存。
- 此前一次改动后已在本地验证：`npx astro build` 产出 127 页，GTA5、星辰远征军、卡尔·布什比、耄耋、初代蜘蛛侠、迪亚哥与炭治郎七篇长文的页面、分享卡、检索索引、时间线与叙事 RSS 均已生成；此前 119 个非 404 页面在 390px 视口实扫 0 横向溢出 / 0 控制台错误；SQL 题库 17 题（15 道可练、2 道只读）在无头 Chrome 里全部参考查询判定正确，完成进度、移动端选择器、`?ex=` 直达与每日一练均正常；书架导出/导入 JSON、Markdown 清单、分享链接与合并、已读进度均通过浏览器测试；16 个文章语音 mp3 与 CSDN、检索、命令行、工具页等既有功能未发现回归。
- 本次改动后已在本地验证：`npx astro build` 产出 131 页；《夜神月：新世纪的卡密》《L：我是 L》《空条承太郎：无敌的少年，输给了命运》三篇长文的页面、分享卡、检索索引（110 条）、时间线（122 个真实时间戳）与叙事 RSS 均已生成；19 个文章语音 mp3 已生成（`src/data/audio.json` 已更新）；`/articles/` 页首改为每 10 秒随机轮播一篇，档案区始终展示全部文章；无头 Chrome 验证轮播会变化；除 `/articles/` 页首随机轮播外，未改动其他布局与既有功能。
- 语音与离线验证：页面端「朗读本文」在无头 Chrome 中通过现有 FC 服务成功合成并完整播放 1/1 段（自动化测试放行自动播放；若真实浏览器拦截，界面会提示点击音频播放键，暂停/停止也可用）；PWA 已注册 Service Worker，并实测离线打开已缓存的 `/csdn/`；页脚同步时间、CSDN/GitHub 快照均显示。
- 定时 workflow 已写入并通过 YAML 解析；还没有推送执行，推送后需要（可选）在仓库 Secrets 配置 `CF_DEPLOY_HOOK_URL`，否则依赖 Git push 自动构建。若默认分支禁止 Actions 推送，请配置 Deploy Hook。

- 本次新增后已在本地验证：`npx astro build` 产出 135 页（新增 `/radio/`、`/map/`、`/year/`、`/articles/collections/` 四页；`/podcast.xml` 19 条 enclosure；sitemap 112 条；OG 图 130 张）；`/radio/` 能列出 19 期并真实播放 mp3，切期与「继续上次」续播（跳到记录时间）通过；首页「继续读」能读取 `liyenia-last-visit-v1` 并显示最近打开的条目与本机已读数；详情页滚动位置刷新后恢复（600px）；试读图灯箱左右切换、Esc 关闭并归还焦点；CSDN 题解页显示 SQL 提示条并带本机完成状态，`/sql/?ex=1661` 的「回到这篇题解」指向该题解；`/report/` SQL 面板与 `/shelf/` SQL 进度在写入 `liyenia-sql-done-v1` 后正确显示 2/15 与 13%；`/articles/` 题材筛选「死亡笔记」显示 2/19 篇；`/articles/collections/` 五条路线 14 个位置；长文详情页显示所属专题与上一篇/下一篇，相关内容优先同专题；`/notes/` 导购面板 4 组；`/map/` 节点数 109、类型与方向筛选联动、无横向溢出；`/year/` 各项汇总来自真实数据；360px 视口下新页面均无横向溢出；命令行 `random` 与 404 掷一次优先未读；搜索「死亡笔记对读」能命中两篇长文。`.claude/launch.json` 的预览服务器仍在运行，未做 git 提交或推送。
- 本轮（2026-12-28）打磨后重新验证：`npx astro build` 产出 135 页；无头 Chrome 在 1440×900 / 390×844 / 320×700 三个视口扫描 18 个关键页面（含首页、总图、电台、年度页、专题、导购、报告、书架、SQL、详情页）0 横向溢出、0 脚本错误；72 项交互断言通过（筛选/展开/随机登岸/年度图与事件/专题已读进度/题材筛选/灯箱失败态/SQL 返回与计数/清空已读/滚动恢复/相关推荐/移动导航）；总图 109 个节点在桌面与窄屏下均为 0 组标签遮挡、0 组节点互撞；生产构建 Service Worker 下断网打开 `/radio/?ep=stardust-crusaders` 返回缓存电台页；播客 RSS 含 `itunes:category`、`itunes:owner` 与 19 条 enclosure。仍未做 git 提交或推送。

### 2026-12-28 抓取对账与第二批功能（本轮）

按用户要求实现上一轮点出的全部方向（除“封湖信”外），并修抓取脚本；所有改动留在工作区，不做 git 提交或推送。

- **抓取脚本与缓存对账**：
  - `scripts/fetch-csdn.mjs` 从 `src/data/sql-practice.ts` 解析 `{slug, title, articleId}` 作为站内 SQL 题号/题名真源；文章标题中“系列前缀-题号. 题名”的题号不一致时用映射校正。缓存加载、列表刷新、正文抓取后都会执行；`--normalize-only` 不联网只修缓存标题且不覆盖 `syncedAt`。实测 `162880222` 从「1661. 每台机器」校正为「176. 第二高的薪水」，17 个 SQL 映射文章标题 0 冲突。CSDN 线上原题标题本身仍是错的，canonical 仍指向原文。
  - 新增 `scripts/normalize-xianyu.mjs`（`npm run xianyu:normalize`，已接进 `package.json` 的 `prebuild`）：只按脚本内列明的证据规则清洗 `xianyu.json`，幂等；`--check` 只检查、有待修项退出码 1。已把 `1054355097275` 描述首行“12个攻防案例”改为“26个攻防案例”（依据：试读图 01 明写“26 个 Nmap 实用案例”、试读图 07 出现“案例 12”且全文 13 页、正文写“26个真实攻防案例”）。仓库内原本没有闲鱼自动抓取脚本（详情依赖登录会话），因此清洗脚本同时作为以后重新抓取入库后的必经步骤。
- **新页面与入口**：新增 `/status/`、`/start/`、`/excerpts/` 三页；首页身份定位 panel 下加「开工路线」入口 panel；页脚加「开工路线 / 摘句册 / 体检单」链接；`sitemap.xml` 加入 `/start/` 与 `/status/`（`/excerpts/` 为 `noindex`，不进 sitemap）。
- **本机存储 key 汇总**：`liyenia-radio-done-v1`（已听完 slug 数组）、`liyenia-radio-skip-done-v1`（只播未听完开关 `'1'/'0'`）、`liyenia-sql-wrong-v1`（未订正错题）、`liyenia-excerpts-v1`（摘句数组）。都不上传、不跨设备，读写失败静默降级；清站点数据会一并丢失，重要摘句请及时导出。
- **已知源数据/设计边界**：
  - `162880222` 站内标题已按映射修正，但跳转到 CSDN 原文看到的标题仍是原作者写的 1661（正文是 176）；闲鱼 `1054355097275` 的 `xianyu.json` 已清洗，但闲鱼网页上的商品说明仍是旧文案。
  - 阅读证顶部六色条只是装饰条（0 占比栏目给最小可见宽度后归一化，偏差 <1%），卡面数字均为真实值；导出证书含最近打开文章标题，页面提示分享前留意隐私。
  - 摘句工具仅在详情页正文生效；支持鼠标/触屏与 Shift+方向键；纯键盘无法划选段落的浏览器环境受系统选区限制。
- **本轮验证**：`npx astro build` 产出 138 页；生产预览（4322）在 1440×900 / 820×1180 / 390×844 / 320×700 四个视口扫描 23 个页面（92 次加载）0 横向溢出、0 console error / pageerror；此前 72 项交互回归全过；新功能跨模块集成断言 37/37 通过（状态页真实告警、CSDN/闲鱼修正、开工路线 51 个站内链接全 200、电台已听完/只播未听完/睡前定时、摘句保存与 MD/JSON 下载、SQL 真实运行失败进错题簿并在报告显示、阅读证 SVG/PNG 下载与 0 已读禁用、地图已读灯）。各子模块另有独立测试（电台扩展 82 项、SQL 错题簿 127 项、阅读证与报告 69+ 项、摘句主套件 7 组与扩展 5 组）通过。Firefox/Safari 真机未测。

## 约定

- 内容模型是 4 个可选字段（类型 / 标签 / 日期 / 关联商品），不限制内容类型；6 个方向栏目由标签自动生成，是呈现层不是内容模型。
- 系统逐步把技术内容与叙事内容分轨呈现：笔记/仓库/技术长文在技术轨，随笔类长文在叙事轨；检索与 RSS 都能按轨筛选。
- CSDN 题解按 CSDN 实际专栏归属分组：专栏不是互斥的，同一篇可出现在多个专栏；未归入专栏的归入「未分组」；总数始终按去重后的篇数统计。镜像页 canonical 指回 CSDN 原文，CSDN 删文时保留已镜像全文并标失效。
- 页面内朗读与语音实验室共用同一个 FC 服务：文本会被送到服务商用于合成，音频只存在浏览器内存；不要把不想提交给语音服务的敏感文本放进「朗读本文」。
- SQL 练习室在浏览器内执行 SQLite，SQL、查询结果、草稿、完成进度和错题记录都不会上传；草稿与完成进度只保存在本机 `localStorage`。本地书架/已读进度/摘句/电台已听完记录也仅存 `localStorage`，不跨设备。
- PWA 的离线缓存由 Service Worker 管理，构建时自动生成新版本；清站点数据即可重置。首次访问时尚未被控制的页面未必全部进入缓存，之后访问过的页面才可离线打开。
- 闲鱼与 GitHub 两边独立，不做关联。
- 只放目录、试读、导读与闲鱼公开说明，笔记完整版仍在闲鱼。
- 视觉为工程蓝图 / 仪表盘：浅底、6 色分区、网格边框、密集排版；不做极简、不做黑白灰单一强调色。

## 长期待办

- **问湖（站内问答 / RAG）**：已约定等你有时间时再一起实现；范围、待决定项与最小原型思路记在 [docs/ROADMAP.md](docs/ROADMAP.md)，当前不擅自开工。

## License

[LICENSE](LICENSE)
