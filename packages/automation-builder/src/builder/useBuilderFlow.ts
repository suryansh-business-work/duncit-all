import { useCallback, useEffect, useRef, useState } from 'react';
import type { AutomationChannel, AutomationFlow, FlowIssue, FlowStatus } from '../types';
import { useFlowGraph } from './useFlowGraph';
import { useFlowSave } from './useFlowSave';

/**
 * Everything the builder knows about the flow it edits: the canvas, the name
 * being typed, the flow as last saved, its status and how much still blocks it.
 *
 * Two kinds of save land here. The canvas's own Save replaces everything and
 * clears "unsaved". A bot-settings save sends the graph as last saved, so it
 * updates the saved flow, the status and the issues, but leaves the canvas and
 * the typed name exactly as they are — still unsaved if they were.
 */
export function useBuilderFlow(flow: AutomationFlow, channel: AutomationChannel) {
  const graph = useFlowGraph(channel);
  const [current, setCurrent] = useState<AutomationFlow>(flow);
  const [name, setName] = useState(flow.name);
  const [status, setStatus] = useState<FlowStatus>(flow.status);
  const [issueCount, setIssueCount] = useState(flow.issues.length);

  const onBotSaved = useCallback(
    (saved: AutomationFlow) => {
      setCurrent(saved);
      setStatus(saved.status);
      setIssueCount(saved.issues.length);
      graph.applyIssues(saved.issues);
    },
    [graph]
  );

  const takeFlow = useCallback(
    (saved: AutomationFlow) => {
      onBotSaved(saved);
      setName(saved.name);
      graph.markSaved();
    },
    [graph, onBotSaved]
  );

  // Load the canvas once. A refetch must not overwrite what is being edited.
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    graph.load(flow);
  }, [flow, graph]);

  // Leaving the tab with unsaved work asks first (the browser's own prompt).
  useEffect(() => {
    if (!graph.dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    globalThis.addEventListener('beforeunload', warn);
    return () => globalThis.removeEventListener('beforeunload', warn);
  }, [graph.dirty]);

  const { save, setStatus: changeStatus, saving, changingStatus } = useFlowSave({ flowId: flow.id, channel, onSaved: takeFlow });

  const onIssues = useCallback(
    (issues: FlowIssue[]) => {
      setIssueCount(issues.length);
      graph.applyIssues(issues);
    },
    [graph]
  );

  // Both report their own failures (a toast, the issues on the canvas) and never reject.
  const onSave = async () => {
    await save(name, current.description, graph.nodes, graph.edges);
  };
  const onToggleActive = async () => {
    await changeStatus(status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE', onIssues);
  };

  return {
    graph,
    current,
    name,
    setName,
    status,
    issueCount,
    dirty: graph.dirty || name !== current.name,
    saving,
    changingStatus,
    onSave,
    onToggleActive,
    onIssues,
    onBotSaved,
  };
}
