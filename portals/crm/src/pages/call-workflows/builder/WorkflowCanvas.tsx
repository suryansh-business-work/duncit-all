import { useCallback, useMemo, type DragEvent, type KeyboardEvent } from 'react';
import { Background, Controls, MarkerType, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Box, useTheme } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { CALL_WORKFLOW_NODE_TYPES, isCallWorkflowNodeType } from '@duncit/forms/schemas';
import { conditionOf, edgeIssuesOf, type WorkflowCanvasEdge, type WorkflowCanvasNode } from './graph-io';
import type { WorkflowGraph } from './useWorkflowGraph';
import WorkflowNode from './WorkflowNode';
import { DRAG_TYPE } from './NodePalette';

/** ONE stable map, every step type drawn by the same card: a new identity per render would remount every node. */
const NODE_TYPES = Object.fromEntries(CALL_WORKFLOW_NODE_TYPES.map((type) => [type, WorkflowNode]));

interface Props {
  graph: WorkflowGraph;
}

function CanvasInner({ graph }: Readonly<Props>) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { screenToFlowPosition } = useReactFlow();
  const { nodes, edges, onNodesChange, onEdgesChange, onConnect, addNode, select } = graph;

  // Each arrow says when it is taken; an arrow with a problem is drawn in the error colour and its label says what.
  const decorated = useMemo<WorkflowCanvasEdge[]>(
    () =>
      edges.map((edge) => {
        const issues = edgeIssuesOf(edge);
        const color = issues.length ? theme.palette.error.main : theme.palette.text.secondary;
        const label = [conditionOf(edge), ...issues.map((issue) => issue.message)].filter(Boolean).join(' · ');
        return {
          ...edge,
          label: label || undefined,
          ariaLabel: label || undefined,
          labelStyle: { fill: color },
          labelBgStyle: { fill: theme.palette.background.paper },
          markerEnd: { type: MarkerType.ArrowClosed, color },
          style: { stroke: color, strokeWidth: issues.length ? 2.5 : 1.5 },
        };
      }),
    [edges, theme],
  );

  const onDragOver = useCallback((event: DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: DragEvent) => {
      event.preventDefault();
      const type = event.dataTransfer.getData(DRAG_TYPE);
      if (!isCallWorkflowNodeType(type) || type === 'start') return;
      addNode(type, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
    },
    [addNode, screenToFlowPosition],
  );

  // React Flow focuses a step or arrow on Tab but only selects it on click; Enter does the same,
  // so a keyboard user reaches the side panel (WCAG 2.1.1).
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== 'Enter') return;
      const target = event.target as HTMLElement;
      const node = target.closest<HTMLElement>('.react-flow__node')?.dataset.id;
      const edge = target.closest<HTMLElement>('.react-flow__edge')?.dataset.id;
      if (node) select({ kind: 'node', id: node });
      else if (edge) select({ kind: 'edge', id: edge });
    },
    [select],
  );

  return (
    <ReactFlow<WorkflowCanvasNode, WorkflowCanvasEdge>
      nodes={nodes}
      edges={decorated}
      nodeTypes={NODE_TYPES}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      onNodeClick={(_event, node) => select({ kind: 'node', id: node.id })}
      onEdgeClick={(_event, edge) => select({ kind: 'edge', id: edge.id })}
      onPaneClick={() => select(null)}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onKeyDown={onKeyDown}
      fitView
      fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
      minZoom={0.2}
      maxZoom={1.75}
      nodeDragThreshold={4}
      deleteKeyCode={['Backspace', 'Delete']}
      aria-label={t('crm.callWorkflow.canvasLabel')}
    >
      <Background color={theme.palette.divider} gap={20} />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}

/** The workflow's canvas; the provider lives here so `useReactFlow()` always has one. */
export default function WorkflowCanvas(props: Readonly<Props>) {
  return (
    <Box sx={{ width: '100%', height: '100%' }} data-testid="workflow-canvas">
      <ReactFlowProvider>
        <CanvasInner {...props} />
      </ReactFlowProvider>
    </Box>
  );
}
