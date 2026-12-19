# -*- coding: utf-8 -*-
"""HTTP 接口：POST /api/tts 接收文字，直接返回 mp3 二进制。服务器不落盘。"""
from __future__ import annotations

import json
import threading
import time
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler

from edge_tts.exceptions import NoAudioReceived

from tts_core import MAX_CHARS, TTSInputError, VOICE, synthesize

RATE_PER_MIN = 5
_hits: dict[str, deque[float]] = defaultdict(deque)
_lock = threading.Lock()


def _rate_ok(ip: str) -> bool:
    now = time.time()
    with _lock:
        q = _hits[ip]
        while q and q[0] <= now - 60:
            q.popleft()
        if len(q) >= RATE_PER_MIN:
            return False
        q.append(now)
        return True


class TTSHandler(BaseHTTPRequestHandler):
    server_version = "VoiceLabTTS/1.0"

    def _send(self, code: int, body: bytes, content_type: str, extra: dict | None = None) -> None:
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
        for key, value in (extra or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, code: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._send(code, body, "application/json; charset=utf-8")

    def do_OPTIONS(self) -> None:
        self._send(204, b"", "text/plain")

    def do_GET(self) -> None:
        self._json(200, {"ok": True, "voice": VOICE, "maxChars": MAX_CHARS})

    def do_POST(self) -> None:
        ip = self.client_address[0] if self.client_address else "unknown"
        if not _rate_ok(ip):
            self._json(429, {"error": "请求太频繁，请稍后再试"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > 1_000_000:
            self._json(400, {"error": "请求体无效"})
            return
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            text = payload.get("text", "")
        except (UnicodeDecodeError, json.JSONDecodeError, AttributeError):
            self._json(400, {"error": "JSON 格式错误"})
            return
        try:
            audio = synthesize(text)  # 音色固定 Xiaoxiao，不接受访客指定
        except TTSInputError as exc:
            self._json(400, {"error": str(exc)})
            return
        except NoAudioReceived:
            self._json(400, {"error": "这段文字无法合成，请换一段或删掉特殊符号后重试"})
            return
        except Exception:
            import traceback
            traceback.print_exc()  # 仅写服务端日志，不泄露给访客
            self._json(502, {"error": "语音合成失败，请稍后重试"})
            return
        self._send(200, audio, "audio/mpeg", {"X-Voice": VOICE})

    def log_message(self, fmt: str, *args) -> None:
        pass
