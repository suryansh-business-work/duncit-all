import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import DevicesOutlinedIcon from '@mui/icons-material/DevicesOutlined';
import { EmptyState, QueryGuard, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../../shared/access';
import OpenSessionItem from './OpenSessionItem';
import { SIMULATOR_LIVE_SESSIONS, type SessionRow } from './queries';
import { useCloseSession } from './useCloseSession';

const POLL_MS = 10_000;

interface Props {
  /** Runs after a session was closed here, for whatever else counts sessions. */
  onClosed: () => void;
}

/** The browsers that are open now: your own, or everybody's when you run the simulator. */
export default function OpenSessions({ onClosed }: Readonly<Props>) {
  const { t } = useTranslation();
  const { can, isAdmin } = useSimulatorAccess();
  const { data, loading, error } = useQuery(SIMULATOR_LIVE_SESSIONS, { fetchPolicy: 'cache-and-network', pollInterval: POLL_MS });
  const close = useCloseSession();
  // A session closed anywhere on this page reads as ended at once, before the next poll.
  const sessions = (data?.simulatorLiveSessions ?? []).filter((session) => session.live);

  const closeOne = async (session: SessionRow) => {
    if (await close(session.id)) onClosed();
  };

  return (
    <SectionCard title={t('simulator.session.openTitle')} subtitle={isAdmin ? t('simulator.session.openEverybody') : t('simulator.session.openYours')}>
      <QueryGuard loading={loading && !data} error={data ? undefined : error}>
        {sessions.length > 0 ? (
          <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0, '& > li + li': { borderTop: 1, borderColor: 'divider' } }}>
            {sessions.map((session) => (
              <OpenSessionItem key={session.id} session={session} canClose={can('simulator.launch')} onClose={closeOne} />
            ))}
          </Stack>
        ) : (
          <EmptyState compact icon={<DevicesOutlinedIcon />} title={t('simulator.session.noneOpenTitle')} body={t('simulator.session.noneOpenBody')} />
        )}
      </QueryGuard>
    </SectionCard>
  );
}
