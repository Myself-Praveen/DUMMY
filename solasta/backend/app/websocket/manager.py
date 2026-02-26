# app/websocket/manager.py
import json
from fastapi import WebSocket


class ConnectionManager:
    """Manages active WebSocket connections, grouped by goal_id."""

    def __init__(self):
        # goal_id -> list of WebSocket connections
        self._connections: dict[str, list[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, goal_id: str):
        await websocket.accept()
        self._connections.setdefault(goal_id, []).append(websocket)

    def disconnect(self, websocket: WebSocket, goal_id: str):
        conns = self._connections.get(goal_id, [])
        if websocket in conns:
            conns.remove(websocket)

    async def broadcast(self, goal_id: str, event: str, data: dict):
        message = json.dumps({"event": event, "goal_id": goal_id, "data": data})
        dead = []
        for ws in self._connections.get(goal_id, []):
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws, goal_id)

    async def broadcast_all(self, event: str, data: dict):
        """Broadcast to ALL connected clients regardless of goal."""
        message = json.dumps({"event": event, "data": data})
        dead_pairs = []
        for goal_id, conns in self._connections.items():
            for ws in conns:
                try:
                    await ws.send_text(message)
                except Exception:
                    dead_pairs.append((ws, goal_id))
        for ws, gid in dead_pairs:
            self.disconnect(ws, gid)


ws_manager = ConnectionManager()
