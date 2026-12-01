import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { Box, Stack } from '@mui/material';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { QueryGuard } from '@duncit/ui';
import FlowCanvas from '../../canvas/FlowCanvas';
import Stage from '../../canvas/Stage';
import { liveStates, takenEdges, toCanvasEdge, toCanvasNode, type LiveState } from '../../canvas/graph';
import { DELETE_RUN, PAUSE_RUN, RERUN, RESUME_RUN, RETRY_RUN, STOP_RUN } from '../../graphql/operations';
import type { Run } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import RatingForm from './rating-form';
import ReplayBar from './ReplayBar';
import RevertDialog from './RevertDialog';
import RunResult from './RunResult';
import RunSteps from './RunSteps';
import RunSummary from './RunSummary';
import RunToolbar, { type RunActions } from './RunToolbar';
import { useReplay } from './useReplay';
import { isActive, useRun } from './useRun';

const PREFIX = 'workflow-run';
const NOT_RUN: LiveState = { status: 'NOT_RUN', times: 0, ms: 0, noOutput: false, message: '' };

/** Runs > one run. Route: /runs/:runId */
export default function RunPage() {
  const { runId } = useParams<{ runId: string }>();
  return runId ? <Guarded key={runId} runId={runId} /> : <Navigate to="/runs" replace />;
}

function Guarded({ runId }: Readonly<{ runId: string }>) {
  const { run, loading, error } = useRun(runId);
  return (
    <QueryGuard loading={loading} error={error}>
      {run ? <RunView run={run} /> : null}
    </QueryGuard>
  );
}

/** Everything that can be done with a run, with the questions it asks first. */
function useRunActions(run: Run, onRevert: () => void): { actions: RunActions; busy: boolean } {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { act, busy } = useAction();
  const id = run.id;
  const actions: RunActions = {
    onBack: () => navigate('/runs'),
    onPause: () => act(PAUSE_RUN, { id }),
    onResume: () => act(RESUME_RUN, { id }),
    onStop: async (mode) => {
      const sure = await confirm({ title: t('workflows.run.stopTitle'), message: t('workflows.run.stopMessage'), confirmLabel: t(mode === 'NOW' ? 'workflows.run.stop' : 'workflows.run.stopAfter'), destructive: true });
      if (sure) await act(STOP_RUN, { id, mode });
    },
    onRetry: (mode) => act(RETRY_RUN, { id, mode }),
    onAgain: async () => {
      const data = await act<{ rerunWorkflow: { id: string } }>(RERUN, { run_id: id });
      if (data) await navigate(`/runs/${data.rerunWorkflow.id}`);
    },
    onRevert,
    onEdit: () => navigate(`/workflows/${run.workflow_id}`),
    onDelete: async () => {
      const sure = await confirm({ title: t('workflows.runs.deleteTitle'), message: t('workflows.runs.deleteMessage'), confirmLabel: t('workflows.common.delete'), destructive: true });
      if (sure && (await act(DELETE_RUN, { id }, { done: t('workflows.runs.deleted') }))) await navigate('/runs');
    },
  };
  return { actions, busy };
}

function RunView({ run }: Readonly<{ run: Run }>) {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const [reverting, setReverting] = useState(false);
  const replay = useReplay(run.steps);
  const { actions, busy } = useRunActions(run, () => setReverting(true));
  const items = useMemo(
    () => [
      { value: 'steps' as const, label: t('workflows.run.timeline') },
      { value: 'output' as const, label: t('workflows.run.output') },
    ],
    [t]
  );
  const tabs = useTabParam<'steps' | 'output'>({ items, fallback: 'steps' });
  const { shown } = replay;
  const states = useMemo(() => liveStates(shown), [shown]);
  const nodes = useMemo(() => run.nodes.map((node) => ({ ...toCanvasNode(node), data: { ...toCanvasNode(node).data, live: states.get(node.id) ?? NOT_RUN } })), [run.nodes, states]);
  const edges = useMemo(() => run.edges.map(toCanvasEdge), [run.edges]);
  const taken = useMemo(() => takenEdges(edges, shown), [edges, shown]);
  const active = useMemo(() => new Set([...states].filter(([, state]) => state.status === 'RUNNING').map(([id]) => id)), [states]);
  return (
    <Stage fullScreen={fullScreen} testId="workflow-run">
      <RunToolbar run={run} busy={busy} actions={actions} />
      <RunSummary run={run} />
      <Stack direction={{ xs: 'column', md: 'row' }} sx={{ flex: 1, minHeight: 0, borderTop: '1px solid', borderColor: 'divider' }}>
        <Stack sx={{ flex: 1, minWidth: 0, minHeight: { xs: 320, md: 0 } }}>
          <Box sx={{ flex: 1, minHeight: 0 }}>
            <FlowCanvas nodes={nodes} edges={edges} taken={taken} active={active} selectedId={selectedId} fullScreen={fullScreen} onFullScreen={setFullScreen} onSelect={setSelectedId} />
          </Box>
          <ReplayBar replay={replay} />
        </Stack>
        <Box component="aside" aria-label={t('workflows.run.timeline')} sx={{ width: { xs: '100%', md: 340, lg: 420 }, flexShrink: 0, overflowY: 'auto', borderLeft: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <DuncitTabs {...tabs} idPrefix={PREFIX} searchable={false} sx={{ borderBottom: '1px solid', borderColor: 'divider' }} />
          <Stack spacing={2} {...tabPanelProps(PREFIX, tabs.value)} sx={{ p: 2 }}>
            {tabs.value === 'steps' ? <RunSteps steps={shown} selectedId={selectedId} /> : <RunResult run={run} />}
            {isActive(run.status) || run.mode === 'TEST' ? null : <RatingForm run={run} />}
          </Stack>
        </Box>
      </Stack>
      {reverting ? <RevertDialog runId={run.id} onClose={() => setReverting(false)} /> : null}
    </Stage>
  );
}
