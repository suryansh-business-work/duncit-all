import { screen, within } from '@testing-library/react-native';

import type { ClubHostDetail } from '@/hooks/useClubHostDetail';
import { renderWithProviders } from '@/utils/test-utils';
import { HostContactCard } from '../HostContactCard';
import { HostScoreCard } from '../HostScoreCard';

/** The key, then the plural count and the vars — so each assertion names what is shown. */
jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string, opts?: { count?: number; vars?: Record<string, string | number> }) =>
    [key, opts?.count, ...Object.values(opts?.vars ?? {})]
      .filter((part) => part !== undefined)
      .join(':');
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({
    formatDate: (value: string) => `date(${value})`,
    formatDateTime: (value: string) => `datetime(${value})`,
  }),
}));

const hostOf = (patch: Partial<ClubHostDetail> = {}): ClubHostDetail => ({
  club_name: 'Smash Club',
  name: 'Asha',
  photo_url: null,
  phone: '9876543210',
  whatsapp: '+91 98765 43210',
  email: 'asha@duncit.com',
  last_pod_at: '2031-05-01',
  completed_this_month: 1,
  upcoming_count: 2,
  monthly_target: 4,
  score: 25,
  is_inactive: false,
  inactivity_days: 30,
  engagement_status_key: 'NEW',
  engagement_note: null,
  engagement_updated_at: null,
  statuses: [],
  score_history: [],
  ...patch,
});

describe('HostContactCard', () => {
  it('lists the ways to reach an active host, with no warning', () => {
    renderWithProviders(<HostContactCard host={hostOf()} />);
    expect(screen.getByText('clubAdmin.hosts.contactTitle')).toBeOnTheScreen();
    expect(screen.getByTestId('club-host-contact-email')).toBeOnTheScreen();
    expect(screen.getByTestId('club-host-contact-phone')).toBeOnTheScreen();
    expect(screen.getByTestId('club-host-contact-whatsapp')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-host-inactive-warning')).toBeNull();
  });

  it('warns about a quiet host with the days since, and puts the reach-out buttons on the warning', () => {
    renderWithProviders(<HostContactCard host={hostOf({ is_inactive: true })} />);
    expect(screen.getByTestId('club-host-inactive-warning')).toHaveTextContent(
      'clubAdmin.hosts.warnTitle:Asha:30clubAdmin.hosts.warnBody',
      { exact: false },
    );
    // The button's icon glyph is text too once its font loads, so the label is matched on its own.
    expect(
      within(screen.getByTestId('club-host-reach-phone')).getByText('clubAdmin.hosts.call'),
    ).toBeOnTheScreen();
  });

  it('words the warning differently for a host who never completed a pod', () => {
    renderWithProviders(
      <HostContactCard host={hostOf({ is_inactive: true, last_pod_at: null })} />,
    );
    expect(screen.getByText('clubAdmin.hosts.warnNever:Asha')).toBeOnTheScreen();
  });

  it('says the host has no contact, with no reach-out buttons', () => {
    renderWithProviders(
      <HostContactCard
        host={hostOf({ is_inactive: true, phone: null, whatsapp: null, email: null })}
      />,
    );
    expect(screen.getByTestId('club-host-no-contact')).toHaveTextContent(
      'clubAdmin.hosts.noContact',
    );
    expect(screen.queryByTestId('club-host-reach-phone')).toBeNull();
    expect(screen.queryByTestId('club-host-contact-phone')).toBeNull();
  });
});

describe('HostScoreCard', () => {
  it('shows this month’s score and the facts behind it', () => {
    renderWithProviders(<HostScoreCard host={hostOf()} />);
    expect(screen.getByTestId('club-host-score-bar-percent')).toHaveTextContent(
      'clubAdmin.hosts.scorePercent:25',
    );
    expect(screen.getByTestId('club-host-score-caption')).toHaveTextContent(
      'clubAdmin.hosts.scoreCaption:1:4',
    );
    expect(screen.getByTestId('club-host-last-pod')).toHaveTextContent(
      'clubAdmin.hosts.lastPodLine:date(2031-05-01)',
    );
    expect(screen.getByTestId('club-host-upcoming')).toHaveTextContent(
      'clubAdmin.hosts.upcomingLine:2',
    );
  });

  it('says No pod yet when the host never completed one', () => {
    renderWithProviders(<HostScoreCard host={hostOf({ last_pod_at: null })} />);
    expect(screen.getByTestId('club-host-last-pod')).toHaveTextContent(
      'clubAdmin.hosts.lastPodLine:clubAdmin.hosts.noPodYet',
    );
  });

  it('explains that past months appear once calculated', () => {
    renderWithProviders(<HostScoreCard host={hostOf()} />);
    expect(screen.getByTestId('club-host-history-empty')).toHaveTextContent(
      'clubAdmin.hosts.historyEmpty',
    );
  });

  it('lists the snapshotted months', () => {
    renderWithProviders(
      <HostScoreCard
        host={hostOf({
          score_history: [
            { period: '2031-03', completed: 4, target: 4, score: 100 },
            { period: '2031-04', completed: 1, target: 4, score: 25 },
          ],
        })}
      />,
    );
    expect(screen.queryByTestId('club-host-history-empty')).toBeNull();
    expect(screen.getByTestId('club-host-history-2031-03')).toHaveTextContent(
      '2031-03 · clubAdmin.hosts.scorePercent:100clubAdmin.hosts.historyRow:4:4',
    );
    expect(screen.getByTestId('club-host-history-2031-04')).toBeOnTheScreen();
  });
});
