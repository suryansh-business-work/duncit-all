import { useMutation } from '@apollo/client/react';
import { Alert, FormControlLabel, Stack, Switch } from '@mui/material';
import { useConfirm } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import { SET_EMERGENCY_STOP } from './queries';

interface Props {
  stopped: boolean;
  onChanged: () => Promise<unknown>;
}

/** Closes every browser and refuses new ones until it is lifted. Both ways are confirmed. */
export default function EmergencyStopCard({ stopped, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { busy, run } = useSimulatorAction('SimulatorSettings');
  const [setStop] = useMutation(SET_EMERGENCY_STOP);

  const onToggle = async (next: boolean) => {
    const ok = await confirm(
      next
        ? { title: t('simulatorAdmin.settings.stopTitle'), message: t('simulatorAdmin.settings.stopBody'), confirmLabel: t('simulatorAdmin.settings.stopNow'), destructive: true }
        : { title: t('simulatorAdmin.settings.liftTitle'), message: t('simulatorAdmin.settings.liftBody'), confirmLabel: t('simulatorAdmin.settings.lift') },
    );
    if (!ok) return;
    const done = await run('emergencyStop', () => setStop({ variables: { stopped: next } }), next ? t('simulatorAdmin.settings.stopped') : t('simulatorAdmin.settings.lifted'));
    if (done) await onChanged();
  };

  return (
    <SectionCard title={t('simulatorAdmin.settings.emergencyTitle')} subtitle={t('simulatorAdmin.settings.emergencySubtitle')}>
      <Stack spacing={1}>
        {stopped && <Alert severity="error">{t('simulatorAdmin.settings.stoppedNote')}</Alert>}
        <FormControlLabel
          control={<Switch color="error" checked={stopped} disabled={busy} onChange={(event) => onToggle(event.target.checked)} />}
          label={t('simulatorAdmin.settings.emergencySwitch')}
        />
      </Stack>
    </SectionCard>
  );
}
