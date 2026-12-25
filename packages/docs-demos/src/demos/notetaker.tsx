import { Stack } from '@mui/material';
import type { NotetakerNotesStatus, NotetakerStatus } from '@duncit/gql-types';
import { clockOf, deliveryActions, durationText, healthTiles, meetingActions, NOTES_STATUS_COLORS, notetakerFallbackT as t, shouldPoll, shouldPollDeliveries, STATUS_COLORS, type NotetakerHealth } from '@duncit/notetaker';
import { StatusChip } from '@duncit/ui';
import { defineDemo, defineDemos } from '../types';

interface MeetingMock {
  status: NotetakerStatus;
  notes_status: NotetakerNotesStatus;
  linkedToLead: boolean;
  transcript_ready: boolean;
  reviewed: boolean;
}

interface TimesMock {
  start_ms: number;
  duration_seconds: number | null;
}

interface DeliveryMock {
  status: 'PENDING' | 'SENDING' | 'SENT' | 'FAILED' | 'SKIPPED' | 'CANCELLED';
}

type HealthMock = Pick<NotetakerHealth, 'worker_configured' | 'worker_reachable' | 'worker_error' | 'login_state' | 'paused' | 'pause_reason' | 'worker_cpu_percent' | 'failed_today'>;

const BASE_HEALTH: NotetakerHealth = {
  worker_configured: true,
  worker_reachable: true,
  worker_error: '',
  login_state: 'SIGNED_IN',
  login_checked_at: '2026-12-23T09:00:00.000Z',
  worker_active: 1,
  worker_max: 2,
  worker_cpu_percent: 40,
  worker_memory_percent: 55,
  worker_disk_free_gb: 120,
  host_cpu_percent: 35,
  host_memory_percent: 60,
  host_disk_free_gb: 80,
  paused: false,
  pause_reason: '',
  queue: [{ status: 'QUEUED', count: 1 }],
  meetings_today: 4,
  failed_today: 0,
  ai_cost_today_usd: 0.12,
  checked_at: '2026-12-23T10:00:00.000Z',
};

export default defineDemos('notetaker', [
  defineDemo<MeetingMock>({
    id: 'meeting-actions',
    title: 'Which buttons a meeting shows',
    note: 'Set status to RECORDING: Stop appears and Delete goes. Untick linkedToLead: Review no longer saves to a lead.',
    mock: { status: 'COMPLETED', notes_status: 'READY', linkedToLead: true, transcript_ready: true, reviewed: false },
    render: (mock) => (
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        <StatusChip status={mock.status} colorMap={STATUS_COLORS} label={t(`notetaker.status.${mock.status}`)} />
        <StatusChip status={mock.notes_status} colorMap={NOTES_STATUS_COLORS} variant="outlined" label={t(`notetaker.notesStatus.${mock.notes_status}`)} />
      </Stack>
    ),
    compute: (mock) => ({
      Buttons: meetingActions({
        status: mock.status,
        notes_status: mock.notes_status,
        link: mock.linkedToLead ? { kind: 'CRM_LEAD' } : null,
        notes: null,
        transcript_ready: mock.transcript_ready,
        reviewed_at: mock.reviewed ? '2026-12-22T10:00:00.000Z' : null,
      }),
      'Page re-reads every 5 s': shouldPoll(mock),
    }),
  }),
  defineDemo<TimesMock>({
    id: 'times',
    title: 'Transcript times and recorded length',
    note: 'Past an hour a line reads h:mm:ss. Nothing recorded reads as nothing, never 0.',
    mock: { start_ms: 3_723_000, duration_seconds: 1830 },
    compute: (mock) => ({ 'Line starts at': clockOf(mock.start_ms), Recorded: durationText(mock.duration_seconds) }),
  }),
  defineDemo<DeliveryMock>({
    id: 'deliveries',
    title: 'Which buttons a sent message shows',
    note: 'Send again is for a message that is not waiting or on its way; Cancel only while it waits. The tab re-reads while one waits.',
    mock: { status: 'FAILED' },
    compute: (mock) => ({ ...deliveryActions(mock.status), 'Tab re-reads every 10 s': shouldPollDeliveries([mock]) }),
  }),
  defineDemo<HealthMock>({
    id: 'health',
    title: 'Tech › Notetaker health cards',
    note: 'Set worker_reachable to false or paused to true: the card turns red or amber with the reason. Set login_state to LOGIN_REQUIRED to see the sign-in card turn.',
    mock: { worker_configured: true, worker_reachable: true, worker_error: '', login_state: 'SIGNED_IN', paused: false, pause_reason: '', worker_cpu_percent: 40, failed_today: 0 },
    compute: (mock) => ({ Cards: healthTiles({ ...BASE_HEALTH, ...mock }, t) }),
  }),
]);
