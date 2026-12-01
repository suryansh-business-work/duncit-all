import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { Box, Stack } from '@mui/material';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import { toGraphInput } from '../../canvas/graph';
import FlowCanvas from '../../canvas/FlowCanvas';
import Stage from '../../canvas/Stage';
import { NODE_KINDS, NODE_STATS, REVISE, SAVE_GRAPH, SET_STATUS, TIDY, WORKFLOW } from '../../graphql/operations';
import type { NodeCatalog, NodeStats, Workflow } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import AskAiDialog from '../workflows/AskAiDialog';
import RunDialog from '../workflows/RunDialog';
import BuilderToolbar from './BuilderToolbar';
import Palette from './Palette';
import SidePanel from './SidePanel';
import { useDrawing } from './useDrawing';

/** Workflows > one workflow: the canvas. Route: /workflows/:workflowId */
export default function BuilderPage() {
  const { workflowId } = useParams<{ workflowId: string }>();
  return workflowId ? <Builder key={workflowId} workflowId={workflowId} /> : <Navigate to="/workflows" replace />;
}

const PANEL = { flexShrink: 0, overflowY: 'auto', bgcolor: 'background.paper' } as const;

function Builder({ workflowId }: Readonly<{ workflowId: string }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { act, busy } = useAction();
  const [fullScreen, setFullScreen] = useState(false);
  const [dialog, setDialog] = useState<'run' | 'ai' | null>(null);
  const workflowQuery = useQuery<{ workflow: Workflow }>(WORKFLOW, { variables: { id: workflowId }, fetchPolicy: 'network-only' });
  const kindsQuery = useQuery<{ workflowNodeKinds: NodeCatalog }>(NODE_KINDS);
  const statsQuery = useQuery<{ workflowNodeStats: NodeStats[] }>(NODE_STATS, { variables: { workflow_id: workflowId }, fetchPolicy: 'network-only' });
  const catalog = kindsQuery.data?.workflowNodeKinds;
  const kinds = useMemo(() => new Map((catalog?.kinds ?? []).map((kind) => [kind.kind, kind])), [catalog]);
  const drawing = useDrawing(kinds);
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const { load, showStats } = drawing;

  const take = useCallback(
    (saved: Workflow | undefined) => {
      if (!saved) return;
      setWorkflow(saved);
      load(saved);
      showStats(statsQuery.data?.workflowNodeStats ?? []);
    },
    [load, showStats, statsQuery.data]
  );

  /** Details or trust changed: the drawing on the canvas stays as it is while it has unsaved work. */
  const note = (saved: Workflow) => (drawing.dirty ? setWorkflow(saved) : take(saved));

  // Loaded once: a refetch must not overwrite what is being edited.
  const loaded = useRef(false);
  const arrived = workflowQuery.data?.workflow;
  useEffect(() => {
    if (loaded.current || !arrived) return;
    loaded.current = true;
    setWorkflow(arrived);
    load(arrived);
  }, [arrived, load]);
  useEffect(() => {
    if (statsQuery.data && loaded.current) showStats(statsQuery.data.workflowNodeStats);
  }, [statsQuery.data, showStats, arrived]);

  useEffect(() => {
    if (!drawing.dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    globalThis.addEventListener('beforeunload', warn);
    return () => globalThis.removeEventListener('beforeunload', warn);
  }, [drawing.dirty]);

  const save = async () => {
    const graph = { ...toGraphInput(drawing.nodes, drawing.edges), inputs: drawing.inputs.map(({ key, label, type, required, default_value, help, options }) => ({ key, label, type, required, default_value, help, options })) };
    const data = await act<{ saveWorkflowGraph: Workflow }>(SAVE_GRAPH, { id: workflowId, graph, expected_version: workflow?.version }, { done: t('workflows.common.saved') });
    take(data?.saveWorkflowGraph);
  };
  const tidy = async () => take((await act<{ tidyWorkflow: Workflow }>(TIDY, { workflow_id: workflowId }))?.tidyWorkflow);
  const toggle = async () => {
    const status = workflow?.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    take((await act<{ setWorkflowStatus: Workflow }>(SET_STATUS, { id: workflowId, status }))?.setWorkflowStatus);
  };
  const revise = async (request: string) => {
    const data = await act<{ reviseWorkflow: Workflow }>(REVISE, { id: workflowId, request });
    if (!data) return;
    take(data.reviseWorkflow);
    setDialog(null);
  };
  const back = async () => {
    const leave = !drawing.dirty || (await confirm({ title: t('workflows.builder.leaveTitle'), message: t('workflows.builder.leaveMessage'), confirmLabel: t('workflows.builder.leave') }));
    if (leave) await navigate('/workflows');
  };

  return (
    <QueryGuard loading={(workflowQuery.loading && !workflow) || (kindsQuery.loading && !catalog)} error={workflowQuery.error ?? kindsQuery.error}>
      {workflow && catalog ? (
        <Stage fullScreen={fullScreen} testId="workflow-builder">
          <BuilderToolbar
            workflow={workflow}
            issues={workflow.issues}
            dirty={drawing.dirty}
            busy={busy}
            onBack={back}
            onSave={save}
            onRun={() => setDialog('run')}
            onTidy={tidy}
            onAskAi={() => setDialog('ai')}
            onSchedule={() => navigate(`/scheduler?workflow=${workflowId}`)}
            onStatus={toggle}
          />
          <Stack direction="row" sx={{ flex: 1, minHeight: 0, borderTop: '1px solid', borderColor: 'divider' }}>
            <Box component="aside" aria-label={t('workflows.builder.palette')} sx={{ ...PANEL, width: 240, borderRight: '1px solid', borderColor: 'divider', display: { xs: 'none', md: 'block' } }}>
              <Palette kinds={catalog.kinds} onAdd={(kind) => drawing.addNode(kind)} />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <FlowCanvas
                nodes={drawing.nodes}
                edges={drawing.edges}
                selectedId={drawing.selectedId}
                fullScreen={fullScreen}
                onFullScreen={setFullScreen}
                onSelect={drawing.select}
                edit={{ onNodesChange: drawing.onNodesChange, onEdgesChange: drawing.onEdgesChange, onConnect: drawing.onConnect, onDropKind: drawing.addNode }}
              />
            </Box>
            <Box component="aside" aria-label={t('workflows.builder.panelStep')} sx={{ ...PANEL, width: { xs: 300, lg: 380 }, borderLeft: '1px solid', borderColor: 'divider' }}>
              <SidePanel workflow={workflow} drawing={drawing} catalog={catalog} kinds={kinds} onWorkflow={take} onNoted={note} />
            </Box>
          </Stack>
        </Stage>
      ) : null}
      {workflow && dialog === 'run' ? <RunDialog workflowId={workflowId} name={workflow.name} inputs={workflow.inputs} onClose={() => setDialog(null)} /> : null}
      {dialog === 'ai' ? <AskAiDialog title={t('workflows.builder.askAi')} intro={t('workflows.builder.askAiHint')} busy={busy} onClose={() => setDialog(null)} onSubmit={revise} /> : null}
    </QueryGuard>
  );
}
