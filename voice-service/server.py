"""本地开发 / 自建服务器入口：python server.py"""
from http.server import ThreadingHTTPServer

from tts_web import TTSHandler, VOICE, MAX_CHARS

if __name__ == "__main__":
    print(f"TTS service: http://localhost:8000/api/tts  voice={VOICE}  maxChars={MAX_CHARS}")
    ThreadingHTTPServer(("0.0.0.0", 8000), TTSHandler).serve_forever()
