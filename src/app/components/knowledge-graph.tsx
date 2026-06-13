'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as d3 from 'd3';
import { Loader2, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  type: 'note' | 'tag';
  label: string;
  content?: string;
  color?: string;
}

interface GraphEdge extends d3.SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
  type: 'tag_link' | 'note_link';
  strength?: number;
  reason?: string | null;
}

interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export function KnowledgeGraph() {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; content: string } | null>(null);

  const fetchGraph = useCallback(async () => {
    try {
      const res = await fetch('/api/graph');
      const result = await res.json();
      if (result.nodes) setData(result);
    } catch (err) {
      console.error('获取图谱数据失败:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGraph();
  }, [fetchGraph]);

  useEffect(() => {
    if (!data || !svgRef.current || !containerRef.current) return;
    if (!data.nodes || data.nodes.length === 0) return;

    const container = containerRef.current;
    const width = container.clientWidth;
    const height = Math.max(500, container.clientHeight);

    // 清除旧内容
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    svg.attr('width', width).attr('height', height);

    // 定义箭头
    svg.append('defs').append('marker')
      .attr('id', 'arrowhead')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 20)
      .attr('refY', 0)
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M0,-5L10,0L0,5')
      .attr('fill', '#C4956A');

    const g = svg.append('g');

    // 缩放行为
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 3])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      });

    svg.call(zoom);

    // 力导向模拟
    const simulation = d3.forceSimulation<GraphNode>(data.nodes)
      .force('link', d3.forceLink<GraphNode, GraphEdge>(data.edges)
        .id((d) => d.id)
        .distance((d) => {
          if (d.type === 'tag_link') return 60;
          return 120;
        })
      )
      .force('charge', d3.forceManyBody().strength(-200))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(30));

    // 绘制连线
    const link = g.append('g')
      .selectAll<SVGLineElement, GraphEdge>('line')
      .data(data.edges)
      .join('line')
      .attr('stroke', (d) => {
        if (d.type === 'tag_link') return '#E8E4DF';
        return '#C4956A';
      })
      .attr('stroke-width', (d) => {
        if (d.type === 'note_link' && d.strength) return Math.max(0.5, d.strength * 2.5);
        return 0.8;
      })
      .attr('stroke-opacity', (d) => {
        if (d.type === 'note_link' && d.strength) return 0.3 + d.strength * 0.5;
        return 0.3;
      })
      .attr('stroke-dasharray', (d) => d.type === 'tag_link' ? '4,4' : 'none')
      .attr('marker-end', (d) => d.type === 'note_link' ? 'url(#arrowhead)' : '');

    // 绘制节点
    const node = g.append('g')
      .selectAll<SVGGElement, GraphNode>('g')
      .data(data.nodes)
      .join('g')
      .call(
        d3.drag<SVGGElement, GraphNode>()
          .on('start', (event, d) => {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on('drag', (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on('end', (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          })
      );

    // 笔记节点 - 圆形
    node.filter((d) => d.type === 'note')
      .append('circle')
      .attr('r', 12)
      .attr('fill', '#4A5B8C')
      .attr('fill-opacity', 0.85)
      .attr('class', 'animate-breathe')
      .attr('stroke', '#FAF8F5')
      .attr('stroke-width', 1.5);

    // 标签节点 - 小圆
    node.filter((d) => d.type === 'tag')
      .append('circle')
      .attr('r', 6)
      .attr('fill', (d) => d.color || '#6B7D8E')
      .attr('fill-opacity', 0.7)
      .attr('stroke', '#FAF8F5')
      .attr('stroke-width', 1);

    // 标签文字
    node.append('text')
      .text((d) => d.label.length > 10 ? d.label.slice(0, 10) + '...' : d.label)
      .attr('text-anchor', 'middle')
      .attr('dy', (d) => d.type === 'note' ? 28 : 16)
      .attr('font-size', (d) => d.type === 'note' ? '11px' : '10px')
      .attr('fill', '#6B6560')
      .attr('font-family', 'var(--font-serif)');

    // 悬停交互
    node.on('mouseenter', (event: MouseEvent, d: GraphNode) => {
      const [mx, my] = d3.pointer(event, svg.node());
      setTooltip({
        x: mx + 10,
        y: my - 10,
        content: d.type === 'note' ? (d.content || d.label).slice(0, 100) : `#${d.label}`,
      });
    }).on('mouseleave', () => {
      setTooltip(null);
    });

    // 更新位置
    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as GraphNode).x || 0)
        .attr('y1', (d) => (d.source as GraphNode).y || 0)
        .attr('x2', (d) => (d.target as GraphNode).x || 0)
        .attr('y2', (d) => (d.target as GraphNode).y || 0);

      node.attr('transform', (d) => `translate(${d.x || 0},${d.y || 0})`);
    });

    return () => {
      simulation.stop();
    };
  }, [data]);

  const handleZoomIn = () => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.transition().duration(300).call(
      d3.zoom<SVGSVGElement, unknown>().scaleBy as unknown as (selection: d3.TransitionLike<SVGSVGElement, unknown>, k: number) => void,
      1.3
    );
  };

  const handleZoomOut = () => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.transition().duration(300).call(
      d3.zoom<SVGSVGElement, unknown>().scaleBy as unknown as (selection: d3.TransitionLike<SVGSVGElement, unknown>, k: number) => void,
      0.7
    );
  };

  const handleReset = () => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.transition().duration(300).call(
      d3.zoom<SVGSVGElement, unknown>().transform as unknown as (selection: d3.TransitionLike<SVGSVGElement, unknown>, transform: d3.ZoomTransform) => void,
      d3.zoomIdentity
    );
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data || data.nodes.length === 0) {
    return (
      <div className="text-center py-16">
        <p className="text-muted-foreground text-sm">
          还没有足够的数据生成知识网络。先添加几条笔记吧。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {data.nodes.filter((n) => n.type === 'note').length} 条笔记 ·{' '}
          {data.nodes.filter((n) => n.type === 'tag').length} 个标签 ·{' '}
          {data.edges.filter((e) => e.type === 'note_link').length} 个关联
        </p>
        <div className="flex items-center gap-1">
          <button onClick={handleZoomIn} className="p-1.5 rounded hover:bg-secondary transition-colors">
            <ZoomIn className="w-4 h-4 text-muted-foreground" />
          </button>
          <button onClick={handleZoomOut} className="p-1.5 rounded hover:bg-secondary transition-colors">
            <ZoomOut className="w-4 h-4 text-muted-foreground" />
          </button>
          <button onClick={handleReset} className="p-1.5 rounded hover:bg-secondary transition-colors">
            <Maximize2 className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative w-full rounded-lg border border-border bg-card overflow-hidden"
        style={{ height: '500px' }}
      >
        <svg ref={svgRef} className="w-full h-full" />

        {/* 提示框 */}
        {tooltip && (
          <div
            className="absolute z-10 max-w-[240px] px-3 py-2 rounded-md bg-foreground text-background text-xs leading-relaxed shadow-sm pointer-events-none"
            style={{ left: tooltip.x, top: tooltip.y }}
          >
            {tooltip.content}
          </div>
        )}
      </div>

      {/* 图例 */}
      <div className="flex items-center gap-6 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-full bg-[#4A5B8C] opacity-85" />
          <span>笔记节点</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-[#6B7D8E] opacity-70" />
          <span>标签节点</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-0 border-t border-dashed border-border" />
          <span>标签关联</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-0 border-t border-[#C4956A]" />
          <span>知识关联</span>
        </div>
      </div>
    </div>
  );
}
