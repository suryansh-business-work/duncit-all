import { useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { QueryGuard } from '@duncit/ui';
import { useSetBreadcrumbs } from '@duncit/shell';
import { useTranslation } from '@duncit/app-settings';
import { SIMULATOR_PATHS } from '../../shared/paths';
import { usePolling } from '../../studio/usePolling';
import { SIMULATOR_SESSION } from './queries';
import Workspace from './Workspace';

/** One session: its live browser, what is known about it, and everything done in it. */
export default function WorkspacePage() {
  const { t } = useTranslation();
  const id = String(useParams().id);
  const result = useQuery(SIMULATOR_SESSION, { variables: { id }, fetchPolicy: 'cache-and-network' });
  const session = result.data?.simulatorSession;
  usePolling(result, session?.live ?? false);
  useSetBreadcrumbs([
    { label: t('simulator.nav.launch'), to: SIMULATOR_PATHS.launch },
    { label: session ? t('simulator.session.onDevice', { vars: { application: session.application_name, device: session.device_name } }) : t('simulator.workspace.title') },
  ]);

  return (
    <QueryGuard loading={result.loading && !session} error={session ? undefined : result.error}>
      {session && <Workspace key={session.id} session={session} reload={result.refetch} />}
    </QueryGuard>
  );
}
