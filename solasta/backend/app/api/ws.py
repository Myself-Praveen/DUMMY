# app/api/ws.py
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from app.websocket.manager import ws_manager

router = APIRouter(tags=["WebSocket"])


@router.websocket("/ws/{goal_id}")
async def websocket_goal(websocket: WebSocket, goal_id: str):
    """
    WebSocket endpoint for live updates on a specific goal execution.
    Events:
      - log: {agent, level, message, timestamp}
      - goal_status: {status, outcome}
      - structured_goal: {goal, constraints, ...}
      - plan_created: {plan_id, step_count, steps}
      - step_update: {step_id, status, ...}
      - step_replanned: {step_id, new_description, ...}
    """
    await ws_manager.connect(websocket, goal_id)
    try:
        while True:
            # Keep connection alive; server pushes events
            data = await websocket.receive_text()
            # Optional: handle ping/pong
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, goal_id)
