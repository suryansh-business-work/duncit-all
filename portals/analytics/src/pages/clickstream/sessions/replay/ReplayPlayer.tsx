import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { Alert, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import type { ClickstreamSessionReplay, ClickstreamTimelineEvent } from '../queries';
import ComponentInspector from './ComponentInspector';
import PlayerControls from './PlayerControls';
import type { WireComponent } from './replay-data';
import ReplayTimeline, { type TimelineMarker } from './ReplayTimeline';
import { usePlayerClock } from './usePlayerClock';
import { useReplayChunks } from './useReplayChunks';
import WireframeStage from './WireframeStage';

const DomStage = lazy(() => import('./DomStage'));

/** The session's length: the server's duration, or its start to its end. */
export function sessionLength(session: Pick<ClickstreamSessionReplay['session'], 'duration_ms' | 'started_at' | 'ended_at'>): number {
  if (session.duration_ms > 0) return session.duration_ms;
  return Math.max(0, Date.parse(session.ended_at) - Date.parse(session.started_at));
}

/** The last event at or before a time. */
export function eventAt(events: readonly ClickstreamTimelineEvent[], times: readonly number[], at: number): ClickstreamTimelineEvent | null {
  let found: ClickstreamTimelineEvent | null = null;
  for (let index = 0; index < times.length && times[index] <= at; index += 1) found = events[index] ?? found;
  return found;
}

/** The replay: its stage (DOM, wireframe, or none), the controls, the marked timeline and the inspector. */
export default function ReplayPlayer({ replay }: Readonly<{ replay: ClickstreamSessionReplay }>) {
  const { t } = useTranslation();
  const start = Date.parse(replay.session.started_at);
  const duration = sessionLength(replay.session);
  const eventTimes = useMemo(() => replay.events.map((event) => Math.max(0, Date.parse(event.occurred_at) - start)), [replay.events, start]);
  const markers = useMemo<TimelineMarker[]>(
    () =>
      replay.events.flatMap((event, index) =>
        event.marker ? [{ id: event.id, at: eventTimes[index], kind: event.marker, label: event.error_code || event.event_name }] : []
      ),
    [replay.events, eventTimes]
  );
  const [state, dispatch] = usePlayerClock(duration, eventTimes);
  const [picked, setPicked] = useState<WireComponent | null>(null);
  const loaded = useReplayChunks(replay.chunks, replay.session.started_at);
  const current = eventAt(replay.events, eventTimes, state.at);

  let stage: ReactNode = null;
  if (loaded.loading) stage = <Loader variant="page" />;
  else if (loaded.error) stage = <Alert severity="warning">{t('analytics.clickstream.replay.chunksFailed', { vars: { reason: parseApiError(loaded.error) } })}</Alert>;
  else if (replay.fidelity === 'DOM_RECONSTRUCTION' && loaded.domEvents.length > 1)
    stage = (
      <Suspense fallback={<Loader variant="page" />}>
        <DomStage events={loaded.domEvents} at={state.at} playing={state.playing} speed={state.speed} seekToken={state.seekToken} label={t('analytics.clickstream.replay.domLabel')} />
      </Suspense>
    );
  else if (loaded.frames.length > 0) stage = <WireframeStage frames={loaded.frames} at={state.at} onInspect={setPicked} />;
  else if (replay.chunks.length === 0) stage = <Alert severity="info">{t('analytics.clickstream.replay.eventsOnly')}</Alert>;

  return (
    <Stack spacing={2} data-testid="clickstream-replay-player">
      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} sx={{ alignItems: 'flex-start' }}>
        <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
          {stage}
        </Stack>
        <Stack sx={{ width: { xs: '100%', lg: 360 } }}>
          <ComponentInspector picked={picked} current={current} />
        </Stack>
      </Stack>
      <ReplayTimeline at={state.at} duration={duration} markers={markers} onSeek={(at) => dispatch({ type: 'seek', at })} />
      <PlayerControls state={state} dispatch={dispatch} eventTimes={eventTimes} />
    </Stack>
  );
}
