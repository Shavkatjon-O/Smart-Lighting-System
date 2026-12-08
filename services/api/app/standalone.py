import argparse
import logging
import sys
import threading
from contextlib import suppress
from pathlib import Path

import uvicorn
from alembic import command
from alembic.config import Config

from app.core.config import get_settings
from app.serve import listen

log = logging.getLogger("lighting.standalone")

ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))


def migrate(root: Path = ROOT) -> None:
    config = Config(str(root / "alembic.ini"))
    config.set_main_option("script_location", str(root / "migrations"))
    command.upgrade(config, "head")


def watch(server: uvicorn.Server, stream) -> threading.Thread:
    def wait() -> None:
        with suppress(OSError, ValueError):
            while stream.read(4096):
                pass
        log.info("the desktop shell closed its pipe, stopping")
        server.should_exit = True

    thread = threading.Thread(target=wait, name="shell-pipe", daemon=True)
    thread.start()
    return thread


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="smart-lighting-service")
    parser.add_argument("--exit-with-stdin", action="store_true")
    options = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO)
    settings = get_settings()
    migrate()
    sockets = [sock for sock in (listen(address, settings.port) for address in settings.bind_addresses()) if sock]
    if not sockets:
        raise SystemExit("no address in SLS_BIND could be bound")
    from app.main import app

    server = uvicorn.Server(uvicorn.Config(app, proxy_headers=False, log_level="info"))
    if options.exit_with_stdin and sys.stdin is not None:
        watch(server, sys.stdin.buffer)
    server.run(sockets=sockets)


if __name__ == "__main__":
    main()
