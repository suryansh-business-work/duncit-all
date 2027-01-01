import { Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import ErrorIcon from '@mui/icons-material/ErrorOutlineRounded';
import ScheduleIcon from '@mui/icons-material/ScheduleRounded';
import { repeatKeys, toolStatusKey, visibleToolCalls } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { Message } from './queries';

function StepIcon({ status }: Readonly<{ status: string }>) {
  if (status === 'OK') return <CheckCircleIcon fontSize="inherit" sx={{ color: 'success.main' }} />;
  if (status === 'AWAITING_APPROVAL') return <ScheduleIcon fontSize="inherit" sx={{ color: 'warning.main' }} />;
  return <ErrorIcon fontSize="inherit" sx={{ color: 'error.main' }} />;
}

/** What the assistant did for this answer, as quiet lines. Its own plumbing is never shown. */
export default function ToolSteps({ calls }: Readonly<{ calls: Message['tool_calls'] }>) {
  const { t } = useTranslation();
  const shown = visibleToolCalls(calls).filter((call) => call.status !== 'RUNNING');
  if (!shown.length) return null;
  const keys = repeatKeys(shown.map((call) => call.name));
  return (
    <Stack component="ul" sx={{ listStyle: 'none', m: 0, mb: 1, p: 0, gap: 0.5 }}>
      {shown.map((call, i) => (
        <Stack component="li" key={keys[i]} direction="row" sx={{ alignItems: 'center', gap: 0.75, typography: 'caption', color: 'text.secondary', minWidth: 0 }}>
          <StepIcon status={call.status} />
          <span>{`${call.title} · ${t(toolStatusKey(call.status))}`}</span>
        </Stack>
      ))}
    </Stack>
  );
}
