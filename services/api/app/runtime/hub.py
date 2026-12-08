import asyncio
import json

from fastapi import WebSocket


class LiveHub:
    def __init__(self) -> None:
        self.clients: set[WebSocket] = set()

    async def join(self, socket: WebSocket) -> None:
        await socket.accept()
        self.clients.add(socket)

    def leave(self, socket: WebSocket) -> None:
        self.clients.discard(socket)

    async def publish(self, message: dict) -> None:
        if not self.clients:
            return
        text = json.dumps(message, separators=(",", ":"), default=str)
        clients = list(self.clients)
        results = await asyncio.gather(*(client.send_text(text) for client in clients), return_exceptions=True)
        for client, result in zip(clients, results):
            if isinstance(result, Exception):
                self.leave(client)
