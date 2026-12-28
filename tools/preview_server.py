#!/usr/bin/env python3
"""Local preview server for the DocSign Premium working copy.

This server is a QA-only harness. It serves the redesigned static frontend and
answers the auth/payment endpoints with deterministic preview responses so the
UI can be tested without touching production data. The production backend is
NOT modified and NOT proxied for write operations.

Run:  python tools/preview_server.py --port 4173
"""
from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import secrets
import threading
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent.parent

# Real public response shape of GET https://docsign.kz/egovmobile/deeplink (audited 2026-12-28).
PREVIEW_EGOV_DEEPLINK = "https://m.egov.kz/mobileSign/?link=https://docsign.kz/mgovSign"

MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".ico": "image/x-icon",
}

PREVIEW_DASHBOARD = """<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Личный кабинет — локальный предпросмотр DocSign</title>
<style>
  :root{color-scheme:light}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;
    font:16px/1.55 'Segoe UI',system-ui,sans-serif;color:#4b1029;
    background:radial-gradient(900px 520px at 82% 12%,#f3cfd0 0,transparent 60%),linear-gradient(135deg,#fff7f4,#ffeaea)}
  main{max-width:620px;padding:40px;border-radius:32px;background:rgba(255,255,255,.72);
    border:1px solid rgba(255,255,255,.9);box-shadow:0 30px 80px rgba(75,16,41,.16);backdrop-filter:blur(18px)}
  .eyebrow{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:99px;
    background:rgba(141,18,56,.09);font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
  h1{font-size:clamp(30px,5vw,42px);line-height:1.05;letter-spacing:-.04em;margin:22px 0 14px}
  p{margin:0 0 14px;color:#684753}
  a.btn{display:inline-flex;align-items:center;gap:10px;margin-top:16px;padding:14px 24px;border-radius:99px;
    color:#fff;text-decoration:none;font-weight:700;background:linear-gradient(135deg,#a1153f,#6e0d2f);
    box-shadow:0 14px 30px rgba(141,18,56,.28)}
  code{background:rgba(75,16,41,.08);padding:2px 7px;border-radius:6px;font-size:.9em}
</style></head><body><main>
  <span class="eyebrow">Локальный предпросмотр</span>
  <h1>Вход выполнен в демо-режиме</h1>
  <p>Здесь в production открывается существующий личный кабинет DocSign. В этой рабочей копии
  переработан только публичный фронтенд (лендинг и тарифы), а backend и кабинет не изменялись.</p>
  <p>Маршрут <code>/user/dashboard?user_id=…</code> и вся логика авторизации сохранены.</p>
  <a class="btn" href="/">← Вернуться на лендинг</a>
</main></body></html>"""


class PreviewHandler(BaseHTTPRequestHandler):
    server_version = "DocSignPreview/1.0"

    def log_message(self, fmt: str, *args) -> None:  # concise console output
        print("[preview] " + (fmt % args))

    # ---------- helpers ----------
    def _send(self, status: int, body: bytes, content_type: str, extra: dict | None = None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Cache-Control", "no-store" if self.path.startswith("/static/") else "no-cache")
        if extra:
            for k, v in extra.items():
                self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, status: int, payload: dict, extra: dict | None = None) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers = {"X-DocSign-Preview": "1"}
        if extra:
            headers.update(extra)
        self._send(status, data, "application/json; charset=utf-8", headers)

    def _read_json(self) -> dict | None:
        try:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length) if length else b"{}"
            return json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return None

    def _serve_file(self, path: Path) -> None:
        try:
            resolved = path.resolve()
            resolved.relative_to(ROOT)
        except (ValueError, OSError):
            self._json(HTTPStatus.NOT_FOUND, {"detail": "Not Found"})
            return
        if not resolved.is_file():
            self._json(HTTPStatus.NOT_FOUND, {"detail": "Not Found"})
            return
        ctype = MIME.get(resolved.suffix.lower()) or mimetypes.guess_type(resolved.name)[0] or "application/octet-stream"
        self._send(HTTPStatus.OK, resolved.read_bytes(), ctype)

    # ---------- HTTP ----------
    def do_HEAD(self) -> None:
        self.do_GET()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        route = parsed.path

        if route in ("/", "/index.html"):
            return self._serve_file(ROOT / "index.html")
        if route in ("/tariffs", "/tariffs/", "/tariffs.html"):
            return self._serve_file(ROOT / "tariffs.html")
        if route.startswith("/static/"):
            return self._serve_file(ROOT / route.lstrip("/"))

        if route == "/egovmobile/deeplink":
            return self._json(HTTPStatus.OK, {"deeplink": PREVIEW_EGOV_DEEPLINK})

        if route == "/tariffs/api/check-auth":
            return self._json(HTTPStatus.UNAUTHORIZED, {"detail": "unauthorized"})

        if route == "/tariffs/check-status":
            return self._json(HTTPStatus.OK, {"status": "none", "preview": True})

        if route == "/user/dashboard":
            body = PREVIEW_DASHBOARD.encode("utf-8")
            return self._send(HTTPStatus.OK, body, "text/html; charset=utf-8", {"X-DocSign-Preview": "1"})

        if route == "/docs":
            self.send_response(HTTPStatus.FOUND)
            self.send_header("Location", "https://docsign.kz/docs")
            self.end_headers()
            return

        if route == "/favicon.ico":
            return self._serve_file(ROOT / "static" / "assets" / "favicon.svg")

        # Unknown static probes mirror the audited production JSON 404.
        return self._json(HTTPStatus.NOT_FOUND, {"detail": "Not Found"})

    def do_POST(self) -> None:
        route = urlparse(self.path).path

        if route == "/get":
            nonce = base64.b64encode(secrets.token_bytes(24)).decode("ascii")
            self.server.preview_nonces.add(nonce)
            return self._json(HTTPStatus.OK, {"nonce": nonce})

        if route == "/check":
            payload = self._read_json()
            if not payload or not payload.get("signature") or not payload.get("nonce"):
                return self._json(HTTPStatus.BAD_REQUEST, {"detail": "nonce and signature are required"})
            # Real signature validation happens on the production backend.
            # Preview mode accepts any signature produced by the local NCALayer flow.
            return self._json(HTTPStatus.OK, {"user_id": 4242})

        if route in ("/tariffs/api/create-payment", "/tariffs/api/update-subscription"):
            return self._json(HTTPStatus.UNAUTHORIZED, {"detail": "unauthorized"})

        return self._json(HTTPStatus.NOT_FOUND, {"detail": "Not Found"})


class PreviewServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 128  # default is 5: browsers opening many files at once got refused

    def __init__(self, addr, handler):
        super().__init__(addr, handler)
        self.preview_nonces: set[str] = set()
        self.lock = threading.Lock()


def main() -> None:
    parser = argparse.ArgumentParser(description="DocSign Premium local preview server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=4173)
    args = parser.parse_args()
    os.chdir(ROOT)
    httpd = PreviewServer((args.host, args.port), PreviewHandler)
    print(f"DocSign Premium preview: http://{args.host}:{args.port}")
    print("Preview endpoints are mocked locally. Production is not modified.")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping preview server.")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
