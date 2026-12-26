from collections import defaultdict
import uuid
from fastapi import WebSocket


class ConnectionManager:
    """In-memory WebSocket connection registry keyed by user_id."""

    def __init__(self) -> None:
        self._connections: dict[uuid.UUID, set[WebSocket]] = defaultdict(set)

    async def connect(self, user_id: uuid.UUID, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections[user_id].add(websocket)

    def disconnect(self, user_id: uuid.UUID, websocket: WebSocket) -> None:
        conns = self._connections.get(user_id)
        if conns:
            conns.discard(websocket)
            if not conns:
                self._connections.pop(user_id, None)

    async def send_to_user(self, user_id: uuid.UUID, event: str, payload: dict) -> None:
        conns = list(self._connections.get(user_id, ()))
        for ws in conns:
            try:
                await ws.send_json({"event": event, "payload": payload})
            except Exception:
                self.disconnect(user_id, ws)


ws_manager = ConnectionManager()
