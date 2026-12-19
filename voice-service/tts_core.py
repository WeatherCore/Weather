# -*- coding: utf-8 -*-
"""语音合成内核：供本地服务 / 云函数共用，复用 tts.py 的合成函数。"""
from __future__ import annotations

import os
import ssl
import urllib.request

import edge_tts.communicate as edge_communicate

from tts import synthesize_bytes

VOICE = "zh-CN-XiaoxiaoNeural"            # 朗读模块固定音色
MAX_CHARS = int(os.environ.get("TTS_MAX_CHARS", "800"))

# 与 scripts/gen-article-audio.py 一致：默认用系统信任库；TTS_INSECURE=1 才降级。
if os.environ.get("TTS_INSECURE") == "1":
    edge_communicate.SSL_CTX = ssl._create_unverified_context()
else:
    edge_communicate.SSL_CTX = ssl.create_default_context()

_proxies = urllib.request.getproxies()
PROXY = (
    os.environ.get("HTTPS_PROXY")
    or os.environ.get("HTTP_PROXY")
    or _proxies.get("https")
    or _proxies.get("http")
)
if PROXY and "://" not in PROXY:
    PROXY = "http://" + PROXY


class TTSInputError(ValueError):
    pass


def validate(text: str) -> str:
    text = (text or "").strip()
    if not text:
        raise TTSInputError("文字不能为空")
    if len(text) > MAX_CHARS:
        raise TTSInputError(f"文字过长，最多 {MAX_CHARS} 字")
    return text


def synthesize(text: str) -> bytes:
    audio = synthesize_bytes(validate(text), VOICE, proxy=PROXY)
    if not audio:
        raise RuntimeError("未产生音频数据")
    return audio
