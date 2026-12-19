#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成原创长文的预置语音版（静态 mp3），并更新 src/data/audio.json。

用法:
    python scripts/gen-article-audio.py            # 生成缺失的音频
    python scripts/gen-article-audio.py --force    # 全部重新生成
    python scripts/gen-article-audio.py --only slug1,slug2
    TTS_VOICE=zh-CN-YunxiNeural python scripts/gen-article-audio.py  # 换音色

音频输出到 public/audio/articles/<slug>.mp3；manifest 为 文章slug -> /audio/articles/<slug>.mp3 的映射。
需要 edge-tts（pip install edge-tts）。这是内容生成脚本，不属于每次构建。
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import ssl
import sys
import urllib.request
from pathlib import Path

try:
    import edge_tts
    import edge_tts.communicate as edge_communicate
except ImportError:
    print("未安装 edge-tts，请先执行: pip install edge-tts", file=sys.stderr)
    sys.exit(1)

ROOT = Path(__file__).resolve().parent.parent
ARTICLES_DIR = ROOT / "src" / "articles"
OUT_DIR = ROOT / "public" / "audio" / "articles"
MANIFEST = ROOT / "src" / "data" / "audio.json"
DEFAULT_VOICE = "zh-CN-XiaoxiaoNeural"
VOICE = os.environ.get("TTS_VOICE", DEFAULT_VOICE)

# edge-tts 默认只信任 certifi；本机若走系统代理（带代理自签 CA），会报 TLS 校验失败。
# 改用系统信任库；确有需要时 TTS_INSECURE=1 才降级为不校验证书（不推荐）。
if os.environ.get("TTS_INSECURE") == "1":
    edge_communicate.SSL_CTX = ssl._create_unverified_context()
else:
    edge_communicate.SSL_CTX = ssl.create_default_context()

# 自动沿用系统/环境代理（Windows 注册表代理、HTTPS_PROXY 等）。
_proxies = urllib.request.getproxies()
PROXY = os.environ.get("HTTPS_PROXY") or os.environ.get("HTTP_PROXY") or _proxies.get("https") or _proxies.get("http")
if PROXY and "://" not in PROXY:
    PROXY = "http://" + PROXY


def frontmatter_value(text: str, key: str) -> str:
    if not text.startswith("---"):
        return ""
    end = text.find("\n---", 3)
    if end < 0:
        return ""
    block = text[3:end]
    m = re.search(rf"^{key}\s*:\s*(.+)$", block, flags=re.M)
    if not m:
        return ""
    return m.group(1).strip().strip('"').strip("'")


def strip_frontmatter(text: str) -> str:
    return re.sub(r"^---\r?\n[\s\S]*?\r?\n---\r?\n?", "", text, count=1)


def markdown_to_speech(md: str) -> str:
    """把 Markdown 变成适合朗读的连续文本：去代码块/图片/链接目标/HTML/标记符号。"""
    md = strip_frontmatter(md)
    md = re.sub(r"```[\s\S]*?```", " ", md)
    md = re.sub(r"`([^`]*)`", r"\1", md)
    md = re.sub(r"!\[([^\]]*)\]\([^)]*\)", r"\1", md)
    md = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", md)
    md = re.sub(r"<[^>]+>", " ", md)
    md = re.sub(r"^#{1,6}\s*", "", md, flags=re.M)
    md = re.sub(r"^\s*[-*+]\s+", "", md, flags=re.M)
    md = re.sub(r"^\s*\d+\.\s+", "", md, flags=re.M)
    md = re.sub(r"^\s*>\s?", "", md, flags=re.M)
    md = re.sub(r"^\s*[-*_]{3,}\s*$", " ", md, flags=re.M)
    md = re.sub(r"[*_~]+", "", md)
    md = re.sub(r"[ \t]+", " ", md)
    md = re.sub(r"\n{3,}", "\n\n", md)
    return md.strip()


def load_manifest() -> dict[str, str]:
    if MANIFEST.exists():
        try:
            return json.loads(MANIFEST.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            return {}
    return {}


async def synth(slug: str, text: str) -> None:
    out = OUT_DIR / f"{slug}.mp3"
    tmp = out.with_suffix(".mp3.part")
    communicate = edge_tts.Communicate(text, VOICE, proxy=PROXY, connect_timeout=20, receive_timeout=90)
    await communicate.save(str(tmp))
    tmp.replace(out)


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="忽略已有音频，全部重新生成")
    parser.add_argument("--only", default="", help="只生成指定 slug，逗号分隔")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for stale in OUT_DIR.glob("*.mp3.part"):
        if stale.stat().st_size == 0:
            stale.unlink()
    manifest = load_manifest()
    only = {s.strip() for s in args.only.split(",") if s.strip()}

    files = sorted(p for p in ARTICLES_DIR.glob("*.md") if not p.name.startswith("_"))
    targets = [p for p in files if not only or p.stem in only]
    if not targets:
        print("没有匹配要生成的文章。")
        return 0

    for path in targets:
        slug = path.stem
        out = OUT_DIR / f"{slug}.mp3"
        rel = f"/audio/articles/{slug}.mp3"
        if out.exists() and not args.force:
            manifest[slug] = rel
            print(f"skip  {slug}（已存在）")
            continue
        raw = path.read_text(encoding="utf-8")
        title = frontmatter_value(raw, "title") or slug
        body = markdown_to_speech(raw)
        # 标题先行，然后正文；句号分隔让停顿自然。
        speak_text = f"{title}。\n{body}"
        print(f"tts   {slug}（{len(speak_text)} 字符，音色 {VOICE}）…", flush=True)
        for attempt in range(1, 4):
            try:
                await synth(slug, speak_text)
                manifest[slug] = rel
                size = out.stat().st_size
                print(f"ok    {slug} → {out.relative_to(ROOT)}（{size / 1024:.0f} KB）", flush=True)
                break
            except Exception as exc:  # noqa: BLE001
                print(f"retry {slug} ({attempt}/3): {exc}", flush=True)
                if attempt == 3:
                    print(f"FAIL  {slug}，已跳过；重新运行本脚本会继续补。", file=sys.stderr, flush=True)
                else:
                    await asyncio.sleep(2 * attempt)
        MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")

    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
