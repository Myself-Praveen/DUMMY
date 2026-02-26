// components/DependencyGraph.tsx
'use client';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  Node,
  Edge,
  MarkerType,
} from 'reactflow';
import 'reactflow/dist/style.css';
import type { Step } from '../lib/api';

const STATUS_NODE_COLORS: Record<string, string> = {
  PENDING:     '#1e2d4a',
  IN_PROGRESS: '#1d4ed8',
  COMPLETED:   '#065f46',
  FAILED:      '#7f1d1d',
};

function buildGraph(steps: Step[]): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = steps.map((step, idx) => ({
    id: step.id,
    position: { x: (idx % 4) * 220, y: Math.floor(idx / 4) * 130 },
    data: {
      label: (
        <div className="text-xs">
          <div className="font-bold text-white mb-0.5">Step {step.step_order}</div>
          <div className="text-gray-300 leading-tight" style={{ fontSize: 10 }}>
            {step.description.slice(0, 50)}{step.description.length > 50 ? '…' : ''}
          </div>
          {step.is_replanned && (
            <div className="text-orange-300 mt-0.5" style={{ fontSize: 9 }}>REPLANNED</div>
          )}
        </div>
      ),
    },
    style: {
      background: STATUS_NODE_COLORS[step.status] || '#1e2d4a',
      border: `1px solid ${step.status === 'COMPLETED' ? '#10b981' : step.status === 'FAILED' ? '#ef4444' : step.status === 'IN_PROGRESS' ? '#3b82f6' : '#334155'}`,
      borderRadius: 10,
      color: '#fff',
      padding: '8px 12px',
      minWidth: 180,
    },
  }));

  // Map step_order -> step.id
  const orderToId: Record<string, string> = {};
  steps.forEach((s) => { orderToId[String(s.step_order)] = s.id; });

  const edges: Edge[] = [];
  steps.forEach((step) => {
    (step.depends_on || []).forEach((dep, i) => {
      const sourceId = orderToId[dep] || dep;
      edges.push({
        id: `${sourceId}->${step.id}-${i}`,
        source: sourceId,
        target: step.id,
        animated: step.status === 'IN_PROGRESS',
        style: { stroke: '#3b82f6' },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#3b82f6' },
      });
    });
  });

  return { nodes, edges };
}

interface DependencyGraphProps {
  steps: Step[];
}

export function DependencyGraph({ steps }: DependencyGraphProps) {
  if (steps.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-600 text-sm">
        Dependency graph will appear after planning
      </div>
    );
  }

  const { nodes, edges } = buildGraph(steps);

  return (
    <div style={{ height: 400 }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        attributionPosition="bottom-right"
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#1e2d4a" gap={20} />
        <Controls style={{ background: '#0f1729', border: '1px solid #1e2d4a' }} />
        <MiniMap
          nodeColor={(n) =>
            n.style?.background as string || '#1e2d4a'
          }
          style={{ background: '#0a0f1e', border: '1px solid #1e2d4a' }}
        />
      </ReactFlow>
    </div>
  );
}
