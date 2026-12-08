import logging
import socket

import uvicorn

from app.core.config import get_settings

log = logging.getLogger("lighting.serve")


def listen(address: str, port: int) -> socket.socket | None:
    family = socket.AF_INET6 if ":" in address else socket.AF_INET
    sock = socket.socket(family, socket.SOCK_STREAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        sock.bind((address, port))
    except OSError as error:
        sock.close()
        log.warning("skipping %s:%s: %s", address, port, error)
        return None
    sock.listen(128)
    sock.set_inheritable(True)
    return sock


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    settings = get_settings()
    sockets = [sock for sock in (listen(address, settings.port) for address in settings.bind_addresses()) if sock]
    if not sockets:
        raise SystemExit("no address in SLS_BIND could be bound")
    config = uvicorn.Config("app.main:app", proxy_headers=False, log_level="info")
    uvicorn.Server(config).run(sockets=sockets)


if __name__ == "__main__":
    main()
