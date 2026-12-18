---
title: 示例标题（改成你自己的）
type: article
track: tech
tags: [踩坑复盘]
date: 2026-12-15
relatedProduct: 1105697188354
summary: 一句话说明这篇讲什么
---

这是一份模板，不会被展示（下划线开头的文件会被过滤）。

复制成 `my-first-post.md`，改掉上面的 frontmatter，正文用 Markdown 写，就会自动出现在「原创长文」板块和 `/articles/my-first-post/`。

字段：`type`（类型）、`tags`（标签）、`date`（日期）、`relatedProduct`（关联商品 id）都可选；
`track` 可选 `tech`（技术轨）或 `narrative`（叙事轨），不写时 `type: 随笔` 归叙事，其余归技术。

新文章会自动进入：全站检索、首页可钻矩阵之外的文章列表、命令行（`ls articles` / `open`）、随机漫游、时间线与三个 RSS。
分享卡由构建时自动生成的 `/og/article-<slug>.png` 提供。

想给文章加预生成语音版（可选，不进每次构建）：

```bash
python scripts/gen-article-audio.py            # 只补缺失的
python scripts/gen-article-audio.py --force    # 全部重生成
```

没有预生成语音的文章，文章页仍提供浏览器本机朗读作为兜底；语音实验室 `/voice/` 可朗读任意文字。
