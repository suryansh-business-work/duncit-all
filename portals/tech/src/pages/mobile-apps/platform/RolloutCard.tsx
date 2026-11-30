import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Card, CardContent, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm, notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import type { StoreReleaseRow } from '../../app-builds/releases/queries';
import { CHANGE_PLAY_ROLLOUT, type MobileApp } from '../queries';

type RolloutAction = 'HALT' | 'RESUME' | 'SET' | 'COMPLETE';

const STEPS = [1, 5, 10, 20, 50, 75] as const;

const ACTION_KEY: Record<RolloutAction, string> = {
  HALT: 'techMobile.rolloutHalt',
  RESUME: 'techMobile.rolloutResume',
  SET: 'techMobile.rolloutSet',
  COMPLETE: 'techMobile.rolloutComplete',
};

interface Props {
  app: MobileApp;
  /** The staged release on the production track. */
  row: StoreReleaseRow;
  onChanged: () => void;
}

/** A staged Google Play rollout: widen it, stop it, carry on with it, or give it to everyone. */
export default function RolloutCard({ app, row, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [change, { loading }] = useMutation(CHANGE_PLAY_ROLLOUT);
  const [pct, setPct] = useState<number>(STEPS[3]);
  const halted = row.status === 'HALTED';

  const run = async (action: RolloutAction) => {
    const label = t(ACTION_KEY[action], { vars: { pct: String(pct) } });
    const ok = await confirm({
      title: label,
      message: t('techMobile.rolloutConfirm', { vars: { version: row.version } }),
      confirmLabel: label,
      destructive: true,
    });
    if (!ok) return;
    try {
      await change({ variables: { app: app.app, action, rollout_pct: action === 'SET' ? pct : null } });
      notifySuccess(t('techMobile.rolloutDone'));
      onChanged();
    } catch (err) {
      notifyError(parseApiError(err));
    }
  };

  return (
    <Card data-testid="rollout-card">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="subtitle1" component="h2">
            {t('techMobile.rolloutTitle', { vars: { version: row.version, pct: String(row.rollout_pct ?? 0) } })}
          </Typography>
          <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <TextField select size="small" label={t('techMobile.rolloutLabel')} value={pct} onChange={(event) => setPct(Number(event.target.value))} sx={{ minWidth: 160 }}>
              {STEPS.map((step) => (
                <MenuItem key={step} value={step}>
                  {t('techMobile.rolloutOption', { vars: { pct: String(step) } })}
                </MenuItem>
              ))}
            </TextField>
            <DuncitButton variant="outlined" disabled={loading} onClick={() => run('SET')}>
              {t('techMobile.rolloutSet', { vars: { pct: String(pct) } })}
            </DuncitButton>
            <DuncitButton variant="outlined" color="warning" disabled={loading} onClick={() => run(halted ? 'RESUME' : 'HALT')}>
              {t(halted ? 'techMobile.rolloutResume' : 'techMobile.rolloutHalt')}
            </DuncitButton>
            <DuncitButton variant="contained" disabled={loading} onClick={() => run('COMPLETE')}>
              {t('techMobile.rolloutComplete')}
            </DuncitButton>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
