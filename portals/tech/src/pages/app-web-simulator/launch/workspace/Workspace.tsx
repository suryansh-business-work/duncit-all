import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../../shared/access';
import ControlCard from './facts/ControlCard';
import SessionFacts from './facts/SessionFacts';
import SignInCard from './facts/SignInCard';
import { useLiveSession } from './live/useLiveSession';
import { useHand } from './live/useHand';
import { useFrames } from './live/useFrames';
import ActivityPanels from './panels/ActivityPanels';
import { SIMULATOR_LIVE_STATE, type LiveInfo, type WorkspaceSession } from './queries';
import RecordingBar from './recording/RecordingBar';
import { rightsOf } from './rights';
import ScreenPanel from './screen/ScreenPanel';
import { useSteps } from './useSteps';

/** Facts left, browser centre, activity right; one under the other on a small screen. */
const LAYOUT = {
  display: 'grid',
  gap: 2,
  alignItems: 'start',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(220px, 1fr) minmax(0, 2.4fr) minmax(280px, 1.4fr)' },
} as const;

interface Props {
  session: WorkspaceSession;
  reload: () => Promise<unknown>;
}

/** The whole workspace of one session. Once it has ended, what it was stays readable and nothing can be done. */
export default function Workspace({ session, reload }: Readonly<Props>) {
  const { t } = useTranslation();
  const { access, can } = useSimulatorAccess();
  const [info, setInfo] = useState<LiveInfo | null>(null);
  // Where the browser is now: the session only knows how it was opened, and the device may have been turned.
  const state = useQuery(SIMULATOR_LIVE_STATE, { variables: { session_id: session.id }, skip: !session.live, fetchPolicy: 'network-only' });
  const now = info ?? state.data?.simulatorLiveState ?? null;
  const viewport = { width: now?.width ?? session.width, height: now?.height ?? session.height };

  const { canvasRef, drawn, paint } = useFrames();
  const live = useLiveSession({ sessionId: session.id, live: session.live, onFrame: paint, onInfo: setInfo });
  const rights = rightsOf(session, { userId: access?.user_id ?? '', can }, live.connection);
  const hand = useHand({ canvasRef, viewport, touch: session.touch, enabled: rights.blocked === '', send: live.send });
  const { runSteps, running } = useSteps(session.id, setInfo);

  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('simulator.session.onDevice', { vars: { application: session.application_name, device: session.device_name } })}
        subtitle={t('simulator.workspace.subtitle')}
      />
      {!session.live && <Alert severity="info">{t('simulator.workspace.ended', { vars: { reason: session.error_message || session.close_reason || session.status } })}</Alert>}
      <Box sx={LAYOUT}>
        <Stack spacing={2}>
          <SessionFacts session={session} info={now} viewport={viewport} />
          <ControlCard session={session} rights={rights} />
          {rights.signIn && <SignInCard session={session} />}
        </Stack>
        <ScreenPanel
          session={session}
          info={now}
          viewport={viewport}
          rights={rights}
          live={live}
          picture={{ canvasRef, drawn }}
          hand={hand}
          steps={{ runSteps, running }}
          reload={reload}
        />
        <ActivityPanels session={session} rights={rights} events={live.events} steps={{ runSteps, running }} />
      </Box>
      <RecordingBar session={session} rights={rights} />
    </Stack>
  );
}
