import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { Background, MarkerType, MiniMap, ReactFlow, ReactFlowProvider, useNodesInitialized, useReactFlow, type Connection, type Edge, type EdgeChangeset, type NodeChangeset } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Box, useTheme } from '@mui/material';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { workflowsLog } from '../lib/logger';
import CanvasControls from './CanvasControls';
import type { CanvasNode } from './graph';
import { edgeColor, exitLabel, isOptional, stepColor } from './look';
import StepNode from './StepNode';

/** One stable map: a new identity per render would remount every node. */
const NODE_TYPES = { step: StepNode };
/** The palette drags a step kind under this type. */
export const DRAG_KIND = 'application/x-duncit-workflow-kind';

const FIT = { padding: 0.15, maxZoom: 1 };
/** Smaller than this, a card's words cannot be read. */
const READABLE = 0.6;

interface Size {
  width: number;
  height: number;
}

export interface FlowCanvasProps {
  nodes: CanvasNode[];
  edges: Edge[];
  /** The arrows a shown run went along, and the steps working right now. */
  taken?: ReadonlySet<string>;
  active?: ReadonlySet<string>;
  selectedId: string | null;
  fullScreen: boolean;
  onFullScreen: (value: boolean) => void;
  onSelect: (id: string | null) => void;
  /** Left out: the drawing is only shown. */
  edit?: {
    onNodesChange: (changes: NodeChangeset<CanvasNode>) => void;
    onEdgesChange: (changes: EdgeChangeset<Edge>) => void;
    onConnect: (connection: Connection) => void;
    onDropKind: (kind: string, position: { x: number; y: number }) => void;
  };
}

function CanvasInner({ nodes, edges, taken, active, selectedId, fullScreen, onFullScreen, onSelect, edit }: Readonly<FlowCanvasProps>) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { screenToFlowPosition } = useReactFlow();
  useOpening(nodes);

  const drawn = useMemo<Edge[]>(() => {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    return edges.map((edge) => {
      const exit = edge.sourceHandle ?? 'next';
      const source = byId.get(edge.source);
      const passed = taken?.has(edge.id) ?? false;
      const color = passed ? theme.palette.success.main : edgeColor(theme, exit);
      const label = source && source.data.exits.length > 1 ? exitLabel(exit, source.data.config, t) : undefined;
      return {
        ...edge,
        type: 'smoothstep',
        label,
        animated: passed && (active?.has(edge.target) ?? false),
        labelStyle: { fill: theme.palette.text.primary, fontSize: 11 },
        labelBgStyle: { fill: theme.palette.background.paper },
        markerEnd: { type: MarkerType.ArrowClosed, color },
        style: { stroke: color, strokeWidth: passed ? 3 : 2, strokeDasharray: !passed && isOptional(exit) ? '6 5' : undefined },
      };
    });
  }, [edges, nodes, taken, active, theme, t]);

  // A drawing that is only shown is made anew on every read; what React Flow measured of it is kept here.
  const [sizes, setSizes] = useState<ReadonlyMap<string, Size>>(new Map());
  const keepSizes = useCallback((changes: NodeChangeset<CanvasNode>) => {
    const measured = changes.toArray().flatMap((change): [string, Size][] => (change.type === 'dimensions' && change.dimensions ? [[change.id, change.dimensions]] : []));
    if (measured.length) setSizes((current) => new Map([...current, ...measured]));
  }, []);
  const shown = useMemo(() => nodes.map((node) => ({ ...node, measured: node.measured ?? sizes.get(node.id), selected: node.id === selectedId })), [nodes, sizes, selectedId]);

  const onDrop = useCallback(
    (event: DragEvent) => {
      const kind = event.dataTransfer.getData(DRAG_KIND);
      if (!edit || !kind) return;
      event.preventDefault();
      edit.onDropKind(kind, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
    },
    [edit, screenToFlowPosition]
  );
  const onDragOver = useCallback((event: DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  // React Flow focuses a step on Tab but selects it only on a click: Enter does the same (2.1.1).
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== 'Enter') return;
      const id = (event.target as HTMLElement).closest<HTMLElement>('.react-flow__node')?.dataset.id;
      if (id) onSelect(id);
    },
    [onSelect]
  );

  return (
    <ReactFlow<CanvasNode, Edge>
      nodes={shown}
      edges={drawn}
      nodeTypes={NODE_TYPES}
      forceColorMode={theme.palette.mode}
      onNodesChange={edit?.onNodesChange ?? keepSizes}
      onEdgesChange={edit?.onEdgesChange}
      onConnect={edit?.onConnect}
      isValidConnection={(connection) => connection.source !== connection.target}
      nodesDraggable={Boolean(edit)}
      nodesConnectable={Boolean(edit)}
      nodeDragThreshold={3}
      onNodeClick={(_event, node) => onSelect(node.id)}
      onPaneClick={() => onSelect(null)}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onKeyDown={onKeyDown}
      minZoom={0.15}
      maxZoom={1.75}
      snapToGrid
      snapGrid={[10, 10]}
      deleteKeyCode={edit ? ['Backspace', 'Delete'] : null}
      aria-label={t('workflows.builder.canvas')}
    >
      <Background bgColor={theme.palette.background.default} color={theme.palette.divider} gap={20} size={2} />
      <CanvasControls fullScreen={fullScreen} onFullScreen={onFullScreen} />
      <MiniMap
        pannable
        zoomable
        ariaLabel={t('workflows.builder.canvas')}
        nodeColor={(node) => stepColor(theme, String(node.data.kind))}
        bgColor={theme.palette.background.paper}
        maskColor={theme.palette.action.disabledBackground}
      />
    </ReactFlow>
  );
}

/** Opens on the whole drawing; on its beginning when the whole would be too small to read. */
function useOpening(nodes: readonly CanvasNode[]) {
  const ready = useNodesInitialized();
  const opened = useRef(false);
  const { fitView, getZoom, setCenter, getNodesBounds } = useReactFlow();
  useEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    const open = async () => {
      await fitView(FIT);
      const first = nodes.find((node) => node.data.kind === 'start') ?? nodes.at(0);
      if (getZoom() >= READABLE || !first) return;
      const { x, y, width, height } = getNodesBounds([first.id]);
      await setCenter(x + width * 1.6, y + height / 2, { zoom: READABLE });
    };
    fireAndForget(open(), workflowsLog, 'WorkflowCanvas', 'viewport');
  }, [ready, nodes, fitView, getZoom, setCenter, getNodesBounds]);
}

/** The provider lives here so the controls always have one. */
export default function FlowCanvas(props: Readonly<FlowCanvasProps>) {
  return (
    <Box sx={{ width: '100%', height: '100%', bgcolor: 'background.default' }} data-testid="workflow-canvas">
      <ReactFlowProvider>
        <CanvasInner {...props} />
      </ReactFlowProvider>
    </Box>
  );
}
