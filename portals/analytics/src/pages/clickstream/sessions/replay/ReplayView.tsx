import { useQuery } from '@apollo/client/react';
import { Alert, Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { EM_DASH } from '@duncit/table';
import { InfoRow, SectionCard } from '@duncit/ui';
import EventTimeline from '../../../product/EventTimeline';
import { toTimelineItem } from '../../activity/event-columns';
import { asCount, asShare, platformLabel } from '../../common/format';
import QueryState from '../../common/QueryState';
import { CLICKSTREAM_REPLAY } from '../queries';
import ReplayPlayer from './ReplayPlayer';

const FIDELITY_LABEL: Record<string, string> = {
  DOM_RECONSTRUCTION: 'analytics.clickstream.replay.fidelityDom',
  WIREFRAME: 'analytics.clickstream.replay.fidelityWireframe',
  EVENTS_ONLY: 'analytics.clickstream.replay.fidelityEvents',
};

/** One session's replay with how faithful and how complete it is, the device it ran on, and every event. */
export default function ReplayView({ sessionId, reason }: Readonly<{ sessionId: string; reason: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(CLICKSTREAM_REPLAY, { variables: { session_id: sessionId, reason } });
  const replay = data?.getClickstreamSessionReplay;
  return (
    <QueryState loading={loading && !replay} error={error} testId="clickstream-replay">
      {replay && (
        <Stack spacing={2} data-testid="clickstream-replay">
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <Chip color="primary" label={t(FIDELITY_LABEL[replay.fidelity] ?? replay.fidelity)} data-testid="clickstream-replay-fidelity" />
            <Chip variant="outlined" label={t('analytics.clickstream.replay.completeness', { vars: { share: asShare(replay.completeness) } })} />
            {replay.missing_chunks > 0 && <Chip color="warning" label={t('analytics.clickstream.replay.missingChunks', { vars: { count: replay.missing_chunks } })} />}
            {replay.sequence_gaps > 0 && (
              <Chip color="warning" data-testid="clickstream-replay-gaps" label={t('analytics.clickstream.replay.gaps', { vars: { count: asCount(replay.sequence_gaps) } })} />
            )}
          </Stack>
          <Alert severity="info">{t('analytics.clickstream.replay.fidelityNote')}</Alert>
          {replay.gap_ranges.length > 0 && (
            <Alert severity="warning" data-testid="clickstream-replay-gap-ranges">
              {t('analytics.clickstream.replay.gapRanges', { vars: { ranges: replay.gap_ranges.map((gap) => `${gap.from}–${gap.to}`).join(', ') } })}
            </Alert>
          )}
          {replay.truncated && <Alert severity="warning">{t('analytics.clickstream.replay.truncated')}</Alert>}
          <ReplayPlayer replay={replay} />
          <SectionCard title={t('analytics.clickstream.replay.device')}>
            <Stack spacing={0.5}>
              <InfoRow label={t('analytics.clickstream.col.platform')} value={platformLabel(replay.session.platform, t)} />
              <InfoRow label={t('analytics.clickstream.col.appVersion')} value={replay.session.app_version || EM_DASH} />
              <InfoRow label={t('analytics.clickstream.replay.deviceModel')} value={replay.metadata.device_model || EM_DASH} />
              <InfoRow label={t('analytics.clickstream.replay.os')} value={replay.metadata.os_version || EM_DASH} />
              <InfoRow label={t('analytics.clickstream.replay.viewport')} value={replay.metadata.viewport || EM_DASH} />
              <InfoRow label={t('analytics.clickstream.replay.network')} value={replay.metadata.network_type || EM_DASH} />
            </Stack>
          </SectionCard>
          <SectionCard title={t('analytics.clickstream.replay.events')}>
            <EventTimeline items={replay.events.map(toTimelineItem)} testId="clickstream-replay-events" />
          </SectionCard>
        </Stack>
      )}
    </QueryState>
  );
}
