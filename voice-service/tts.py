# -*- coding: utf-8 -*-
"""
文字转语音小脚本：自动用文字前半部分作为 mp3 文件名

用法:
    # 1. 参数模式（最常用）
    python tts.py "今天我们来看一道关于贪心算法的题目。题目要求我们安排最多的活动。"

    # 2. 不带参数，交互输入
    python tts.py
    > 请输入要转换的文字: ...

    # 3. 顺便换音色（可选）
    python tts.py "文字..." --voice zh-CN-XiaoxiaoNeural
"""

import re
import subprocess
import sys
import time
from pathlib import Path

try:
    import edge_tts
except ImportError:
    print("未检测到 edge-tts，正在自动安装（pip install edge-tts），请稍候...")
    r = subprocess.run([sys.executable, "-m", "pip", "install", "edge-tts"])
    if r.returncode != 0:
        print("自动安装失败，请首先手动执行一遍: pip install edge-tts")
        sys.exit(1)
    import edge_tts

DEFAULT_VOICE = "zh-CN-YunxiNeural"
OUT_DIR = Path(__file__).resolve().parent  # 音频输出到脚本所在目录


def synthesize_bytes(text: str, voice: str = DEFAULT_VOICE, proxy: str | None = None) -> bytes:
    """把文字合成为 mp3 字节流（不落盘），供 Web 服务 / 云函数复用。"""
    import asyncio

    async def _run() -> bytes:
        out = bytearray()
        communicate = edge_tts.Communicate(text, voice, proxy=proxy)
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio" and chunk.get("data"):
                out.extend(chunk["data"])
        return bytes(out)

    return asyncio.run(_run())


def make_prefix(text: str) -> str:
    """取文字前半部分，只保留中文/字母/数字，最长 30 字，作为文件名前缀"""
    half = text[: max(1, len(text) // 2)]
    prefix = re.sub(r"[^\w\u4e00-\u9fff]", "", half)[:30]
    return prefix or "tts_" + time.strftime("%H%M%S")


def unique_path(prefix: str) -> Path:
    p = OUT_DIR / f"{prefix}.mp3"
    n = 2
    while p.exists():
        p = OUT_DIR / f"{prefix}-{n}.mp3"
        n += 1
    return p


def main() -> int:
    args = sys.argv[1:]
    voice = DEFAULT_VOICE
    words: list[str] = []
    i = 0
    while i < len(args):
        if args[i] in ("-v", "--voice") and i + 1 < len(args):
            voice = args[i + 1]
            i += 2
        else:
            words.append(args[i])
            i += 1

    text = " ".join(words).strip() if words else input("请输入要转换的文字: ").strip()
    if not text:
        print("没有输入文字，退出")
        return 1

    out = unique_path(make_prefix(text))
    print(f"正在合成 -> {out.name}  (音色: {voice})")
    try:
        edge_tts.Communicate(text, voice).save_sync(str(out))
    except Exception as e:
        print("合成失败:", e)
        return 2
    print(f"完成: {out}  ({out.stat().st_size} 字节)")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
