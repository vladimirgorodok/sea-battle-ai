#!/usr/bin/env python3
"""Локальный Silero TTS-сервер для «Морского боя с характером».

Запуск:
    pip install -r requirements.txt
    python server/silero_tts.py

API:
    GET  /health         -> {"ok": true}
    POST /tts            -> аудио (wav)
         тело: {"text": "Привет", "voice": "baya"}

Переменные окружения:
    SILERO_HOST  (по умолчанию 127.0.0.1)
    SILERO_PORT  (по умолчанию 8765)
    SILERO_MODEL (по умолчанию v4_ru)
    SILERO_RATE  (по умолчанию 48000)

Этот сервер не обязателен: при его отсутствии игра озвучивает реплики
голосом браузера (Web Speech API).
"""

import io
import json
import os
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:
    import torch
except ImportError:
    print("Не установлен torch. Выполни: pip install -r requirements.txt", file=sys.stderr)
    raise

HOST = os.environ.get("SILERO_HOST", "127.0.0.1")
PORT = int(os.environ.get("SILERO_PORT", "8765"))
MODEL_ID = os.environ.get("SILERO_MODEL", "v4_ru")
SAMPLE_RATE = int(os.environ.get("SILERO_RATE", "48000"))

ALLOWED_VOICES = {"baya", "aidar", "eugene", "kseniya", "xenia"}
MAX_TEXT = 600

print("Загружаю Silero TTS (первый запуск может скачать модель)...", file=sys.stderr)
model, _example_text = torch.hub.load(
    repo_or_dir="snakers4/silero-models",
    model="silero_tts",
    language="ru",
    speaker=MODEL_ID,
)
model.to(torch.device("cpu"))


def clean_text(text: str) -> str:
    text = re.sub(r"[*_`#]+", "", str(text or ""))
    text = re.sub(r"\s+", " ", text).strip()
    return text[:MAX_TEXT]


class Handler(BaseHTTPRequestHandler):
    server_version = "SileroTTS/1.0"

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path.rstrip("/") in ("", "/health"):
            self._json(200, {"ok": True, "model": MODEL_ID, "voices": sorted(ALLOWED_VOICES)})
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self):
        if self.path.rstrip("/") != "/tts":
            self._json(404, {"error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(min(length, 65536))
            data = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            self._json(400, {"error": "bad json"})
            return

        text = clean_text(data.get("text"))
        if not text:
            self._json(400, {"error": "empty text"})
            return
        voice = str(data.get("voice") or "baya").lower()
        if voice not in ALLOWED_VOICES:
            voice = "baya"

        try:
            buffer = io.BytesIO()
            model.save_wav(text=text, speaker=voice, sample_rate=SAMPLE_RATE, audio_path=buffer)
            audio = buffer.getvalue()
        except Exception as exc:  # noqa: BLE001
            self._json(500, {"error": str(exc)})
            return

        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(audio)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(audio)

    def log_message(self, fmt, *args):  # тише в консоли
        sys.stderr.write("[silero] " + (fmt % args) + "\n")


if __name__ == "__main__":
    print(f"Silero TTS слушает http://{HOST}:{PORT}/tts", file=sys.stderr)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
