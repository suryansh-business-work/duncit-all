import { List, ListItem, ListItemIcon, ListItemText, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import { useTranslation } from '@duncit/app-settings';
import { preciseClock } from '../shared/format';
import { labelOf } from '../shared/labels';
import { STEP_ACTION_KEY } from './labels';
import type { RunStepRow } from './runQueries';

function StepLine({ step }: Readonly<{ step: RunStepRow }>) {
  const { t } = useTranslation();
  const action = labelOf(STEP_ACTION_KEY, step.action, t);
  const details = [step.note, step.code, step.message].filter(Boolean).join(' · ');
  return (
    <ListItem disableGutters>
      <ListItemIcon sx={{ minWidth: 32 }}>
        {step.ok ? (
          <CheckCircleIcon color="success" titleAccess={t('simulatorStudio.runs.stepOk')} />
        ) : (
          <ErrorIcon color="error" titleAccess={t('simulatorStudio.runs.stepFailed')} />
        )}
      </ListItemIcon>
      <ListItemText primary={t('simulatorStudio.step.numbered', { vars: { number: step.index + 1, action } })} secondary={details} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('simulatorStudio.runs.tries', { vars: { time: preciseClock(step.duration_ms), count: step.attempts } })}
      </Typography>
    </ListItem>
  );
}

/** What each step did, in order. */
export default function RunSteps({ steps }: Readonly<{ steps: readonly RunStepRow[] }>) {
  const { t } = useTranslation();
  if (steps.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('simulatorStudio.runs.noSteps')}
      </Typography>
    );
  }
  return (
    <List dense aria-label={t('simulatorStudio.runs.steps')}>
      {steps.map((step) => (
        <StepLine key={step.index} step={step} />
      ))}
    </List>
  );
}
