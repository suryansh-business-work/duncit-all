import { Box, Chip, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { actionStatusKey, canDecide } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import ActionChanges from './ActionChanges';
import { riseInSx } from './askMotion';
import type { Action } from './queries';

interface Props {
  action: Action;
  canRollback: boolean;
  onDecide: (actionId: string, approve: boolean) => void;
  onRollback: (actionId: string) => void;
}

const STATUS_COLOR: Record<string, 'default' | 'success' | 'error' | 'warning' | 'info'> = {
  PENDING: 'warning',
  EXECUTED: 'success',
  FAILED: 'error',
  REJECTED: 'default',
  EXPIRED: 'default',
  EXECUTING: 'info',
  ROLLED_BACK: 'info',
};

/** Cancel and Approve share the row, each a full touch target. */
const DECIDE_SX = { flex: 1, minHeight: 48, borderRadius: '99px' } as const;

/**
 * A change the assistant proposed. Nothing happens until the person taps
 * Approve; the server re-checks their permission at that moment. Destructive
 * changes are marked, and an executed change with an exact inverse can be undone.
 */
export default function ActionCard({ action, canRollback, onDecide, onRollback }: Readonly<Props>) {
  const { t } = useTranslation();
  const pending = canDecide(action);
  const destructive = action.risk === 'DESTRUCTIVE';
  return (
    <Box
      data-testid="ask-duncit-action"
      role="group"
      aria-label={t('askDuncit.action.ariaLabel')}
      sx={[{ border: 1, borderColor: destructive ? 'error.main' : 'divider', borderRadius: '20px', p: 1.75, bgcolor: 'background.paper' }, riseInSx(false)]}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {action.tool_title}
        </Typography>
        <Chip size="small" color={STATUS_COLOR[action.status] ?? 'default'} label={t(actionStatusKey(action.status))} />
      </Stack>
      {pending && (
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1 }}>
          {destructive ? t('askDuncit.action.destructiveHint') : t('askDuncit.action.hint')}
        </Typography>
      )}
      <ActionChanges preview={action.args_preview} />
      {action.error_message && (
        <Typography variant="caption" role="alert" sx={{ color: 'error.main', display: 'block', mb: 1 }}>
          {action.error_message}
        </Typography>
      )}
      {pending && (
        <Stack direction="row" spacing={1}>
          <DuncitButton data-testid="ask-duncit-reject" variant="outlined" sx={DECIDE_SX} onClick={() => onDecide(action.id, false)}>
            {t('askDuncit.action.reject')}
          </DuncitButton>
          <DuncitButton data-testid="ask-duncit-approve" variant="contained" color={destructive ? 'error' : 'primary'} sx={DECIDE_SX} onClick={() => onDecide(action.id, true)}>
            {t('askDuncit.action.approve')}
          </DuncitButton>
        </Stack>
      )}
      {canRollback && action.can_rollback && (
        <DuncitButton data-testid="ask-duncit-undo" variant="text" size="small" onClick={() => onRollback(action.id)}>
          {t('askDuncit.action.undo')}
        </DuncitButton>
      )}
    </Box>
  );
}
