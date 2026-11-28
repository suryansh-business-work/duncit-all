import { useId } from 'react';
import { Paper, Stack, Typography } from '@mui/material';
import PaymentsIcon from '@mui/icons-material/Payments';
import UndoIcon from '@mui/icons-material/Undo';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { ReleaseBlock } from '../payroll-access';

interface Props {
  /** Why Release cannot be pressed; null when it can. */
  block: ReleaseBlock;
  /** A Finance Manager or Super Admin may send an approved run back, the approver included. */
  canSendBack: boolean;
  onRelease: () => void;
  onSendBack: () => void;
}

const BLOCK_KEYS = {
  READ_ONLY: 'financePayroll.actions.blockedReadOnly',
  APPROVER: 'financePayroll.actions.blockedApprover',
  NOT_CONFIGURED: 'financePayroll.actions.blockedNotConfigured',
} as const;

/** An approved run's two ways forward. A disabled Release always says why, right beneath it. */
export default function RunActions({ block, canSendBack, onRelease, onSendBack }: Readonly<Props>) {
  const { t } = useTranslation();
  const reasonId = useId();
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <DuncitButton
          variant="contained"
          startIcon={<PaymentsIcon />}
          disabled={block !== null}
          aria-describedby={block ? reasonId : undefined}
          onClick={onRelease}
        >
          {t('financePayroll.actions.release')}
        </DuncitButton>
        <DuncitButton variant="outlined" color="warning" startIcon={<UndoIcon />} disabled={!canSendBack} onClick={onSendBack}>
          {t('financePayroll.actions.sendBack')}
        </DuncitButton>
      </Stack>
      {block ? (
        <Typography id={reasonId} variant="body2" sx={{ mt: 1.5, color: 'text.secondary' }}>
          {t(BLOCK_KEYS[block])}
        </Typography>
      ) : null}
    </Paper>
  );
}
