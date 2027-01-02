import { Text } from 'react-native';
import { fireEvent, screen, within } from '@testing-library/react-native';
import type { ClubWaSettingsSource } from '@duncit/forms/schemas';

import { ClubWhatsappLink } from '@/components/club-admin/whatsapp/ClubWhatsappLink';
import { WhatsappHubLinks } from '@/components/club-admin/whatsapp/WhatsappHubLinks';
import { WhatsappLogCard } from '@/components/club-admin/whatsapp/WhatsappLogCard';
import { WhatsappPreviewCard } from '@/components/club-admin/whatsapp/WhatsappPreviewCard';
import { WhatsappSettingsCard } from '@/components/club-admin/whatsapp/WhatsappSettingsCard';
import { WhatsappStatusCard } from '@/components/club-admin/whatsapp/WhatsappStatusCard';
import { ClubWhatsappTrigger } from '@/generated/graphql/graphql';
import { useClubWhatsappLog, type ClubWhatsappLogRow } from '@/hooks/useClubWhatsappLog';
import { useClubWhatsappPreview } from '@/hooks/useClubWhatsappPreview';
import { useClubWhatsappStatus, type ClubWhatsappStatus } from '@/hooks/useClubWhatsappStatus';
import type { TablePageState } from '@/hooks/useTablePage';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string, opts?: { vars?: Record<string, string | number> }) =>
    opts?.vars ? `${key}:${Object.values(opts.vars).join(',')}` : key;
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: (iso: string) => `on ${iso}` }),
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/hooks/useClubWhatsappPreview', () => ({ useClubWhatsappPreview: jest.fn() }));
jest.mock('@/hooks/useClubWhatsappStatus', () => ({ useClubWhatsappStatus: jest.fn() }));
jest.mock('@/hooks/useClubWhatsappLog', () => ({ useClubWhatsappLog: jest.fn() }));

const previewMock = jest.mocked(useClubWhatsappPreview);
const statusMock = jest.mocked(useClubWhatsappStatus);
const logMock = jest.mocked(useClubWhatsappLog);

beforeEach(() => jest.clearAllMocks());

describe('ClubWhatsappLink', () => {
  it('opens the club WhatsApp screen', () => {
    renderWithProviders(<ClubWhatsappLink clubId="c1" />);
    expect(screen.getByText('directory.clubs.tabWhatsapp')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('club-pods-whatsapp'));
    expect(mockNavigate).toHaveBeenCalledWith('ClubWhatsapp', { clubId: 'c1' });
  });
});

describe('WhatsappSettingsCard', () => {
  const settings: ClubWaSettingsSource = {
    club_id: 'c1',
    enabled: true,
    paused: false,
    group_provider: 'OPENWA',
    individual_provider: 'AISENSY',
    destinations: [],
    triggers: [{ trigger: 'MEMBER_JOINED', enabled: true }],
    announcement_template: 'A',
    welcome_template: 'W',
    follower_update_mode: 'OFF',
    follower_update_every: 5,
    last_follower_message_at: null,
    updated_at: null,
  };
  const state = (over: Record<string, unknown> = {}) => ({
    settings: null,
    choices: [],
    isLoading: false,
    error: null,
    refetch: jest.fn().mockResolvedValue(undefined),
    busy: false,
    saved: false,
    version: 0,
    save: jest.fn().mockResolvedValue(undefined),
    ...over,
  });

  const hub = { view: null, onView: jest.fn(), extra: <Text testID="hub-extra">more</Text> };

  it('spins while the settings are read', () => {
    renderWithProviders(<WhatsappSettingsCard {...hub} state={state({ isLoading: true })} />);
    expect(screen.getByText('directory.clubs.whatsapp.subtitle')).toBeOnTheScreen();
    expect(screen.getByTestId('club-wa-settings-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-wa-settings-form')).toBeNull();
    // The other doors stay open while the settings are read.
    expect(screen.getByTestId('hub-extra')).toBeOnTheScreen();
  });

  it('drops the heading and the other doors on a settings page', () => {
    renderWithProviders(
      <WhatsappSettingsCard {...hub} view="templates" state={state({ settings, saved: true })} />,
    );
    expect(screen.queryByText('directory.clubs.whatsapp.subtitle')).toBeNull();
    expect(screen.queryByTestId('hub-extra')).toBeNull();
    expect(screen.getByTestId('field-announcement_template')).toBeOnTheScreen();
    expect(screen.getByTestId('club-wa-saved')).toBeOnTheScreen();
  });

  it('shows nothing of the settings on a page that is not theirs', () => {
    renderWithProviders(
      <WhatsappSettingsCard {...hub} view="log" state={state({ isLoading: true, saved: true })} />,
    );
    expect(screen.queryByTestId('club-wa-settings-loading')).toBeNull();
    expect(screen.queryByTestId('club-wa-saved')).toBeNull();
    expect(screen.queryByTestId('hub-extra')).toBeNull();
  });

  it('says why the read failed and reads again on retry', () => {
    const current = state({ error: 'No access to this club' });
    renderWithProviders(<WhatsappSettingsCard {...hub} state={current} />);
    expect(screen.getByText('No access to this club')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('club-wa-settings-load-error-retry'));
    expect(current.refetch).toHaveBeenCalledTimes(1);
  });

  it('opens the form on the stored settings and confirms a save', () => {
    renderWithProviders(<WhatsappSettingsCard {...hub} state={state({ settings, saved: true })} />);
    expect(screen.getByTestId('club-wa-settings-form')).toBeOnTheScreen();
    expect(screen.getByTestId('club-wa-row-templates')).toBeOnTheScreen();
    expect(screen.getByTestId('hub-extra')).toBeOnTheScreen();
    expect(screen.getByTestId('club-wa-saved')).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.saved')).toBeOnTheScreen();
  });

  it('opens the form on settings saved before, with no saved line yet', () => {
    const stored = { ...settings, updated_at: '2031-01-01T00:00:00.000Z', welcome_template: 'Hi' };
    renderWithProviders(
      <WhatsappSettingsCard {...hub} view="templates" state={state({ settings: stored })} />,
    );
    expect(screen.getByTestId('field-welcome_template').props.value).toBe('Hi');
    expect(screen.queryByTestId('club-wa-saved')).toBeNull();
    expect(screen.queryByTestId('club-wa-settings-loading')).toBeNull();
  });
});

describe('WhatsappPreviewCard', () => {
  const sendTest = jest.fn().mockResolvedValue(undefined);
  const preview = (over: Record<string, unknown> = {}) =>
    previewMock.mockReturnValue({
      preview: {
        announcement: 'Sunday run at 7',
        banner_url: 'https://img/b.jpg',
        welcome: 'Welcome aboard',
      },
      isLoading: false,
      error: null,
      sending: false,
      result: null,
      sendTest,
      ...over,
    });

  it('shows the banner, the announcement and the welcome, and sends a test', () => {
    preview();
    renderWithProviders(<WhatsappPreviewCard clubId="c1" canTest />);
    expect(screen.getByTestId('club-wa-preview-banner')).toBeOnTheScreen();
    expect(screen.getByText('Sunday run at 7')).toBeOnTheScreen();
    expect(screen.getByText('Welcome aboard')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-wa-no-pod')).toBeNull();
    // The send sits on the screen's pinned bar.
    expect(
      within(screen.getByTestId('club-wa-test-bar')).getByTestId('club-wa-send-test'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('club-wa-send-test'));
    expect(sendTest).toHaveBeenCalledTimes(1);
    expect(previewMock).toHaveBeenCalledWith('c1', 'mweb.common.somethingWentWrong');
  });

  it('says there is no pod to announce, and offers no test without a group', () => {
    preview({ preview: { announcement: null, banner_url: '', welcome: 'Welcome aboard' } });
    renderWithProviders(<WhatsappPreviewCard clubId="c1" canTest={false} />);
    expect(screen.getByTestId('club-wa-no-pod')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-wa-preview-banner')).toBeNull();
    expect(screen.queryByTestId('club-wa-preview-announcement')).toBeNull();
    expect(screen.getByTestId('club-wa-send-test')).toBeDisabled();
  });

  it('spins while loading and shows a read error', () => {
    preview({ preview: null, isLoading: true, error: 'Offline' });
    renderWithProviders(<WhatsappPreviewCard clubId="c1" canTest />);
    expect(screen.getByTestId('club-wa-preview-loading')).toBeOnTheScreen();
    expect(screen.getByText('Offline')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-wa-preview-welcome')).toBeNull();
  });

  it.each([
    [{ ok: true, reason: '' }, 'directory.clubs.whatsapp.testSent'],
    [{ ok: false, reason: 'Not an admin' }, 'directory.clubs.whatsapp.testFailed:Not an admin'],
  ])('reports how the test went (%o)', (result, text) => {
    preview({ result });
    renderWithProviders(<WhatsappPreviewCard clubId="c1" canTest />);
    expect(screen.getByTestId('club-wa-test-result')).toBeOnTheScreen();
    expect(screen.getByText(text)).toBeOnTheScreen();
  });

  it('cannot send a second test while one is on its way', () => {
    preview({ sending: true });
    renderWithProviders(<WhatsappPreviewCard clubId="c1" canTest />);
    expect(screen.getByTestId('club-wa-send-test')).toBeDisabled();
  });
});

describe('WhatsappStatusCard', () => {
  const retry = jest.fn().mockResolvedValue(undefined);
  const status: ClubWhatsappStatus = {
    global_paused: true,
    pending: 2,
    suppressed: 1,
    failed: [{ id: 'e1', trigger: ClubWhatsappTrigger.PodSoldOut, created_at: '2031-01-01' }],
    destinations: [
      {
        destination_id: 'd1',
        group_name: 'Runners',
        account_problem: 'ACCOUNT_DISCONNECTED',
        last_sent_at: '2031-01-02',
        next_eligible_at: null,
        last_error: 'ignored',
      },
      {
        destination_id: 'd2',
        group_name: 'Walkers',
        account_problem: 'SOMETHING_NEW',
        last_sent_at: null,
        next_eligible_at: null,
        last_error: '',
      },
      {
        destination_id: 'd3',
        group_name: 'Cyclists',
        account_problem: null,
        last_sent_at: null,
        next_eligible_at: '2031-01-03',
        last_error: 'Rate limited',
      },
    ],
  };

  it('shows the pause, the counts, each group and what failed, with a retry', () => {
    statusMock.mockReturnValue({ status, error: null, retrying: false, retry });
    renderWithProviders(<WhatsappStatusCard clubId="c1" />);
    expect(screen.getByTestId('club-wa-global-paused')).toBeOnTheScreen();
    expect(screen.getByTestId('club-wa-pending')).toHaveTextContent(
      'directory.clubs.whatsapp.pending2',
    );
    expect(screen.getByTestId('club-wa-suppressed')).toHaveTextContent(
      'directory.clubs.whatsapp.suppressed1',
    );
    expect(
      screen.getByText(
        'directory.clubs.whatsapp.lastSent: on 2031-01-02 · directory.clubs.whatsapp.nextEligible: —',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('directory.clubs.whatsapp.accountProblem.ACCOUNT_DISCONNECTED'),
    ).toBeOnTheScreen();
    // A problem hides the raw error; an unknown problem code is shown as sent.
    expect(screen.queryByText('ignored')).toBeNull();
    expect(screen.getByText('SOMETHING_NEW')).toBeOnTheScreen();
    expect(screen.getByTestId('club-wa-last-error-d3')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-wa-last-error-d2')).toBeNull();
    expect(
      screen.getByText('directory.clubs.whatsapp.trigger.POD_SOLD_OUT · on 2031-01-01'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('club-wa-retry-e1'));
    expect(retry).toHaveBeenCalledWith('e1');
  });

  it('shows a read error and nothing else before the status arrives', () => {
    statusMock.mockReturnValue({ status: null, error: 'Offline', retrying: false, retry });
    renderWithProviders(<WhatsappStatusCard clubId="c1" />);
    expect(screen.getByText('Offline')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-wa-pending')).toBeNull();
    expect(screen.queryByText('directory.clubs.whatsapp.failedTitle')).toBeNull();
  });

  it('lists no failures when nothing failed', () => {
    statusMock.mockReturnValue({
      status: { ...status, global_paused: false, failed: [], destinations: [] },
      error: null,
      retrying: false,
      retry,
    });
    renderWithProviders(<WhatsappStatusCard clubId="c1" />);
    expect(screen.queryByTestId('club-wa-global-paused')).toBeNull();
    expect(screen.queryByText('directory.clubs.whatsapp.failedTitle')).toBeNull();
  });

  it('holds retry while one is running', () => {
    statusMock.mockReturnValue({ status, error: null, retrying: true, retry });
    renderWithProviders(<WhatsappStatusCard clubId="c1" />);
    expect(screen.getByTestId('club-wa-retry-e1')).toBeDisabled();
  });
});

describe('WhatsappLogCard', () => {
  const loadMore = jest.fn();
  const refetch = jest.fn();
  const message = (id: string, over: Partial<ClubWhatsappLogRow> = {}): ClubWhatsappLogRow => ({
    id,
    destination_name: 'Runners',
    text: '\nSunday run\nDetails',
    trigger: 'POD_PUBLISHED',
    initiated_by_name: 'System',
    status: 'SENT',
    error: '',
    event_count: 2,
    created_at: '2031-01-01',
    ...over,
  });
  const log = (over: Partial<TablePageState<ClubWhatsappLogRow>> = {}) =>
    logMock.mockReturnValue({
      rows: [],
      total: 0,
      isLoading: false,
      isLoadingMore: false,
      hasError: false,
      hasMore: false,
      loadMore,
      refetch,
      ...over,
    });

  it('lists each message with its first line, status, sender and events, and pages in more', () => {
    log({
      rows: [
        message('m1'),
        message('m2', { text: '', status: 'FAILED', error: 'Gateway down' }),
        message('m3', { status: 'QUEUED' }),
      ],
      total: 30,
      hasMore: true,
    });
    renderWithProviders(<WhatsappLogCard clubId="c1" />);
    expect(screen.getAllByText('Sunday run')).toHaveLength(2);
    // A message with no text is named by its trigger.
    expect(screen.getByText('POD_PUBLISHED')).toBeOnTheScreen();
    expect(screen.getByText('Gateway down')).toBeOnTheScreen();
    expect(
      screen.getAllByText(
        'on 2031-01-01 · directory.clubs.whatsapp.col.by: System · directory.clubs.whatsapp.col.events: 2',
      ),
    ).toHaveLength(3);
    fireEvent.press(screen.getByTestId('club-wa-log-more'));
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('says nothing was sent yet', () => {
    log();
    renderWithProviders(<WhatsappLogCard clubId="c1" />);
    expect(screen.getByTestId('club-wa-log-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-wa-log-more')).toBeNull();
  });

  it('spins while loading and offers a retry after a failed read', () => {
    log({ isLoading: true });
    const { unmount } = renderWithProviders(<WhatsappLogCard clubId="c1" />);
    expect(screen.getByTestId('club-wa-log-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-wa-log-empty')).toBeNull();
    unmount();

    log({ hasError: true });
    renderWithProviders(<WhatsappLogCard clubId="c1" />);
    expect(screen.queryByTestId('club-wa-log-empty')).toBeNull();
    fireEvent.press(screen.getByTestId('club-wa-log-error-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe('WhatsappHubLinks', () => {
  const onView = jest.fn();
  const status: ClubWhatsappStatus = {
    global_paused: false,
    pending: 2,
    suppressed: 1,
    failed: [],
    destinations: [],
  };
  const read = (
    current: ClubWhatsappStatus | null,
    log: Partial<TablePageState<ClubWhatsappLogRow>> = {},
  ) => {
    statusMock.mockReturnValue({ status: current, error: null, retrying: false, retry: jest.fn() });
    logMock.mockReturnValue({
      rows: [],
      total: 12,
      isLoading: false,
      isLoadingMore: false,
      hasError: false,
      hasMore: false,
      loadMore: jest.fn(),
      refetch: jest.fn(),
      ...log,
    });
  };

  it('sums up each door and opens its page', () => {
    read(status);
    renderWithProviders(<WhatsappHubLinks clubId="c1" canWrite onView={onView} />);
    expect(
      screen.getByText(
        'directory.clubs.whatsapp.pending 2 · directory.clubs.whatsapp.suppressed 1',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.hub.messageCount:12')).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.hub.onceADay')).toBeOnTheScreen();
    for (const view of ['preview', 'status', 'write', 'log']) {
      fireEvent.press(screen.getByTestId(`club-wa-row-${view}`));
      expect(onView).toHaveBeenLastCalledWith(view);
    }
  });

  it('claims no counts before they are read, and offers no update without settings', () => {
    read(null, { isLoading: true });
    renderWithProviders(<WhatsappHubLinks clubId="c1" canWrite={false} onView={onView} />);
    expect(screen.queryByTestId('club-wa-row-write')).toBeNull();
    expect(screen.queryByText(/hub\.messageCount/)).toBeNull();
    expect(screen.queryByText(/whatsapp\.pending/)).toBeNull();
  });

  it('claims no message count after a failed read', () => {
    read(status, { hasError: true });
    renderWithProviders(<WhatsappHubLinks clubId="c1" canWrite onView={onView} />);
    expect(screen.queryByText(/hub\.messageCount/)).toBeNull();
  });
});
