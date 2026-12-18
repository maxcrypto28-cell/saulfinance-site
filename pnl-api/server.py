#!/usr/bin/env python3
"""Tiny public JSON feed for saulfinance.com daily PNL. No secrets in responses."""
from __future__ import annotations

import json
import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
import poll  # weekly Bullish/Bearish poll

PORT = int(os.environ.get("PORT", "10000"))
PUBLISH_TOKEN = os.environ.get("PNL_PUBLISH_TOKEN", "")
STATE_PATH = Path(os.environ.get("PNL_STATE_PATH", str(Path(__file__).resolve().parent / "state-daily-pnl.json")))
LOCK = threading.Lock()
DEFAULT = {
    "date": None,
    "price_as_of": None,
    "day_change_cad": None,
    "day_change_pct": None,
    "market_value_cad": None,
    "since_cad": None,
    "since_pct": None,
    "inception_date": "2026-11-09",
    "inception_start_cad": 114897.09,
    "basis": "PLANNED model",
    "generated_at": None,
    "session": "closed",
    "delayed": False,
    "updated_et": None,
    "holdings_day_pct": None,
    "indexes": None,
    "holdings_cad": None,
    "holdings_price_native": None,
    "best_performer": None,
    "fx_cad_per_usd": None,
    "fx_source": None,
    "fx_as_of": None,
    "win_streak": None,
    "closed_days": None,
}


def load_state() -> dict:
    if STATE_PATH.exists():
        try:
            return json.loads(STATE_PATH.read_text())
        except Exception:
            pass
    return dict(DEFAULT)


def save_state(data: dict) -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    STATE_PATH.write_text(json.dumps(data, separators=(",", ":")) + "\n")


class Handler(BaseHTTPRequestHandler):
    server_version = "saul-pnl/1"

    def log_message(self, fmt: str, *args) -> None:
        sys_stderr = __import__("sys").stderr
        print("%s - %s" % (self.address_string(), fmt % args), file=sys_stderr)

    def _cors(self) -> None:
        origin = (self.headers.get("Origin") or "").strip()
        allowed = {
            "https://saulfinance.ca",
            "https://www.saulfinance.ca",
            "https://saulfinance.com",
            "https://www.saulfinance.com",
            "https://saulfinance-site.onrender.com",
        }
        # Echo known site origins (incl. the onrender.com backup host).
        # Fall back to * so curl, previews, and localhost keep working.
        host = origin.split("://", 1)[-1].split("/", 1)[0]
        if origin in allowed or host.startswith("localhost") or host.startswith("127.0.0.1"):
            allow = origin or "*"
        else:
            allow = "*"
        self.send_header("Access-Control-Allow-Origin", allow)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Poll-Admin-Key")
        self.send_header("Access-Control-Max-Age", "86400")
        if allow != "*":
            self.send_header("Vary", "Origin")


    def _json(self, code: int, obj) -> None:
        body = json.dumps(obj, separators=(",", ":")).encode()
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _client_ip(self) -> str:
        xff = self.headers.get("X-Forwarded-For") or ""
        parts = [p.strip() for p in xff.split(",") if p.strip()]
        # Render's proxy appends the real client IP as the last entry.
        return parts[-1] if parts else (self.client_address[0] if self.client_address else "")

    def _poll_get(self, path: str) -> bool:
        if path == "/poll":
            self._json(*poll.status_for(self._client_ip()))
            return True
        if path == "/poll/admin":
            if not poll.admin_ok(self.headers):
                self._json(401, {"error": "unauthorized"})
            else:
                self._json(200, poll.admin_view())
            return True
        return False

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self) -> None:
        path = urlparse(self.path).path.rstrip("/") or "/"
        if path.startswith("/poll") and self._poll_get(path):
            return
        if path in ("/daily-pnl.json", "/data/daily-pnl.json", "/"):
            with LOCK:
                body = json.dumps(load_state(), separators=(",", ":")).encode()
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store, max-age=0")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/healthz":
            body = b'{"ok":true}'
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(404)
        self._cors()
        self.end_headers()

    def do_POST(self) -> None:
        path = urlparse(self.path).path.rstrip("/") or "/"
        if path in ("/poll/vote", "/poll/admin/reset"):
            length = int(self.headers.get("Content-Length", "0") or "0")
            raw = self.rfile.read(length) if 0 < length <= 4096 else b"{}"
            try:
                data = json.loads(raw.decode("utf-8") or "{}")
                if not isinstance(data, dict):
                    data = {}
            except Exception:
                data = {}
            if path == "/poll/vote":
                self._json(*poll.vote(self._client_ip(), str(data.get("choice", ""))))
            elif not poll.admin_ok(self.headers):
                self._json(401, {"error": "unauthorized"})
            else:
                try:
                    self._json(200, poll.admin_reset(data.get("week")))
                except Exception:
                    self._json(503, {"error": "reset failed"})
            return
        if path not in ("/daily-pnl.json", "/data/daily-pnl.json"):
            self.send_response(404)
            self._cors()
            self.end_headers()
            return
        auth = self.headers.get("Authorization", "")
        expected = f"Bearer {PUBLISH_TOKEN}" if PUBLISH_TOKEN else ""
        if not PUBLISH_TOKEN or auth != expected:
            self.send_response(401)
            self._cors()
            self.end_headers()
            return
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length else b"{}"
        try:
            data = json.loads(raw.decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("object required")
        except Exception:
            self.send_response(400)
            self._cors()
            self.end_headers()
            return
        # Public-safe allowlist only
        allowed = {
            "date",
            "price_as_of",
            "day_change_cad",
            "day_change_pct",
            "market_value_cad",
            "since_cad",
            "since_pct",
            "inception_date",
            "inception_start_cad",
            "basis",
            "generated_at",
            "session",
            "delayed",
            "updated_et",
            "holdings_day_pct",
            "indexes",
            "holdings_cad",
            "holdings_price_native",
            "best_performer",
            "fx_cad_per_usd",
            "fx_source",
            "fx_as_of",
            "win_streak",
            "closed_days",
        }
        clean = {k: data.get(k) for k in allowed}
        with LOCK:
            save_state(clean)
        body = json.dumps({"ok": True}).encode()
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)



def _apply_seed(data: dict, source: str) -> bool:
    """Write seed payload. Boot is single-threaded; do not take LOCK here."""
    if not isinstance(data, dict):
        return False
    if data.get("day_change_cad") is None and data.get("since_cad") is None and data.get("market_value_cad") is None:
        return False
    save_state({k: data.get(k) for k in DEFAULT.keys()})
    print("seeded from", source, flush=True)
    return True


def seed_state() -> None:
    """Best-effort seed so a fresh deploy is not empty until the box loop POSTs.

    Prefer the pnl-data branch snapshot (latest published close) over the possibly
    stale file baked into the deploy image. Must never nest LOCK: threading.Lock
    is not reentrant, and holding LOCK while seeding previously deadlocked boot.
    """
    url = os.environ.get(
        "PNL_SEED_URL",
        "https://raw.githubusercontent.com/maxcrypto28-cell/saulfinance-site/pnl-data/data/daily-pnl.json",
    )
    try:
        req = __import__("urllib.request").request.Request(url, headers={"User-Agent": "saul-pnl-seed/1"})
        with __import__("urllib.request").request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode())
        if _apply_seed(data, url):
            return
    except Exception as e:
        print("remote seed skipped:", e, flush=True)
    local = Path(__file__).resolve().parent.parent / "data" / "daily-pnl.json"
    if local.exists():
        try:
            if _apply_seed(json.loads(local.read_text()), str(local)):
                return
        except Exception as e:
            print("local seed skipped:", e, flush=True)


def main() -> None:
    # Seed before binding; never hold LOCK across seed (non-reentrant Lock).
    if not STATE_PATH.exists():
        save_state(dict(DEFAULT))
        seed_state()
    poll.start()
    httpd = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print(f"saul-pnl listening on :{PORT}", flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
    main()
