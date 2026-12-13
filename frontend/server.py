"""Dedicated Frontend Web Server for NAANPOS (port 3000) with /api proxy to Backend (port 8000)."""

from __future__ import annotations

import mimetypes
import os
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

FRONTEND_DIR = Path(__file__).resolve().parent
BACKEND_URL = os.environ.get("NAANPOS_BACKEND_URL", "http://127.0.0.1:8000").rstrip("/")
FRONTEND_HOST = os.environ.get("NAANPOS_FRONTEND_HOST", "127.0.0.1")
FRONTEND_PORT = int(os.environ.get("NAANPOS_FRONTEND_PORT", "3000"))

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")


class NaanPOSFrontendHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(FRONTEND_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def _proxy_to_backend(self, method: str) -> None:
        target_url = f"{BACKEND_URL}{self.path}"
        content_length = int(self.headers.get("Content-Length", "0") or "0")
        body = self.rfile.read(content_length) if content_length > 0 else None

        headers = {}
        if self.headers.get("Content-Type"):
            headers["Content-Type"] = self.headers["Content-Type"]
        if self.headers.get("Accept"):
            headers["Accept"] = self.headers["Accept"]

        req = urllib.request.Request(target_url, data=body, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                resp_body = resp.read()
                self.send_response(resp.status)
                for k in ("Content-Type", "Content-Disposition"):
                    val = resp.headers.get(k)
                    if val:
                        self.send_header(k, val)
                self.send_header("Content-Length", str(len(resp_body)))
                self.end_headers()
                self.wfile.write(resp_body)
        except urllib.error.HTTPError as err:
            err_body = err.read()
            self.send_response(err.code)
            self.send_header("Content-Type", err.headers.get("Content-Type", "application/json"))
            self.send_header("Content-Length", str(len(err_body)))
            self.end_headers()
            self.wfile.write(err_body)
        except Exception as exc:
            msg = f'{{"detail": "Backend unreachable at {BACKEND_URL}: {exc}"}}'.encode("utf-8")
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)

    def do_GET(self):
        if self.path.startswith("/api/"):
            return self._proxy_to_backend("GET")
        # SPA fallback for non-file routes
        clean_path = self.path.split("?", 1)[0]
        file_path = FRONTEND_DIR / clean_path.lstrip("/")
        if clean_path != "/" and not file_path.exists():
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/"):
            return self._proxy_to_backend("POST")
        self.send_error(405, "Method Not Allowed")

    def do_PUT(self):
        if self.path.startswith("/api/"):
            return self._proxy_to_backend("PUT")
        self.send_error(405, "Method Not Allowed")

    def do_DELETE(self):
        if self.path.startswith("/api/"):
            return self._proxy_to_backend("DELETE")
        self.send_error(405, "Method Not Allowed")

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def log_message(self, format: str, *args):
        # Concise request logging
        print(f"[NAANPOS-FE] {self.address_string()} - {format % args}", flush=True)


def run_server() -> None:
    server = ThreadingHTTPServer((FRONTEND_HOST, FRONTEND_PORT), NaanPOSFrontendHandler)
    print(
        f"NAANPOS Frontend running at http://localhost:{FRONTEND_PORT} (proxying /api -> {BACKEND_URL})",
        flush=True,
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run_server()
