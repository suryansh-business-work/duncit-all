import { Linking } from 'react-native';
import { fireEvent, screen, within } from '@testing-library/react-native';

import type { ClubHostRow as ClubHostRowData, ClubHostsSummary } from '@/hooks/useClubHosts';
import { renderWithProviders } from '@/utils/test-utils';
import { ClubHostRow } from '../ClubHostRow';
import { HostContactPills } from '../HostContactPills';
import { InactiveHostsNotice } from '../InactiveHostsNotice';
import { ScoreBar } from '../ScoreBar';

/** The key, then the plural count and the vars — so each assertion names what is shown. */
jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string, opts?: { count?: number; vars?: Record<string, string | number> }) =>
    [key, opts?.count, ...Object.values(opts?.vars ?? {})]
      .filter((part) => part !== undefined)
      .join(':');
  return { useTranslation: () => ({ t }) };
});

const hostOf = (patch: Partial<ClubHostRowData> = {}): ClubHostRowData => ({
  user_id: 'u1',
  name: 'Asha',
  photo_url: null,
  phone: '9876543210',
  whatsapp: null,
  email: 'asha@duncit.com',
  last_pod_at: '2031-05-01T10:00:00.000Z',
  completed_this_month: 2,
  upcoming_count: 3,
  monthly_target: 4,
  score: 50,
  is_inactive: false,
  engagement_status_label: 'New',
  ...patch,
});

describe('ScoreBar', () => {
  it('shows the percent and reports it to a screen reader', () => {
    renderWithProviders(<ScoreBar score={65} testID="bar" />);
    expect(screen.getByTestId('bar-percent')).toHaveTextContent('clubAdmin.hosts.scorePercent:65');
    expect(screen.getByLabelText('clubAdmin.hosts.scoreAria:65').props['aria-valuenow']).toBe(65);
  });

  it('keeps the bar within 0–100 while the percent says what the server sent', () => {
    renderWithProviders(<ScoreBar score={130} testID="bar" large />);
    expect(screen.getByTestId('bar-percent')).toHaveTextContent('clubAdmin.hosts.scorePercent:130');
    expect(screen.getByTestId('bar').props['aria-valuenow']).toBe(100);
  });

  it('never draws a negative bar', () => {
    renderWithProviders(<ScoreBar score={-5} testID="bar" />);
    expect(screen.getByTestId('bar').props['aria-valuenow']).toBe(0);
  });
});

describe('HostContactPills', () => {
  it('spells out each channel and opens it', () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    renderWithProviders(
      <HostContactPills contact={{ phone: '9876543210', email: 'a@d.com' }} testID="contact" />,
    );
    expect(screen.getByTestId('contact-email')).toHaveTextContent(
      'podDetailsPanel.podClubAdminsCard.email: a@d.com',
    );
    expect(screen.getByTestId('contact-phone')).toHaveTextContent(
      'podDetailsPanel.podClubAdminsCard.phone: 9876543210',
    );
    expect(screen.queryByTestId('contact-whatsapp')).toBeNull();
    fireEvent.press(screen.getByTestId('contact-phone'));
    expect(openURL).toHaveBeenCalledWith('tel:9876543210');
    openURL.mockRestore();
  });

  it('labels the reach-out buttons Call / WhatsApp / Email', () => {
    renderWithProviders(
      <HostContactPills
        contact={{ phone: '1', whatsapp: '91 2', email: 'a@d.com' }}
        testID="reach"
        variant="reach"
      />,
    );
    // Each button's icon glyph is text too once its font loads, so the label is matched on its own.
    const labelOf = (id: string, key: string) => within(screen.getByTestId(id)).getByText(key);
    expect(labelOf('reach-email', 'clubAdmin.hosts.email')).toBeOnTheScreen();
    expect(labelOf('reach-phone', 'clubAdmin.hosts.call')).toBeOnTheScreen();
    expect(labelOf('reach-whatsapp', 'clubAdmin.hosts.whatsapp')).toBeOnTheScreen();
  });

  it('renders nothing for a host with no contact', () => {
    renderWithProviders(<HostContactPills contact={{}} testID="contact" />);
    expect(screen.queryByTestId('contact-email')).toBeNull();
    expect(screen.queryByTestId('contact-phone')).toBeNull();
  });
});

describe('InactiveHostsNotice', () => {
  const summaryOf = (patch: Partial<ClubHostsSummary> = {}): ClubHostsSummary => ({
    club_name: 'Smash Club',
    host_count: 5,
    inactive_count: 2,
    inactivity_days: 30,
    ...patch,
  });

  it('warns how many hosts went quiet, counted over every host', () => {
    renderWithProviders(<InactiveHostsNotice summary={summaryOf()} />);
    expect(screen.getByTestId('club-hosts-inactive-alert')).toHaveTextContent(
      'clubAdmin.hosts.inactiveTitle:2:30clubAdmin.hosts.inactiveBody',
    );
    expect(screen.queryByTestId('club-hosts-all-active')).toBeNull();
  });

  it('says plainly when every host is active', () => {
    renderWithProviders(<InactiveHostsNotice summary={summaryOf({ inactive_count: 0 })} />);
    expect(screen.getByTestId('club-hosts-all-active')).toHaveTextContent(
      'clubAdmin.hosts.allActive:30',
    );
    expect(screen.queryByTestId('club-hosts-inactive-alert')).toBeNull();
  });

  it('says nothing for a club with no hosts', () => {
    renderWithProviders(
      <InactiveHostsNotice summary={summaryOf({ host_count: 0, inactive_count: 0 })} />,
    );
    expect(screen.queryByTestId('club-hosts-all-active')).toBeNull();
    expect(screen.queryByTestId('club-hosts-inactive-alert')).toBeNull();
  });
});

describe('ClubHostRow', () => {
  const mount = (host: ClubHostRowData, lastPod = '1 May 2031') => {
    const onOpen = jest.fn();
    renderWithProviders(<ClubHostRow host={host} lastPod={lastPod} testID="row" onOpen={onOpen} />);
    return onOpen;
  };

  it('shows the host, contacts, last pod, month progress, upcoming, score and status', () => {
    mount(hostOf());
    expect(screen.getByText('Asha')).toBeOnTheScreen();
    expect(screen.getByTestId('row-contact-email')).toBeOnTheScreen();
    expect(screen.getByTestId('row-last-pod')).toHaveTextContent(
      'clubAdmin.hosts.colLastPod1 May 2031',
    );
    expect(screen.getByTestId('row-month')).toHaveTextContent(
      'clubAdmin.hosts.colThisMonthclubAdmin.hosts.monthProgress:2:4',
    );
    expect(screen.getByTestId('row-upcoming')).toHaveTextContent('clubAdmin.hosts.colUpcoming3');
    expect(screen.getByTestId('row-score-percent')).toHaveTextContent(
      'clubAdmin.hosts.scorePercent:50',
    );
    expect(screen.getByTestId('row-status')).toHaveTextContent('New');
    expect(screen.queryByTestId('row-inactive')).toBeNull();
  });

  it('says No pod yet for a host who never completed one', () => {
    mount(hostOf({ last_pod_at: null }), '');
    expect(screen.getByTestId('row-last-pod')).toHaveTextContent(
      'clubAdmin.hosts.colLastPodclubAdmin.hosts.noPodYet',
    );
  });

  it('marks an inactive host', () => {
    mount(hostOf({ is_inactive: true, photo_url: 'https://cdn/a.jpg' }));
    expect(screen.getByTestId('row-inactive')).toHaveTextContent('clubAdmin.hosts.inactiveChip');
  });

  it('opens the host’s page from the name', () => {
    const onOpen = mount(hostOf());
    expect(screen.getByTestId('row-open').props['aria-label']).toBe('Asha');
    fireEvent.press(screen.getByTestId('row-open'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
