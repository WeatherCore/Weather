# -*- coding: utf-8 -*-
"""阿里云函数计算 FC 入口（HTTP 触发器 / 事件函数），返回二进制 mp3。

event 兼容两种常见形态：
  1) HTTP 触发器: {'body': '<json字符串>', 'isBase64Encoded': False, ...}
  2) 直接把 {'text': '...'} 作为事件传入
返回遵循 FC 的 statusCode / headers / body / isBase64Encoded 约定。
"""
import base64
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
}


def _method(event) -> str:
    if not isinstance(event, dict):
        return ""
    for key in ("httpMethod", "method"):
        if event.get(key):
            return str(event[key]).upper()
    ctx = event.get("requestContext")
    if isinstance(ctx, dict) and ctx.get("httpMethod"):
        return str(ctx["httpMethod"]).upper()
    return ""


def _json_response(code: int, payload: dict) -> dict:
    headers = dict(CORS)
    headers["Content-Type"] = "application/json; charset=utf-8"
    return {"statusCode": code, "headers": headers, "body": json.dumps(payload, ensure_ascii=False)}


def _parse_payload(event):
    if isinstance(event, (bytes, bytearray)):
        try:
            event = json.loads(bytes(event).decode("utf-8"))
        except Exception:
            return None
    if not isinstance(event, dict):
        return None

    body = event.get("body")
    if body is None:
        return event if "text" in event else None
    if event.get("isBase64Encoded"):
        try:
            body = base64.b64decode(body).decode("utf-8")
        except Exception:
            return None
    if isinstance(body, bytes):
        body = body.decode("utf-8")
    if isinstance(body, dict):
        return body
    try:
        return json.loads(body)
    except Exception:
        return None


def handler(event, context):
    if _method(event) == "OPTIONS":
        return {"statusCode": 204, "headers": CORS, "body": ""}

    # 懒加载依赖：缺 edge_tts 时返回明确错误，而不是整个函数冷启动 502。
    try:
        from edge_tts.exceptions import NoAudioReceived
        from tts_core import TTSInputError, synthesize
    except Exception as exc:
        return _json_response(500, {
            "error": "服务依赖未就绪: " + type(exc).__name__ + ": " + str(exc)[:200],
        })

    payload = _parse_payload(event)
    if payload is None:
        return _json_response(400, {"error": "请求格式错误，需要 JSON body 里含 text 字段"})

    try:
        audio = synthesize(payload.get("text", ""))
    except TTSInputError as exc:
        return _json_response(400, {"error": str(exc)})
    except NoAudioReceived:
        return _json_response(400, {"error": "这段文字无法合成，请换一段或删掉特殊符号后重试"})
    except Exception as exc:
        return _json_response(500, {
            "error": "合成失败: " + type(exc).__name__ + ": " + str(exc)[:200],
        })

    headers = dict(CORS)
    headers["Content-Type"] = "audio/mpeg"
    return {
        "statusCode": 200,
        "headers": headers,
        "body": base64.b64encode(audio).decode("ascii"),
        "isBase64Encoded": True,
    }
