# 湖层（隐藏层）设计说明与实现约定

本文件记录了湖层各批实现的共同设计契约与审美规范：第二批 9 个奇思妙想 + 石琴，以及第三批 10 个想法，**均已按此规范全部实现并通过生产构建（149 页、0 警告）与无头 Chrome 验收（2026-12-28）**。使用说明与页面清单见 `README.md` 的功能一览各节。

## 1. Design Read 与三档旋钮

- **Design Read**：个人文学档案站的「湖下隐藏层」，面向重读与发现的人；语言是工程蓝图的骨架 + 水、雾、星图的留白，不是游戏 UI 面板堆砌。
- **Dials**：`DESIGN_VARIANCE = 7`（非对称分栏、舞台感，但结构规整）、`MOTION_INTENSITY = 4`（克制的水纹/淡入/雾散，禁无限循环炫光与闪烁）、`VISUAL_DENSITY = 4`（比仪表盘松一档，正文可读）。
- **与全站既有风格的关系**：保留方角（`border-radius: 0`，月亮/圆点/水纹等几何圆除外）、1px 边框与角标、等宽小标签（`var(--mono)`）、浅蓝网格底。新页面样式**一律新建独立 CSS 文件**（在页面/组件 frontmatter `import`），**不要改 `src/styles/global.css`**，避免并行冲突与全局污染。

## 2. 色彩与字体（只用项目已有字体栈，不引外链字体）

- 深湖底（舞台/夜空/水下）：`#081524` / `#0b1e36` / `#122a44`；主文字 `#eaf3ff`；次文字 `#b6c9de`（对比度均 > 4.5:1）；强调浅青 `#9fe0ff`（焦点环/连线/刻度，对比度 > 11:1）。
- 浅纸面（通知书、毕业证、剪报纸、陈列标签）：`#f6f9fc` / `#ffffff`；正文 `var(--ink)` `#1a2634`；次文字 `#42536a`；边框 `var(--line)` `#b9c7d9`。
- 每页**只锁一个主强调色**（蓝图青 `--ops #185fa5`、深湖紫 `--air #534ab7`、湖墨绿 `--lng #0f6e56` 三选一作为 accent；六栏目色只用于六个方向本身的图例/节点标识，不做彩虹按钮）。
- 字体：标题/诗句/通知书用 `var(--serif)`；正文与按钮用 `var(--sans)`；编号、坐标、状态读数用 `var(--mono)`。**不使用 Fraunces / Instrument Serif，不用 emoji 当功能图标**（箭头 ← → ↝ 与几何符号 ▶ ▾ 可保留作站内既有记号）。
- 页面可见文案**不使用 em dash `—`**（用 `·`、逗号、破折号中文双横线 `——` 也不用；统一用 `·` 或冒号）。中文语境自然的短句，不 AI 腔、不虚构数字。

## 3. 可访问性与动效底线（ui-ux-pro-max）

- 正文对比度 ≥ 4.5:1，大字 ≥ 3:1；按钮文字在填充色上 ≥ 4.5:1；深色舞台上焦点环用 `#9fe0ff`，浅底用 `var(--ops)`。
- 触控/键盘目标 ≥ 32px（移动端关键按钮 ≥ 40px）；所有 `icon`/符号按钮给可读 `aria-label`；切换按钮用 `aria-pressed` 或原生 checkbox。
- 所有循环/位移动画在 `@media (prefers-reduced-motion: reduce)` 下静止，并保证静态帧完整可读。Canvas 动画在页面隐藏（`document.hidden`）或滚出视口（`IntersectionObserver`）时停止 `requestAnimationFrame`。
- 所有键盘快捷键：遇到 `input / textarea / select / [contenteditable]`、命令行打开（`.cmd-backdrop.open`）、灯箱打开（`body.trial-lightbox-open`）时**一律让位**；`m` / 空格 / 方向键不劫持 Ctrl/Cmd/Alt 组合键，不阻止用户正常滚动（除非焦点在明确的慢读控件或用户已开启慢读且不在输入框）。声音类（石琴）只有在**用户点击或按键手势**后才创建/恢复 `AudioContext`，不自动播放。
- 320 / 390 / 820 / 1440 宽度无横向溢出；长句 `overflow-wrap: anywhere`；SVG 图表配等价文本或列表。
- 本机数据一律只存 `localStorage` 并 try/catch；URL 参数（分享链接）解码必须做长度/结构/字段校验；把外部字符串放进 DOM 一律用 `textContent` / `createElement`，不用 `innerHTML` 拼接用户输入。

## 4. 路由与可见性

| 路由 | 功能 | 顶栏/页脚/sitemap | `noindex` |
|---|---|---|---|
| `/academy/` | 湖心学院（入学通知书 + 阅读画像 + 彩蛋清单 + 可分享毕业证） | **隐藏**（只在 `/map/` 浮岛、命令行彩蛋/直接链接出现） | 是 |
| `/sunken/` | 湖底陈列室（已下架/被排除的笔记与 31 个仓库 + `_template.md` + 规则） | **隐藏**（命令行 `dive` 进入） | 是 |
| `/map/` | 湖岸总图：条件浮岛 / 水纹、天气与月相水面、已读脚印 + 只看未读、岸石琴 | 顶栏已有「总图」 | 否 |
| `/articles/play/` | 剪报机 / 拼贴诗 | `/articles/` 页头入口 + 页脚 + sitemap | 否 |
| `/articles/constellation/` | 湖上星座（共享词句星图） | `/articles/` 页头入口 + 页脚 + sitemap | 否 |
| `/bottle/` | 一句话的漂流瓶（`?p=` 链接续写） | 页脚 + 剪报/星座互链；**不进 sitemap** | 是 |
| `404.html` | 404 雾中湖岸：岸石琴、彩蛋标记 | 原有入口 | 是 |

## 5. 共享模块（已就绪，直接 import）

- `src/lib/easter-eggs.ts`：`markEgg(id)`（返回是否新解锁）、`getEggs()`、`EASTER_EGGS`（含 id：`404`、`sunken`、`radio`、`sql`、`lightbox`、`stone-chime`、`moon`、`collage`、`constellation`、`slow-read`、`bottle`、`academy`）。
  - **内联脚本**（如 `<script define:vars>`、`<script is:inline>`）不能 import：用 `document.dispatchEvent(new CustomEvent('lake:request-egg', { detail: { id: 'sunken' } }))`，由 BaseLayout 统一调用 `markEgg`。
  - 模块脚本可直接 `import { markEgg } from '.../lib/easter-eggs'`。
- `src/lib/lake-progress.ts`：`computeAcademyProgress`（纯函数）与 `readAcademyProgress(totals, runnableSqlSlugs)`。解锁条件（满足其一）：110 条中本机已读 ≥ 55；或 19 篇长文全部已读且可运行 SQL 完成 ≥ 8。`LakeTotals = { note, repo, article, csdn, sqlRunnable }`。
- `src/lib/bottle.ts`：`BottlePayload { v:1, seedSlug?, lines: string[] }`、`encodeBottle`、`decodeBottle`、`appendBottleLine`、`validateBottleLine`、`BOTTLE_PARAM = 'p'`、常量上限（12 句、每句 2–80 字）。
- `src/lib/weather-moon.ts`：`HUNAN_CITIES`（默认长沙）、`computeMoon(nowMs)`、`moonDiscInnerSvg(moon)`、`weatherCodeInfo`、`fetchLakeWeather(cityId, { force })`（15 分钟 session 缓存、8s 超时、失败返回 `null`）、`formatLakeWeatherLine(reading, moon)`、`buildOpenMeteoUrl`。
- `src/lib/sentences.ts`：`buildSentenceBank(articles)`、`composeDreamLine(bank, rng)`（从真实句子拼梦话，带来源）、`pickArticleEnding(articles, rng)`（文章结尾一句，带来源）、`extractArticleSentences`。
- `src/data/github.ts`：新增 `filteredRepos`（31 个被过滤仓库，含 `filter: { code, label, rule }`、`html_url`；**无站内详情页，勿链 `/github/<name>/`**）与 `repoFilterRule`。`excludedIds`（2 个）在 `src/data/notes.ts` 导出。

## 6. 本机存储 key（既有，不另起冲突）

- 已读：`liyenia-read-v1`（数组 `{kind,id,title,url,seenAt}`，kind ∈ `csdn|note|repo|article`）
- 书架：`liyenia-shelf-v1`；最近打开：`liyenia-last-visit-v1`
- SQL 完成：`liyenia-sql-done-v1`（slug 数组；可运行 15 道）；SQL 错题：`liyenia-sql-wrong-v1`
- 电台已听完：`liyenia-radio-done-v1`；彩蛋：`liyenia-eggs-v1`（id 数组）

## 7. 第三批湖层设计基调（10 个新想法，用户授权审美统筹）

总原则：**越是「仪式 / 信 / 声音 / 时间」类功能，界面越要做减法**。能用一条线、一枚印章、一段间距说清楚的，不再加解释段落；方角与细网格底是骨架，材质靠纸的折痕、水的水痕、石磬的余音、发条的刻度来表达。

- **页级 accent 锁定**：
  - 湖声 / 听湖海面 / 翻湖：湖蓝 `--ops` 或浅青 `#9fe0ff`（深水舞台）单色系深浅变化，不叠彩虹色。
  - 未读信 `/inbox/`、今日信 `/daily-letter/`：信纸白 + 湖蓝墨水 `--ops` 单色，邮戳/折痕只做几何细节；无红点角标、无任务进度条。
  - 毕业证核验 `/verify/`：湖蓝/墨绿「与链接一致」印 vs 水渍赭红「这张证被水泡过」印（双线方章 + 透明印泥感，不靠底色大红大绿块）。
  - 旧机器陈列架 `/github/shelf/`：冷蓝图纸底 + 琥珀铜棕 `--jav` 单 accent 铭牌，终端屏内部才用深墨绿磷光屏 `#0d1e18`（仅屏幕区域）；**绝不出现编造输出**。
  - 失物招领 `/lost-and-found/`：白档案纸 + 邮戳章（`--jav` 或 `--ops` 单主色，印章只做点缀文字与细双线框）；404 记忆只做增量雨雾、满月亮度与虚线淡脚印，不改 404 原布局。
  - 朗读会 `/listening/`：全页文案只写 `<h1>`「今晚，把湖读完。」；`.listening` 内 19 个 `<button>` 就是全部按钮（不播控条多放按钮，用 `<input type="range">` 当总时长条，点当前块切暂停/继续）；字幕跟读用真实句长节奏估算，标 `≈`（title/aria 说明估算非对轴），慢读雾用 blur 渐变，reduced-motion 下静止可读。
- **新增的共用约定**：
  - `src/lib/excerpts.ts` 的 `ExcerptKind` 已扩为 `'article' | 'csdn' | 'repo' | 'note'`，「翻湖」对任意来源「留下」都可调用 `addExcerpt` 进 `/excerpts/`（`note` 显示「笔记试读」）。
  - `localStorage['liyenia-last-section']` 由 BaseLayout 在点击方向页链接或访问 `/sections/<slug>/` 时写入，供 404 在对应岸点画 `::after` 虚线淡脚印（不改变岸点 `getBoundingClientRect()`，不影响石琴点击）。
  - 新存储 key（全部本机、可丢）：`liyenia-daily-letter-read`（今日已读日期 key）、`liyenia-inbox-opened-v1`（未读信已拆 signature 数组）、`liyenia-404-last-v1`（404 上次天气/月相快照）、`liyenia-listening-v1`（朗读会最近听到位置）、`liyenia-flip-order-v1`（翻湖 session 内洗牌顺序，sessionStorage）、`liyenia-weather-city`（天气城市 id，非位置坐标轨迹）。
