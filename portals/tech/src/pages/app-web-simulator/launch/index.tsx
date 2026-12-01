import { useCallback, useRef } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { PageHeader, QueryGuard, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { sessionPath } from '../shared/paths';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { CREATE_SIMULATOR_SESSION, SIMULATOR_APPLICATIONS, SIMULATOR_DEVICES } from './queries';
import { SessionForm, toSessionInput, type SessionValues } from './session-form';
import { EmergencyStopAlert, useEmergencyStop } from './sessions/EmergencyStop';
import OpenSessions from './sessions/OpenSessions';
import SessionsTable from './sessions/SessionsTable';

/** Opens a real browser on one Duncit application, and lists the ones already open. */
export default function LaunchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refetchRef = useRef<(() => void) | null>(null);
  const stopped = useEmergencyStop();
  const applications = useQuery(SIMULATOR_APPLICATIONS, { fetchPolicy: 'cache-and-network' });
  const devices = useQuery(SIMULATOR_DEVICES, { fetchPolicy: 'cache-and-network' });
  const [create] = useMutation(CREATE_SIMULATOR_SESSION);
  const { busy, run } = useSimulatorAction('SimulatorLaunch');
  const reloadTable = useCallback(() => refetchRef.current?.(), []);

  const launch = async (values: SessionValues) => {
    const result = await run('launch', () => create({ variables: { input: toSessionInput(values) } }));
    const id = result?.data?.createSimulatorSession.id;
    if (id) navigate(sessionPath(id));
  };

  const applicationList = applications.data?.simulatorApplications;
  const deviceList = devices.data?.simulatorDevices;
  const ready = Boolean(applicationList && deviceList);
  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.launch.title')} subtitle={t('simulator.launch.subtitle')} />
      <EmergencyStopAlert stopped={stopped} />
      <SectionCard title={t('simulator.launch.formTitle')}>
        <QueryGuard loading={!ready && (applications.loading || devices.loading)} error={ready ? undefined : (applications.error ?? devices.error)}>
          {applicationList && deviceList && <SessionForm applications={applicationList} devices={deviceList} busy={busy} stopped={stopped} onSubmit={launch} />}
        </QueryGuard>
      </SectionCard>
      <OpenSessions onClosed={reloadTable} />
      <SectionCard title={t('simulator.session.historyTitle')}>
        <SessionsTable refetchRef={refetchRef} />
      </SectionCard>
    </Stack>
  );
}
