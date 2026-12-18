"""Weekly Bullish/Bearish poll for saulfinance.com.

Persistent store: private GitHub repo (saulfinance-poll-data), reached over SSH
with a repo-scoped deploy key held only in Render env (POLL_STORE_SSH_KEY_B64).
Public responses never include raw vote counts.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import subprocess
import threading
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

TZ = ZoneInfo("America/Vancouver")
QUESTION = "Bullish or Bearish this week?"
STORE_REPO = os.environ.get("POLL_STORE_REPO", "maxcrypto28-cell/saulfinance-poll-data")
STORE_DIR = Path(os.environ.get("POLL_STORE_DIR", "/tmp/poll-store"))
KEY_B64 = os.environ.get("POLL_STORE_SSH_KEY_B64", "")
ADMIN_KEY = os.environ.get("POLL_ADMIN_KEY", "")
HASH_SECRET = (os.environ.get("POLL_HASH_SECRET", "") or ADMIN_KEY or "saul-poll").encode()
KEY_PATH = Path("/tmp/poll_store_key")
LOCK = threading.RLock()
STATE = {"data": {"weeks": {}}, "loaded": False, "durable": False, "last_error": None}


def _log(*a):
    print("[poll]", *a, flush=True)


def week_id(now: datetime | None = None) -> str:
    now = now or datetime.now(TZ)
    y, w, _ = now.astimezone(TZ).isocalendar()
    return f"{y}-W{w:02d}"


def _git_env() -> dict:
    env = dict(os.environ)
    env["GIT_SSH_COMMAND"] = (
        f"ssh -i {KEY_PATH} -p 443 -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new "
        "-o UserKnownHostsFile=/tmp/poll_known_hosts -o ConnectTimeout=15"
    )
    env["GIT_TERMINAL_PROMPT"] = "0"
    return env


def _git(*args, check=True, timeout=40):
    return subprocess.run(["git", "-C", str(STORE_DIR), *args], env=_git_env(), check=check,
                          capture_output=True, text=True, timeout=timeout)


def _write_key() -> bool:
    if not KEY_B64:
        return False
    raw = base64.b64decode(KEY_B64)
    if not raw.endswith(b"\n"):
        raw += b"\n"
    KEY_PATH.write_bytes(raw)
    os.chmod(KEY_PATH, 0o600)
    return True


def _read_file() -> dict:
    p = STORE_DIR / "votes.json"
    try:
        d = json.loads(p.read_text())
        if isinstance(d, dict) and isinstance(d.get("weeks"), dict):
            return d
    except Exception as e:
        _log("read failed", e)
    return {"weeks": {}}


def init() -> None:
    """Clone the private store. Retries in the background if GitHub is unreachable."""
    with LOCK:
        try:
            if not _write_key():
                STATE["last_error"] = "no store key"
                _log("no POLL_STORE_SSH_KEY_B64; poll store not durable")
                return
            url = f"ssh://git@ssh.github.com:443/{STORE_REPO}.git"
            if not (STORE_DIR / ".git").exists():
                if STORE_DIR.exists():
                    subprocess.run(["rm", "-rf", str(STORE_DIR)])
                subprocess.run(["git", "clone", "-q", "--branch", "main", url, str(STORE_DIR)],
                               env=_git_env(), check=True, capture_output=True, text=True, timeout=60)
            else:
                _git("fetch", "-q", "origin", "main")
                _git("reset", "-q", "--hard", "origin/main")
            STATE["data"] = _read_file()
            STATE["loaded"] = True
            STATE["durable"] = True
            STATE["last_error"] = None
            _log("store loaded; weeks:", len(STATE["data"]["weeks"]))
        except subprocess.CalledProcessError as e:
            STATE["last_error"] = (e.stderr or str(e))[-300:]
            _log("store init failed:", STATE["last_error"])
        except Exception as e:
            STATE["last_error"] = str(e)[-300:]
            _log("store init failed:", e)


def _init_loop():
    delay = 5
    while not STATE["loaded"]:
        init()
        if STATE["loaded"] or not KEY_B64:
            break
        time.sleep(delay)
        delay = min(delay * 2, 120)


def start() -> None:
    threading.Thread(target=_init_loop, daemon=True).start()


def _refresh_from_remote() -> None:
    _git("fetch", "-q", "origin", "main")
    _git("reset", "-q", "--hard", "origin/main")
    STATE["data"] = _read_file()


def _persist(message: str) -> None:
    (STORE_DIR / "votes.json").write_text(json.dumps(STATE["data"], separators=(",", ":"), sort_keys=True) + "\n")
    _git("add", "votes.json")
    st = _git("status", "--porcelain")
    if not st.stdout.strip():
        return
    _git("-c", "user.name=saulfinance-poll", "-c", "user.email=poll@saulfinance.local", "commit", "-q", "-m", message)
    for attempt in range(3):
        p = _git("push", "-q", "origin", "HEAD:main", check=False)
        if p.returncode == 0:
            return
        _log("push failed", p.stderr[-200:])
        time.sleep(1)
    raise RuntimeError("push failed")


def _wk(week: str) -> dict:
    return STATE["data"]["weeks"].setdefault(week, {"bullish": 0, "bearish": 0, "voters": {}})


def _pcts(b: int, r: int):
    t = b + r
    if t <= 0:
        return 0, 0
    bp = int((100 * b) / t + 0.5)
    return bp, 100 - bp


def public_view(week: str | None = None, extra: dict | None = None) -> dict:
    week = week or week_id()
    w = STATE["data"]["weeks"].get(week) or {"bullish": 0, "bearish": 0}
    b, r = int(w.get("bullish", 0)), int(w.get("bearish", 0))
    bp, rp = _pcts(b, r)
    out = {"week": week, "question": QUESTION, "bullish_pct": bp, "bearish_pct": rp, "has_votes": (b + r) > 0, "total_votes": b + r}  # cc264: public total vote count (no IPs / per-choice counts)
    if extra:
        out.update(extra)
    return out


def voter_hash(ip: str, week: str) -> str:
    return hmac.new(HASH_SECRET, f"{week}|{ip}".encode(), hashlib.sha256).hexdigest()[:32]


def vote(ip: str, choice: str):
    """Returns (status_code, body)."""
    choice = (choice or "").strip().lower()
    if choice not in ("bullish", "bearish"):
        return 400, {"error": "choice must be bullish or bearish"}
    with LOCK:
        if not STATE["loaded"]:
            return 503, {"error": "poll unavailable"}
        week = week_id()
        try:
            _refresh_from_remote()
        except Exception as e:
            _log("refresh failed", e)
        w = _wk(week)
        vh = voter_hash(ip, week)
        voters = w.setdefault("voters", {})
        if vh in voters:
            return 200, public_view(week, {"voted": True, "your_choice": voters[vh], "already_voted": True})
        w[choice] = int(w.get(choice, 0)) + 1
        voters[vh] = choice
        try:
            _persist(f"vote {week}")
        except Exception as e:
            _log("persist failed", e)
            try:
                _refresh_from_remote()
            except Exception:
                pass
            return 503, {"error": "could not save vote"}
        return 200, public_view(week, {"voted": True, "your_choice": choice, "already_voted": False})


def status_for(ip: str):
    with LOCK:
        week = week_id()
        w = STATE["data"]["weeks"].get(week) or {}
        prev = (w.get("voters") or {}).get(voter_hash(ip, week))
        extra = {"voted": bool(prev)}
        if prev:
            extra["your_choice"] = prev
        return 200, public_view(week, extra)


def admin_ok(headers) -> bool:
    if not ADMIN_KEY:
        return False
    auth = (headers.get("Authorization") or "").strip()
    key = (headers.get("X-Poll-Admin-Key") or "").strip()
    return hmac.compare_digest(auth, f"Bearer {ADMIN_KEY}") or hmac.compare_digest(key, ADMIN_KEY)


def admin_view() -> dict:
    with LOCK:
        try:
            if STATE["loaded"]:
                _refresh_from_remote()
        except Exception:
            pass
        week = week_id()
        weeks = STATE["data"]["weeks"]
        cur = weeks.get(week) or {"bullish": 0, "bearish": 0}
        b, r = int(cur.get("bullish", 0)), int(cur.get("bearish", 0))
        bp, rp = _pcts(b, r)
        history = []
        for k in sorted(weeks.keys()):
            ww = weeks[k]
            bb, rr = int(ww.get("bullish", 0)), int(ww.get("bearish", 0))
            p1, p2 = _pcts(bb, rr)
            history.append({"week": k, "bullish": bb, "bearish": rr, "total": bb + rr,
                            "bullish_pct": p1, "bearish_pct": p2})
        return {"week": week, "bullish": b, "bearish": r, "total": b + r, "bullish_pct": bp,
                "bearish_pct": rp, "history": history,
                "store": {"loaded": STATE["loaded"], "durable": STATE["durable"]}}


def admin_reset(week: str | None = None) -> dict:
    """Clear one week's votes (used to wipe QA test votes). Private weeks history otherwise kept."""
    with LOCK:
        _refresh_from_remote()
        week = week or week_id()
        STATE["data"]["weeks"].pop(week, None)
        _persist(f"reset {week}")
        return admin_view()
