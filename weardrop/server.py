"""Local Weardrop preview server with durable item state."""

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "home-preview" if (ROOT / "home-preview").is_dir() else ROOT
DB = Path(os.environ.get("WEARDROP_DB_PATH", ROOT / "data" / "wardrobe.sqlite3"))
DB.parent.mkdir(parents=True, exist_ok=True)


def now():
    return datetime.now(timezone.utc)


def six_months_after(moment):
    month = moment.month + 6
    year = moment.year + (month - 1) // 12
    month = (month - 1) % 12 + 1
    import calendar
    day = min(moment.day, calendar.monthrange(year, month)[1])
    return moment.replace(year=year, month=month, day=day)


def connect():
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    return db


def prepare():
    with connect() as db:
        db.execute("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
        db.execute("CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, data TEXT NOT NULL, favorite INTEGER NOT NULL DEFAULT 0, archived_at TEXT)")
        if not db.execute("SELECT 1 FROM meta WHERE key = 'seeded'").fetchone():
            for item in json.loads((PUBLIC / "items.json").read_text(encoding="utf-8")):
                db.execute("INSERT INTO items (id, data) VALUES (?, ?)", (item["id"], json.dumps(item, ensure_ascii=False)))
            db.execute("INSERT INTO meta (key, value) VALUES ('seeded', '1')")


def purge_expired():
    with connect() as db:
        rows = db.execute("SELECT id, archived_at FROM items WHERE archived_at IS NOT NULL").fetchall()
        expired = [row["id"] for row in rows if six_months_after(datetime.fromisoformat(row["archived_at"])) <= now()]
        db.executemany("DELETE FROM items WHERE id = ?", [(item_id,) for item_id in expired])


def cleanup_loop():
    while True:
        purge_expired()
        threading.Event().wait(3600)


def present(row):
    item = json.loads(row["data"])
    archived_at = row["archived_at"]
    item.update(favorite=bool(row["favorite"]), archived=bool(archived_at), archivedAt=archived_at,
                expiresAt=six_months_after(datetime.fromisoformat(archived_at)).isoformat() if archived_at else None)
    return item


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC), **kwargs)

    def json_response(self, status, value):
        payload = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length > 4096:
            raise ValueError("Too much data")
        return json.loads(self.rfile.read(length) or b"{}")

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/items":
            purge_expired()
            with connect() as db:
                rows = db.execute("SELECT * FROM items ORDER BY id").fetchall()
            return self.json_response(200, [present(row) for row in rows])
        if path.startswith("/api/"):
            return self.json_response(404, {"error": "Not found"})
        return super().do_GET()

    def do_POST(self):
        parts = urlparse(self.path).path.strip("/").split("/")
        if len(parts) != 4 or parts[:2] != ["api", "items"]:
            return self.json_response(404, {"error": "Not found"})
        item_id, action = parts[2:]
        if action not in {"favorite", "archive", "restore"}:
            return self.json_response(404, {"error": "Not found"})
        try:
            payload = self.read_json()
        except (ValueError, json.JSONDecodeError):
            return self.json_response(400, {"error": "Invalid request"})
        with connect() as db:
            row = db.execute("SELECT * FROM items WHERE id = ?", (item_id,)).fetchone()
            if not row:
                return self.json_response(404, {"error": "Вещь не найдена"})
            if action == "favorite":
                if type(payload.get("favorite")) is not bool:
                    return self.json_response(400, {"error": "Expected favorite boolean"})
                db.execute("UPDATE items SET favorite = ? WHERE id = ?", (int(payload["favorite"]), item_id))
            elif action == "archive":
                if row["archived_at"] is None:
                    db.execute("UPDATE items SET archived_at = ? WHERE id = ?", (now().isoformat(), item_id))
            elif action == "restore":
                db.execute("UPDATE items SET archived_at = NULL WHERE id = ?", (item_id,))
            row = db.execute("SELECT * FROM items WHERE id = ?", (item_id,)).fetchone()
        return self.json_response(200, present(row))

    def do_DELETE(self):
        parts = urlparse(self.path).path.strip("/").split("/")
        if len(parts) != 3 or parts[:2] != ["api", "items"]:
            return self.json_response(404, {"error": "Not found"})
        with connect() as db:
            row = db.execute("SELECT archived_at FROM items WHERE id = ?", (parts[2],)).fetchone()
            if not row:
                return self.json_response(404, {"error": "Вещь не найдена"})
            if row["archived_at"] is None:
                return self.json_response(409, {"error": "Сначала удалите вещь в архив"})
            db.execute("DELETE FROM items WHERE id = ?", (parts[2],))
        return self.json_response(200, {"deleted": True})


if __name__ == "__main__":
    prepare()
    purge_expired()
    threading.Thread(target=cleanup_loop, daemon=True).start()
    host = os.environ.get("WEARDROP_HOST", "127.0.0.1")
    port = int(os.environ.get("WEARDROP_PORT", "8765"))
    print(f"Weardrop: http://{host}:{port}/", flush=True)
    ThreadingHTTPServer((host, port), Handler).serve_forever()
