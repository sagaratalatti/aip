'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import type { GraphData } from '@/lib/api';

// react-force-graph needs to be dynamically imported (no SSR)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), { ssr: false }) as any;

interface GraphViewProps {
  data: GraphData;
  width?: number;
  height?: number;
}

export function GraphView({ data, width = 800, height = 500 }: GraphViewProps) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const graphData = {
    nodes: data.nodes.map((n) => ({ ...n, id: n.id })),
    links: data.edges.map((e) => ({
      source: e.from,
      target: e.to,
      type: e.type,
      weight: e.weight,
    })),
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleNodeClick = useCallback((node: any) => {
    if (node.id) {
      router.push(`/agents/${node.id}`);
    }
  }, [router]);

  const nodeCanvasObject = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const x = node.x ?? 0;
      const y = node.y ?? 0;
      const label = String(node.id ?? '').slice(0, 8);
      const fontSize = 12 / globalScale;
      const isCenter = node.id === data.centerNode;
      const size = isCenter ? 8 : 5;

      ctx.beginPath();
      ctx.arc(x, y, size, 0, 2 * Math.PI);
      ctx.fillStyle = isCenter ? '#3b82f6' : '#6b7280';
      ctx.fill();

      if (isCenter) {
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 2 / globalScale;
        ctx.stroke();
      }

      ctx.font = `${fontSize}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#9ca3af';
      ctx.fillText(label, x, y + size + 2);
    },
    [data.centerNode],
  );

  const linkCanvasObject = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (link: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const source = link.source;
      const target = link.target;
      if (!source?.x || !source?.y || !target?.x || !target?.y) return;

      ctx.beginPath();
      ctx.moveTo(source.x, source.y);
      ctx.lineTo(target.x, target.y);
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.2)';
      ctx.lineWidth = Math.max((link.weight ?? 1) * 0.5, 0.5) / globalScale;
      ctx.stroke();
    },
    [],
  );

  if (!mounted) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-gray-800 bg-gray-900/30"
        style={{ width, height }}
      >
        <p className="text-sm text-gray-500">Loading graph...</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-800 bg-gray-950">
      <ForceGraph2D
        graphData={graphData}
        width={width}
        height={height}
        backgroundColor="transparent"
        nodeCanvasObject={nodeCanvasObject}
        linkCanvasObject={linkCanvasObject}
        onNodeClick={handleNodeClick}
        cooldownTicks={100}
        nodeRelSize={6}
      />
    </div>
  );
}
