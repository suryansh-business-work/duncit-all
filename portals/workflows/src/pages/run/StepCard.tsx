import { useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Link as RouterLink } from 'react-router';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Chip, Link, Stack, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifyError } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { StatusChip } from '@duncit/ui';
import { RUN_STEP } from '../../graphql/operations';
import { errorMessage, formatDuration } from '../../lib/format';
import { lookOf } from '../../lib/kinds';
import { EXIT_KEYS, STEP_STATUS_COLORS, STEP_STATUS_KEYS } from '../../lib/labels';
import type { RunStep } from '../../lib/types';
import DataBlock from './DataBlock';

type Whole = Pick<RunStep, 'id' | 'input_json' | 'output_json' | 'output_cut'>;

/** Short facts about what happened, as chips. */
function Facts({ step }: Readonly<{ step: RunStep }>) {
  const { t } = useTranslation();
  const exitKey = EXIT_KEYS[step.exit];
  const facts = [
    step.attempts > 1 ? t('workflows.run.attempts', { vars: { count: step.attempts } }) : '',
    step.exit ? t('workflows.run.exit', { vars: { exit: exitKey ? t(exitKey) : step.exit } }) : '',
    step.changed ? t('workflows.run.changed') : '',
    step.no_output ? t('workflows.runs.noOutput') : '',
    step.tokens_used ? t('workflows.run.tokens', { vars: { count: step.tokens_used } }) : '',
    step.tool,
  ].filter(Boolean);
  return (
    <Stack direction="row" useFlexGap spacing={0.75} sx={{ flexWrap: 'wrap' }}>
      {facts.map((fact) => (
        <Chip key={fact} size="small" variant="outlined" label={fact} />
      ))}
    </Stack>
  );
}

/** What was given and answered; the whole of it on request. */
function StepData({ step }: Readonly<{ step: RunStep }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [whole, setWhole] = useState<Whole | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = whole ?? step;
  const load = async () => {
    setBusy(true);
    try {
      const { data } = await client.query<{ workflowRunStep: Whole }>({ query: RUN_STEP, variables: { id: step.id }, fetchPolicy: 'no-cache' });
      if (data) setWhole(data.workflowRunStep);
    } catch (error: unknown) {
      notifyError(errorMessage(error, t('workflows.common.loadFailed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Stack spacing={1}>
      <DataBlock label={t('workflows.run.input')} json={shown.input_json} />
      <DataBlock label={t('workflows.run.result')} json={shown.output_json} />
      {step.output_cut && !whole ? (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('workflows.run.cut')}
          </Typography>
          <DuncitButton size="small" onClick={load} disabled={busy}>
            {t('workflows.run.whole')}
          </DuncitButton>
        </Stack>
      ) : null}
    </Stack>
  );
}

function Messages({ step }: Readonly<{ step: RunStep }>) {
  const { t } = useTranslation();
  return (
    <>
      {step.error_message ? <Alert severity="error">{step.error_message}</Alert> : null}
      {step.status === 'INTERRUPTED' ? <Alert severity="warning">{t('workflows.run.interrupted')}</Alert> : null}
      {step.simulated ? <Alert severity="info">{t('workflows.run.simulated')}</Alert> : null}
      {step.reason ? <Typography variant="body2">{step.reason}</Typography> : null}
      {step.revert?.message ? <Alert severity={step.revert.status === 'REVERTED' ? 'success' : 'warning'}>{step.revert.message}</Alert> : null}
      {step.child_run_id ? (
        <Link component={RouterLink} to={`/runs/${step.child_run_id}`}>
          {t('workflows.run.openChild')}
        </Link>
      ) : null}
    </>
  );
}

/** One execution of one step: how it went, what it was given and what it answered. */
export default function StepCard({ step, open = false }: Readonly<{ step: RunStep; open?: boolean }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [expanded, setExpanded] = useState(open);
  return (
    <Accordion variant="outlined" disableGutters expanded={expanded} onChange={(_event, value) => setExpanded(value)} slotProps={{ transition: { unmountOnExit: true } }} data-testid="workflow-step-card">
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Stack sx={{ minWidth: 0, flex: 1, pr: 1 }} spacing={0.5}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>
              {step.title || t(lookOf(step.kind).labelKey)}
            </Typography>
            <StatusChip status={step.status} colorMap={STEP_STATUS_COLORS} label={t(STEP_STATUS_KEYS[step.status])} />
          </Stack>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {formatDateTime(new Date(step.started_at))}
            {', '}
            {formatDuration(step.duration_ms, t)}
          </Typography>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <Stack spacing={1.25}>
          <Facts step={step} />
          <Messages step={step} />
          <StepData step={step} />
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}
