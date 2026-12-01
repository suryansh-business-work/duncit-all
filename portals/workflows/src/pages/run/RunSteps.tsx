import { useMemo } from 'react';
import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { RunStep } from '../../lib/types';
import StepCard from './StepCard';

interface Props {
  steps: readonly RunStep[];
  /** A step picked on the canvas: only its executions are listed. */
  selectedId: string | null;
}

const byStart = (a: RunStep, b: RunStep) => Date.parse(a.started_at) - Date.parse(b.started_at);

/** A run's steps in the order they started; an agent's own actions sit under it. */
export default function RunSteps({ steps, selectedId }: Readonly<Props>) {
  const { t } = useTranslation();
  const rows = useMemo(() => {
    const listed = selectedId ? steps.filter((step) => step.node_id === selectedId) : steps;
    const top = listed.filter((step) => !step.parent_key).sort(byStart);
    return top.flatMap((step) => [step, ...listed.filter((child) => child.parent_key === step.key).sort(byStart)]);
  }, [steps, selectedId]);
  if (!rows.length) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t(selectedId ? 'workflows.step.noHistory' : 'workflows.run.timelineEmpty')}
      </Typography>
    );
  }
  return (
    <Stack spacing={1} data-testid="workflow-run-steps">
      {rows.map((step) => (
        <Stack key={`${selectedId ?? 'all'}-${step.id}`} sx={{ pl: step.parent_key ? 2 : 0 }}>
          <StepCard step={step} open={Boolean(selectedId) && rows.length === 1} />
        </Stack>
      ))}
    </Stack>
  );
}
