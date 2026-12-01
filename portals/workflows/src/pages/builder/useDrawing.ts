import { useCallback, useMemo, useState } from 'react';
import { applyEdgeChanges, applyNodeChanges, type Connection, type Edge, type EdgeChange, type NodeChange } from '@xyflow/react';
import { defaultConfig, exitsFor, freeId, toCanvasEdge, toCanvasNode, type CanvasNode, type StepConfig } from '../../canvas/graph';
import type { InputField, NodeKind, NodeStats, Workflow } from '../../lib/types';

/** The drawing being edited: its steps, arrows and inputs, what is selected and whether it was saved. */

const COLUMN = 340;

function nextPosition(nodes: readonly CanvasNode[]): { x: number; y: number } {
  if (!nodes.length) return { x: 40, y: 40 };
  const last = nodes.reduce((right, node) => (node.position.x > right.position.x ? node : right));
  return { x: last.position.x + COLUMN, y: last.position.y };
}

const edgeId = (source: string, handle: string, target: string) => `${source}:${handle}:${target}`;

export function useDrawing(kinds: ReadonlyMap<string, NodeKind>) {
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [inputs, setInputs] = useState<InputField[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const load = useCallback((workflow: Workflow) => {
    setNodes(workflow.nodes.map((node) => ({ ...toCanvasNode(node), data: { ...toCanvasNode(node).data, issues: workflow.issues.filter((issue) => issue.node_id === node.id) } })));
    setEdges(workflow.edges.map(toCanvasEdge));
    setInputs(workflow.inputs);
    setDirty(false);
  }, []);

  const showStats = useCallback((stats: readonly NodeStats[]) => {
    const byId = new Map(stats.map((row) => [row.node_id, row]));
    setNodes((current) => current.map((node) => ({ ...node, data: { ...node.data, stats: byId.get(node.id) ?? null } })));
  }, []);

  const onNodesChange = useCallback((changes: NodeChange<CanvasNode>[]) => {
    // Start stays: every run begins there.
    const kept = changes.filter((change) => change.type !== 'remove' || change.id !== 'start');
    setNodes((current) => applyNodeChanges(kept, current));
    if (kept.some((change) => change.type === 'position' || change.type === 'remove')) setDirty(true);
  }, []);

  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setEdges((current) => applyEdgeChanges(changes, current));
    if (changes.some((change) => change.type === 'remove')) setDirty(true);
  }, []);

  const connect = useCallback((source: string, handle: string, target: string) => {
    if (source === target) return;
    const id = edgeId(source, handle, target);
    setEdges((current) => (current.some((edge) => edge.id === id) ? current : [...current, { id, source, sourceHandle: handle, target }]));
    setDirty(true);
  }, []);

  const onConnect = useCallback((connection: Connection) => connect(connection.source, connection.sourceHandle ?? 'next', connection.target), [connect]);

  const disconnect = useCallback((id: string) => {
    setEdges((current) => current.filter((edge) => edge.id !== id));
    setDirty(true);
  }, []);

  const addNode = useCallback(
    (kind: string, position?: { x: number; y: number }) => {
      const meta = kinds.get(kind);
      if (!meta) return;
      const config = defaultConfig(meta);
      setNodes((current) => {
        const id = freeId(current.map((node) => node.id), kind);
        setSelectedId(id);
        return [...current, { id, type: 'step', className: 'nopan', position: position ?? nextPosition(current), data: { kind, title: '', notes: '', config, exits: exitsFor(kind, config, meta), issues: [], stats: null, live: null } }];
      });
      setDirty(true);
    },
    [kinds]
  );

  const changeNode = useCallback(
    (id: string, patch: { title?: string; notes?: string; config?: StepConfig }) => {
      let exits: string[] = [];
      setNodes((current) =>
        current.map((node) => {
          if (node.id !== id) return node;
          const config = patch.config ?? node.data.config;
          exits = exitsFor(node.data.kind, config, kinds.get(node.data.kind));
          return { ...node, data: { ...node.data, title: patch.title ?? node.data.title, notes: patch.notes ?? node.data.notes, config, exits } };
        })
      );
      // An exit that is gone takes its arrows with it.
      setEdges((current) => current.filter((edge) => edge.source !== id || exits.includes(edge.sourceHandle ?? 'next')));
      setDirty(true);
    },
    [kinds]
  );

  const duplicateNode = useCallback((id: string) => {
    setNodes((current) => {
      const source = current.find((node) => node.id === id);
      if (!source) return current;
      const copy = freeId(current.map((node) => node.id), id);
      setSelectedId(copy);
      return [...current, { ...source, id: copy, selected: false, position: { x: source.position.x + 40, y: source.position.y + 40 }, data: { ...source.data, stats: null, issues: [] } }];
    });
    setDirty(true);
  }, []);

  const removeNode = useCallback((id: string) => {
    setNodes((current) => current.filter((node) => node.id !== id));
    setEdges((current) => current.filter((edge) => edge.source !== id && edge.target !== id));
    setSelectedId(null);
    setDirty(true);
  }, []);

  const changeInputs = useCallback((next: InputField[]) => {
    setInputs(next);
    setDirty(true);
  }, []);

  const selected = useMemo(() => nodes.find((node) => node.id === selectedId) ?? null, [nodes, selectedId]);

  return { nodes, edges, inputs, selected, selectedId, dirty, load, showStats, select: setSelectedId, onNodesChange, onEdgesChange, onConnect, connect, disconnect, addNode, changeNode, duplicateNode, removeNode, changeInputs };
}

export type Drawing = ReturnType<typeof useDrawing>;
