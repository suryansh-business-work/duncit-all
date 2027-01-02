import { useContext } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Divider, Stack, Typography } from '@mui/material';
import TimelineIcon from '@mui/icons-material/Timeline';
import type { StatusColorMap } from '@duncit/ui';
import SectionCard, { SectionEmpty } from './SectionCard';
import { PodDetailsAppearanceContext } from './appearance';
import PodLifecycleStrip, { type LifecycleStep } from './PodLifecycleStrip';
import PodActivityFeed from './PodActivityFeed';
import { type PodAuditEntry } from './queries';
import { usePodDetailsScope } from './scope';
import { useTranslation } from './i18n/useTranslation';
import type { Translate } from './i18n/useTranslation';

const ACTION_COLORS: StatusColorMap = {
  CREATE: 'success',
  UPDATE: 'info',
  RESUBMIT: 'info',
  DELETE: 'error',
  RESTORE: 'success',
  VENUE_APPROVED: 'success',
  VENUE_DECLINED: 'warning',
  COMPLETE: 'primary',
  REJECTED: 'error',
  ATTENDANCE_FORCED: 'warning',
};

/** The three lifecycle steps and which of them this pod has reached. */
function lifecycleOf(pod: any, t: Translate): LifecycleStep[] {
  const cancelled = Boolean(pod.is_deleted);
  const finished = cancelled || Boolean(pod.completed_at);
  const started = pod.pod_date_time && new Date(pod.pod_date_time).getTime() <= Date.now();
  const endedAt = cancelled ? pod.deleted_at : pod.completed_at;

  return [
    { key: 'created', label: t('podDetailsPanel.common.created'), when: pod.created_at, done: true },
    { key: 'date', label: t('podDetailsPanel.podTimelineSection.podDate'), when: pod.pod_date_time, done: Boolean(started) },
    {
      key: 'end',
      label: cancelled ? t('podDetailsPanel.common.cancelled') : t('podDetailsPanel.common.completed'),
      when: finished ? endedAt : null,
      done: finished,
      failed: cancelled,
    },
  ];
}

interface Props {
  pod: any;
}

/** Lifecycle strip (Created → Pod date → Completed/Cancelled) + the pod's full
 * audit activity, including who cancelled it and why. */
export default function PodTimelineSection({ pod }: Readonly<Props>) {
  const { t } = useTranslation();
  const scopeDocs = usePodDetailsScope();
  const { data, loading, error } = useQuery<any>(scopeDocs.auditTrail, {
    variables: { id: pod.id },
    fetchPolicy: 'cache-and-network',
  });
  const entries: PodAuditEntry[] = data?.podAuditLogs ?? [];
  const cancelEntry = entries.find((e) => e.action === 'DELETE');
  const member = useContext(PodDetailsAppearanceContext) === 'member';
  const activity = (
    <>
      {error && <Alert severity="error">{error.message}</Alert>}
      {!error && !loading && entries.length === 0 && (
        <SectionEmpty text="No recorded activity yet." />
      )}
      <PodActivityFeed entries={entries} colorMap={ACTION_COLORS} />
    </>
  );

  const lifecycle = (
    <Stack spacing={2.5}>
      <PodLifecycleStrip steps={lifecycleOf(pod, t)} />

      {pod.is_deleted && (
        <Alert severity="error">
          {cancelEntry
            ? `Cancelled by ${cancelEntry.actor_name || cancelEntry.source} — ${cancelEntry.note || 'no reason recorded'}`
            : 'This pod was cancelled.'}
        </Alert>
      )}
    </Stack>
  );
  const section = {
    icon: <TimelineIcon fontSize="small" />,
    title: t('podDetailsPanel.podTimelineSection.timeline'),
    loading: loading && entries.length === 0,
  };

  // The member look names the trail as a section of its own, as native does.
  if (member) {
    return (
      <>
        <SectionCard {...section} loading={false}>{lifecycle}</SectionCard>
        <SectionCard {...section} title={t('podDetailsPanel.podTimelineSection.activity')}>
          {activity}
        </SectionCard>
      </>
    );
  }

  return (
    <SectionCard {...section}>
      <Stack spacing={2.5}>
        {lifecycle}
        <Box>
          <Divider sx={{ mb: 2 }} />
          <Typography
            variant="subtitle2"
            sx={{
              fontWeight: 800,
              mb: 1.5
            }}>
            Activity
          </Typography>
          {activity}
        </Box>
      </Stack>
    </SectionCard>
  );
}
