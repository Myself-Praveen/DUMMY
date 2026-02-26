// hooks/useGoalWebSocket.ts
'use client';
import { useEffect, useRef, useCallback } from 'react';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8000';

export interface WSEvent {
  event: string;
  goal_id?: string;
  data: Record<string, unknown>;
}

export function useGoalWebSocket(
  goalId: string | null,
  onEvent: (event: WSEvent) => void
) {
  const wsRef = useRef<WebSocket | null>(null);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  const connect = useCallback((id: string) => {
    if (wsRef.current) {
      wsRef.current.close();
    }
    const ws = new WebSocket(`${WS_URL}/ws/${id}`);
    wsRef.current = ws;

    ws.onmessage = (e) => {
      try {
        const parsed = JSON.parse(e.data) as WSEvent;
        onEventRef.current(parsed);
      } catch {}
    };

    ws.onerror = (e) => console.error('WS error', e);
    ws.onclose = () => {
      // Reconnect after 2s if goal is still active
      setTimeout(() => {
        if (wsRef.current === ws) connect(id);
      }, 2000);
    };

    // Ping keepalive
    const pingInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send('ping');
    }, 15000);

    ws.onclose = () => {
      clearInterval(pingInterval);
    };
  }, []);

  useEffect(() => {
    if (!goalId) return;
    connect(goalId);
    return () => {
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [goalId, connect]);
}
