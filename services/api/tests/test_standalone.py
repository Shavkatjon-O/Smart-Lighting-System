import io
import os
import sqlite3
import threading
from pathlib import Path

from app.core.config import get_settings
from app.standalone import migrate, watch

ROOT = Path(__file__).resolve().parents[1]


def test_migrate_builds_the_schema_from_any_working_directory(tmp_path, monkeypatch):
    database = tmp_path / "desktop" / "lighting.db"
    database.parent.mkdir()
    monkeypatch.setenv("SLS_DATABASE_URL", f"sqlite+aiosqlite:///{database.as_posix()}")
    monkeypatch.chdir(tmp_path)
    get_settings.cache_clear()
    try:
        migrate(ROOT)
        migrate(ROOT)
    finally:
        get_settings.cache_clear()
    with sqlite3.connect(database) as connection:
        tables = {row[0] for row in connection.execute("select name from sqlite_master where type = 'table'")}
    assert {"alembic_version", "lights", "looks", "schedules", "automations", "screen_sync"} <= tables


def test_the_shell_pipe_closing_stops_the_server():
    class Server:
        should_exit = False

    server = Server()
    reader, writer = os.pipe()
    stream = io.open(reader, "rb")
    thread = watch(server, stream)
    os.write(writer, b"still here")
    thread.join(0.1)
    assert thread.is_alive() and not server.should_exit
    os.close(writer)
    thread.join(2)
    stream.close()
    assert not thread.is_alive() and server.should_exit
    assert threading.current_thread() is threading.main_thread()
