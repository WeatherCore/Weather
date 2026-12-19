#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把阿里云函数计算所需文件打成 voice-aliyun-fc.zip（在项目根目录生成）。"""
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "voice-aliyun-fc.zip"

SRC = ROOT / "voice-service"
FILES = ["tts.py", "tts_core.py", "tts_web.py", "requirements.txt"]

with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
    for name in FILES:
        z.write(SRC / name, name)
    z.write(SRC / "main.py", "main.py")

print(f"created {OUT} ({OUT.stat().st_size} bytes)")
