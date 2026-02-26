// components/ProtocolPanel.tsx
'use client';

interface Message {
  id: string;
  sender: string;
  receiver: string;
  message_type: string;
  payload: Record<string, unknown>;
  created_at: string;
}

const TYPE_COLORS: Record<string, string> = {
  GOAL_REQUEST:           'bg-purple-900/40 border-purple-700/50',
  GOAL_RESPONSE:          'bg-purple-900/40 border-purple-700/50',
  PLAN_REQUEST:           'bg-blue-900/40 border-blue-700/50',
  PLAN_RESPONSE:          'bg-blue-900/40 border-blue-700/50',
  EXECUTION_REQUEST:      'bg-emerald-900/40 border-emerald-700/50',
  EXECUTION_RESULT:       'bg-emerald-900/40 border-emerald-700/50',
  VERIFICATION_REQUEST:   'bg-yellow-900/40 border-yellow-700/50',
  VERIFICATION_RESULT:    'bg-yellow-900/40 border-yellow-700/50',
  FAILURE:                'bg-red-900/40 border-red-700/50',
  REPLAN_REQUEST:         'bg-orange-900/40 border-orange-700/50',
  REPLAN_RESPONSE:        'bg-orange-900/40 border-orange-700/50',
};

interface ProtocolPanelProps {
  messages: Message[];
}

export function ProtocolPanel({ messages }: ProtocolPanelProps) {
  if (messages.length === 0) {
    return (
      <div className="flex items-center justify-center h-32 text-gray-600 text-sm">
        ASI:One protocol messages will appear here
      </div>
    );
  }

  return (
    <div className="space-y-2 max-h-80 overflow-y-auto">
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={`border rounded-lg p-3 ${TYPE_COLORS[msg.message_type] || 'bg-gray-900/40 border-gray-700/50'}`}
        >
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-white font-medium">{msg.sender}</span>
              <span className="text-gray-500">→</span>
              <span className="text-white font-medium">{msg.receiver}</span>
            </div>
            <span className="text-xs text-gray-500 font-mono">{msg.message_type}</span>
          </div>
          <details>
            <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-300">
              payload
            </summary>
            <pre className="text-xs text-gray-400 mt-1 overflow-auto max-h-24">
              {JSON.stringify(msg.payload, null, 2)}
            </pre>
          </details>
        </div>
      ))}
    </div>
  );
}
