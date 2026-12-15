import { useCallback, useMemo, useState } from 'react';
import type { Connection, EdgeChangeset, NodeChangeset } from '@xyflow/react';
import {
  nextCallWorkflowId,
  type CallWorkflowGraphDraft,
  type CallWorkflowIssue,
  type CallWorkflowNodeData,
  type CallWorkflowNodeType,
} from '@duncit/forms/schemas';
import { conditionOf, nextPosition, sortIssues, toCanvas, toDraft, type SortedIssues, type WorkflowCanvasEdge, type WorkflowCanvasNode } from './graph-io';

export type WorkflowSelection = { kind: 'node' | 'edge'; id: string } | null;

/**
 * The builder's drawing: its steps and arrows, what is selected, and the
 * problems hung on each. Editing a step or arrow clears its problems, so a
 * red mark only stays on what is still to fix. The start step can never be
 * removed, and two arrows never join the same two steps.
 */
export function useWorkflowGraph() {
  const [nodes, setNodes] = useState<WorkflowCanvasNode[]>([]);
  const [edges, setEdges] = useState<WorkflowCanvasEdge[]>([]);
  const [selection, setSelection] = useState<WorkflowSelection>(null);

  const load = useCallback((graph: CallWorkflowGraphDraft) => {
    const canvas = toCanvas(graph);
    setNodes(canvas.nodes);
    setEdges(canvas.edges);
    setSelection(null);
  }, []);

  const onNodesChange = useCallback((changes: NodeChangeset<WorkflowCanvasNode>) => {
    setNodes((current) => changes.applyTo(current));
    const removed = new Set(changes.getByType('remove').map((change) => change.id));
    if (removed.size) setSelection((current) => (current?.kind === 'node' && removed.has(current.id) ? null : current));
  }, []);

  const onEdgesChange = useCallback((changes: EdgeChangeset<WorkflowCanvasEdge>) => {
    setEdges((current) => changes.applyTo(current));
    const removed = new Set(changes.getByType('remove').map((change) => change.id));
    if (removed.size) setSelection((current) => (current?.kind === 'edge' && removed.has(current.id) ? null : current));
  }, []);

  const connect = useCallback((source: string, target: string) => {
    setEdges((current) => {
      if (source === target || current.some((edge) => edge.source === source && edge.target === target)) return current;
      const id = nextCallWorkflowId('e', current.map((edge) => edge.id));
      return [...current, { id, source, target, data: { condition: '', issues: [] } }];
    });
  }, []);

  const onConnect = useCallback((connection: Connection) => connect(connection.source, connection.target), [connect]);

  const addNode = useCallback(
    (type: CallWorkflowNodeType, position?: { x: number; y: number }) => {
      const id = nextCallWorkflowId(type, nodes.map((node) => node.id));
      const node: WorkflowCanvasNode = { id, type, position: position ?? nextPosition(nodes), deletable: true, data: { type, settings: {}, issues: [] } };
      setNodes((current) => [...current, node]);
      setSelection({ kind: 'node', id });
    },
    [nodes],
  );

  const updateNode = useCallback((id: string, settings: CallWorkflowNodeData) => {
    setNodes((current) => current.map((node) => (node.id === id ? { ...node, data: { ...node.data, settings, issues: [] } } : node)));
  }, []);

  const updateEdge = useCallback((id: string, condition: string) => {
    setEdges((current) => current.map((edge) => (edge.id === id ? { ...edge, data: { condition, issues: [] } } : edge)));
  }, []);

  const removeNode = useCallback((id: string) => {
    setNodes((current) => current.filter((node) => node.id !== id || node.data.type === 'start'));
    setEdges((current) => current.filter((edge) => edge.source !== id && edge.target !== id));
    setSelection(null);
  }, []);

  const removeEdge = useCallback((id: string) => {
    setEdges((current) => current.filter((edge) => edge.id !== id));
    setSelection(null);
  }, []);

  const draft = useCallback(() => toDraft(nodes, edges), [nodes, edges]);

  /** Hangs each problem on its step or arrow; returns the ones for the workflow fields and the whole drawing. */
  const applyIssues = useCallback(
    (issues: readonly CallWorkflowIssue[]): Pick<SortedIssues, 'fields' | 'graph'> => {
      const sorted = sortIssues(issues, toDraft(nodes, edges));
      setNodes((current) => current.map((node) => ({ ...node, data: { ...node.data, issues: sorted.nodes.get(node.id) ?? [] } })));
      setEdges((current) =>
        current.map((edge) => ({ ...edge, data: { condition: conditionOf(edge), issues: sorted.edges.get(edge.id) ?? [] } })),
      );
      return { fields: sorted.fields, graph: sorted.graph };
    },
    [nodes, edges],
  );

  const selectedNode = useMemo(() => (selection?.kind === 'node' ? nodes.find((node) => node.id === selection.id) : undefined), [nodes, selection]);
  const selectedEdge = useMemo(() => (selection?.kind === 'edge' ? edges.find((edge) => edge.id === selection.id) : undefined), [edges, selection]);

  return {
    nodes,
    edges,
    selectedNode,
    selectedEdge,
    load,
    onNodesChange,
    onEdgesChange,
    onConnect,
    connect,
    addNode,
    updateNode,
    updateEdge,
    removeNode,
    removeEdge,
    select: setSelection,
    draft,
    applyIssues,
  };
}

export type WorkflowGraph = ReturnType<typeof useWorkflowGraph>;
