import { useQuery } from '@apollo/client/react';
import { Alert, AlertTitle } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { SIMULATOR_EMERGENCY } from './queries';

/** Whether an administrator stopped the simulator for everyone, read fresh. */
export function useEmergencyStop(): boolean {
  const { data } = useQuery(SIMULATOR_EMERGENCY, { fetchPolicy: 'cache-and-network' });
  return data?.simulatorSettings.emergency_stop ?? false;
}

export function EmergencyStopAlert({ stopped }: Readonly<{ stopped: boolean }>) {
  const { t } = useTranslation();
  if (!stopped) return null;
  return (
    <Alert severity="error" variant="filled" data-testid="simulator-emergency-stop">
      <AlertTitle>{t('simulator.emergency.title')}</AlertTitle>
      {t('simulator.emergency.body')}
    </Alert>
  );
}
