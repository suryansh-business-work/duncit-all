import { useMutation } from '@apollo/client/react';
import { Card, CardContent, MenuItem, TextField, Typography } from '@mui/material';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { DEFAULT_PAYOUT_CYCLE, PAYOUT_CYCLE_LABEL_KEYS, PAYOUT_CYCLES, payoutCycleArg, type PayoutCycle } from '@duncit/forms/schemas';
import { PageErrorBoundary, useTranslation } from '@duncit/shell';
import { SET_MY_PAYOUT_CYCLE } from '../queries';

interface Props {
  /** The partner's own choice; null = Duncit's default. */
  choice: PayoutCycle | null;
  /** Duncit's cycle for their role. */
  fallback: PayoutCycle;
  onSaved: () => void;
}

/**
 * The partner picks when their withdrawal requests fall due. It only dates the
 * requests; Finance still approves each one. Same choices as mWeb and the app.
 */
function PayoutCycleCardInner({ choice, fallback, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [save, { loading }] = useMutation(SET_MY_PAYOUT_CYCLE);

  const change = async (value: string) => {
    try {
      await save({ variables: { mode: payoutCycleArg(value) } });
      notifySuccess(t('withdraw.cycle.saved'));
      onSaved();
    } catch (error) {
      notifyError(error instanceof Error && error.message ? error.message : t('withdraw.cycle.failed'));
    }
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 4 }} data-testid="wallet-payout-cycle">
      <CardContent>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 900 }}>
          {t('withdraw.cycle.title')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
          {t('withdraw.cycle.hint')}
        </Typography>
        <TextField
          select
          fullWidth
          label={t('withdraw.cycle.label')}
          value={choice ?? DEFAULT_PAYOUT_CYCLE}
          disabled={loading}
          onChange={(e) => {
            change(e.target.value).catch(() => undefined);
          }}
        >
          <MenuItem value={DEFAULT_PAYOUT_CYCLE} data-testid="payout-cycle-DEFAULT">
            {t('withdraw.cycle.default', { vars: { cycle: t(PAYOUT_CYCLE_LABEL_KEYS[fallback]) } })}
          </MenuItem>
          {PAYOUT_CYCLES.map((cycle) => (
            <MenuItem key={cycle} value={cycle} data-testid={`payout-cycle-${cycle}`}>
              {t(PAYOUT_CYCLE_LABEL_KEYS[cycle])}
            </MenuItem>
          ))}
        </TextField>
      </CardContent>
    </Card>
  );
}

export default function PayoutCycleCard(props: Readonly<Props>) {
  return (
    <PageErrorBoundary>
      <PayoutCycleCardInner {...props} />
    </PageErrorBoundary>
  );
}
