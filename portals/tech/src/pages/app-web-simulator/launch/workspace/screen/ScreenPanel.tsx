import { useRef, useState } from 'react';
import { Stack } from '@mui/material';
import { notifyError } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { Viewport } from '../live/input';
import type { Picture } from '../live/useFrames';
import type { Hand } from '../live/useHand';
import type { Connection } from '../live/useLiveSession';
import type { LiveInfo, WorkspaceSession } from '../queries';
import type { Rights } from '../rights';
import type { Steps } from '../useSteps';
import BrowserControls from './BrowserControls';
import KeyRow from './KeyRow';
import LiveScreen from './LiveScreen';
import ScreenStatus from './ScreenStatus';
import SessionActions from './SessionActions';
import { TypeTextForm } from './type-text';
import ViewControls, { type View } from './ViewControls';

interface Props {
  session: WorkspaceSession;
  info: LiveInfo | null;
  viewport: Viewport;
  rights: Rights;
  live: { connection: Connection; watch: () => void };
  picture: Picture;
  hand: Hand;
  steps: Steps;
  reload: () => Promise<unknown>;
}

const FIRST_VIEW: View = { zoom: 'FIT', framed: true, safeArea: false };

/** The browser itself, and everything that drives it. */
export default function ScreenPanel({ session, info, viewport, rights, live, picture, hand, steps, reload }: Readonly<Props>) {
  const { t } = useTranslation();
  const [view, setView] = useState(FIRST_VIEW);
  const stageRef = useRef<HTMLDivElement>(null);
  const handOn = rights.blocked === '';

  const fullScreen = async () => {
    try {
      await stageRef.current?.requestFullscreen();
    } catch (error) {
      logs.portal.tech.warn('SimulatorWorkspace', 'fullScreen', { error });
      notifyError(t('simulator.view.fullScreenFailed'));
    }
  };

  return (
    <SectionCard title={t('simulator.workspace.screen')}>
      <Stack spacing={1.5}>
        <ScreenStatus session={session} info={info} rights={rights} connection={live.connection} refusal={hand.refusal} onReconnect={live.watch} />
        {rights.steps && <BrowserControls steps={steps} />}
        <LiveScreen
          session={session}
          viewport={viewport}
          picture={picture}
          stageRef={stageRef}
          zoom={view.zoom}
          framed={view.framed}
          safeArea={view.safeArea}
          handOn={handOn}
          guarded={info?.guard_ok !== false}
        />
        <ViewControls view={view} onChange={setView} />
        <SessionActions session={session} rights={rights} onFullScreen={fullScreen} reload={reload} />
        <TypeTextForm disabled={!handOn} onSubmit={hand.typeText} />
        <KeyRow disabled={!handOn} onPress={hand.pressKey} />
      </Stack>
    </SectionCard>
  );
}
