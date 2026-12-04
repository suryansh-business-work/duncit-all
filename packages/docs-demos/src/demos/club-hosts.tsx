import { Stack } from '@mui/material';
import { HostContactCard, HostIdentity, HostScoreBar, HostScoreCard, InactiveHostsAlert } from '@duncit/club-hosts';
import { defineDemo, defineDemos } from '../types';

interface AlertMock {
  hostCount: number;
  inactiveCount: number;
  inactivityDays: number;
}

interface HostMock {
  name: string;
  score: number;
  completedThisMonth: number;
  monthlyTarget: number;
  inactive: boolean;
  lastPodAt: string;
  phone: string;
  whatsapp: string;
  email: string;
}

const detailOf = (mock: HostMock) => ({
  user_id: 'host-1',
  club_id: 'club-1',
  club_name: 'Sunrise Tennis Club',
  name: mock.name,
  photo_url: null,
  phone: mock.phone || null,
  whatsapp: mock.whatsapp || null,
  email: mock.email || null,
  last_pod_at: mock.lastPodAt || null,
  completed_this_month: mock.completedThisMonth,
  upcoming_count: 1,
  monthly_target: mock.monthlyTarget,
  score: mock.score,
  is_inactive: mock.inactive,
  inactivity_days: 14,
  engagement_status_key: 'NOT_CONTACTED',
  engagement_status_label: 'Not Contacted',
  statuses: [],
  score_history: [{ period: '2026-10', completed: 4, target: 8, score: 50 }],
});

const host: HostMock = {
  name: 'Ravi Kumar',
  score: 25,
  completedThisMonth: 2,
  monthlyTarget: 8,
  inactive: true,
  lastPodAt: '2026-10-01T12:30:00.000Z',
  phone: '+91 98765 43210',
  whatsapp: '+91 98765-43211',
  email: 'ravi@example.com',
};

export default defineDemos('club-hosts', [
  defineDemo<AlertMock>({
    id: 'inactive-hosts-alert',
    title: 'The warning above a club’s hosts',
    note:
      'Counted over every host of the club, not the page on screen. Set inactiveCount to 0 for the all-clear, and hostCount to 0 to see it disappear for a club nobody hosts yet.',
    mock: { hostCount: 5, inactiveCount: 2, inactivityDays: 14 },
    render: (mock) => (
      <InactiveHostsAlert
        summary={{
          club_id: 'club-1',
          club_name: 'Sunrise Tennis Club',
          host_count: mock.hostCount,
          inactive_count: mock.inactiveCount,
          inactivity_days: mock.inactivityDays,
          monthly_pod_target: 8,
        }}
      />
    ),
  }),
  defineDemo<HostMock>({
    id: 'host-row',
    title: 'A host in the list: who, inactive or not, and the month’s score',
    note: 'The Partners console draws these in its table cells, mWeb in its card rows. A score of 100 turns the bar green.',
    mock: host,
    render: (mock) => (
      <Stack spacing={1.5} sx={{ maxWidth: 360 }}>
        <HostIdentity host={{ user_id: 'host-1', name: mock.name, photo_url: null, is_inactive: mock.inactive }} />
        <HostScoreBar score={mock.score} />
      </Stack>
    ),
  }),
  defineDemo<HostMock>({
    id: 'host-detail-cards',
    title: 'One host: how to reach them and how the month is going',
    note:
      'Clear lastPodAt to word the warning for a host who never ran a pod; clear the phone, WhatsApp and email to drop the reach-out buttons and show the no-contact note.',
    mock: host,
    render: (mock) => (
      <Stack spacing={2} sx={{ maxWidth: 560 }}>
        <HostContactCard host={detailOf(mock)} />
        <HostScoreCard host={detailOf(mock)} />
      </Stack>
    ),
  }),
]);
