import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ClubWaSettingsSource } from '@duncit/forms/schemas';

import { useClubWhatsappSettings } from '@/hooks/useClubWhatsappSettings';
import { ClubWhatsappScreen } from '@/screens/ClubWhatsappScreen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
const mockPreventRemove = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { clubId: 'c1' } }),
  usePreventRemove: (held: boolean, leave: () => void) => mockPreventRemove(held, leave),
}));
jest.mock('@/hooks/useClubWhatsappSettings', () => ({ useClubWhatsappSettings: jest.fn() }));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({
    title,
    testID,
    children,
    onBack,
  }: {
    title: string;
    testID: string;
    children: unknown;
    onBack?: () => void;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text, View } = require('react-native');
    return (
      <View testID={testID}>
        <Text testID="screen-title">{title}</Text>
        {onBack ? (
          <Text testID="screen-back" onPress={onBack}>
            back
          </Text>
        ) : null}
        {children}
      </View>
    );
  },
}));
// Each card is tested on its own; here only what the screen hands them.
jest.mock('@/components/club-admin/whatsapp/WhatsappSettingsCard', () => ({
  WhatsappSettingsCard: ({
    state,
    view,
    extra,
  }: {
    state: { version: number };
    view: string | null;
    extra: unknown;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text, View } = require('react-native');
    return (
      <View>
        <Text testID="settings-card">{`version ${state.version} ${view ?? 'hub'}`}</Text>
        {view === null ? extra : null}
      </View>
    );
  },
}));
jest.mock('@/components/club-admin/whatsapp/WhatsappHubLinks', () => ({
  WhatsappHubLinks: ({
    canWrite,
    onView,
  }: {
    canWrite: boolean;
    onView: (view: string) => void;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text, View } = require('react-native');
    return (
      <View>
        <Text testID="can-write">{String(canWrite)}</Text>
        {['preview', 'status', 'write', 'log'].map((view) => (
          <Text key={view} testID={`open-${view}`} onPress={() => onView(view)}>
            {view}
          </Text>
        ))}
      </View>
    );
  },
}));
jest.mock('@/components/club-admin/whatsapp/WhatsappPreviewCard', () => ({
  WhatsappPreviewCard: ({ clubId, canTest }: { clubId: string; canTest: boolean }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return <Text testID="preview-card">{`${clubId} ${canTest ? 'can test' : 'cannot test'}`}</Text>;
  },
}));
jest.mock('@/components/club-admin/whatsapp/WhatsappStatusCard', () => ({
  WhatsappStatusCard: ({ clubId }: { clubId: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return <Text testID="status-card">{clubId}</Text>;
  },
}));
jest.mock('@/components/club-admin/whatsapp/WhatsappFollowerMessageCard', () => ({
  WhatsappFollowerMessageCard: ({ lastSentAt }: { lastSentAt: string | null }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return <Text testID="follower-card">{lastSentAt ?? 'never'}</Text>;
  },
}));
jest.mock('@/components/club-admin/whatsapp/WhatsappLogCard', () => ({
  WhatsappLogCard: ({ clubId }: { clubId: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return <Text testID="log-card">{clubId}</Text>;
  },
}));

const settingsMock = jest.mocked(useClubWhatsappSettings);
const base: ClubWaSettingsSource = {
  club_id: 'c1',
  enabled: true,
  paused: false,
  group_provider: 'OPENWA',
  individual_provider: 'AISENSY',
  destinations: [],
  triggers: [],
  announcement_template: '',
  welcome_template: '',
  follower_update_mode: 'OFF',
  follower_update_every: 5,
  last_follower_message_at: null,
  updated_at: null,
};
const destination = {
  id: 'd1',
  account_key: 'k',
  account_phone: '9198',
  group_jid: '1@g.us',
  community_jid: '',
  group_name: 'G',
  primary: true,
  enabled: true,
  batch_minutes: 5,
  min_interval_minutes: 10,
};
const state = (settings: ClubWaSettingsSource | null) =>
  settingsMock.mockReturnValue({
    settings,
    choices: [],
    isLoading: false,
    error: null,
    refetch: jest.fn(),
    busy: false,
    saved: false,
    version: 2,
    save: jest.fn(),
  });

beforeEach(() => jest.clearAllMocks());

const open = (view: string) => fireEvent.press(screen.getByTestId(`open-${view}`));
const back = () => fireEvent.press(screen.getByTestId('screen-back'));

describe('ClubWhatsappScreen', () => {
  it('reads the club from the route and opens on the hub, with no page drawn', () => {
    state({ ...base, destinations: [destination] });
    renderWithProviders(<ClubWhatsappScreen />);
    expect(screen.getByTestId('screen-title')).toHaveTextContent('directory.clubs.tabWhatsapp');
    expect(settingsMock).toHaveBeenCalledWith('c1', 'mweb.common.somethingWentWrong');
    expect(screen.getByTestId('settings-card')).toHaveTextContent('version 2 hub');
    expect(screen.getByTestId('can-write')).toHaveTextContent('true');
    expect(screen.queryByTestId('preview-card')).toBeNull();
    expect(screen.queryByTestId('status-card')).toBeNull();
    expect(screen.queryByTestId('follower-card')).toBeNull();
    expect(screen.queryByTestId('log-card')).toBeNull();
    expect(screen.queryByTestId('screen-back')).toBeNull();
  });

  it('opens each page under its own title and comes back to the hub', () => {
    state({ ...base, destinations: [destination], last_follower_message_at: '2031-01-01' });
    renderWithProviders(<ClubWhatsappScreen />);
    const pages = [
      ['preview', 'directory.clubs.whatsapp.previewTitle', 'preview-card', 'c1 can test'],
      ['status', 'directory.clubs.whatsapp.statusTitle', 'status-card', 'c1'],
      ['write', 'directory.clubs.whatsapp.message.title', 'follower-card', '2031-01-01'],
      ['log', 'directory.clubs.whatsapp.logTitle', 'log-card', 'c1'],
    ] as const;
    for (const [view, title, card, text] of pages) {
      open(view);
      expect(screen.getByTestId('screen-title')).toHaveTextContent(title);
      expect(screen.getByTestId(card)).toHaveTextContent(text);
      back();
      expect(screen.queryByTestId(card)).toBeNull();
    }
  });

  it('holds hardware back on a page, and lets it leave from the hub', () => {
    state(base);
    renderWithProviders(<ClubWhatsappScreen />);
    expect(mockPreventRemove).toHaveBeenLastCalledWith(false, expect.any(Function));
    open('log');
    expect(mockPreventRemove).toHaveBeenLastCalledWith(true, expect.any(Function));
    act(() => mockPreventRemove.mock.lastCall?.[1]());
    expect(screen.queryByTestId('log-card')).toBeNull();
    expect(mockPreventRemove).toHaveBeenLastCalledWith(false, expect.any(Function));
  });

  it('offers no test without a group, and no update before the settings are read', () => {
    state(null);
    renderWithProviders(<ClubWhatsappScreen />);
    expect(screen.getByTestId('can-write')).toHaveTextContent('false');
    open('write');
    expect(screen.queryByTestId('follower-card')).toBeNull();
    back();
    open('preview');
    expect(screen.getByTestId('preview-card')).toHaveTextContent('c1 cannot test');
  });

  it('offers no test when the club has no group yet', () => {
    state(base);
    renderWithProviders(<ClubWhatsappScreen />);
    open('preview');
    expect(screen.getByTestId('preview-card')).toHaveTextContent('c1 cannot test');
    back();
    open('write');
    expect(screen.getByTestId('follower-card')).toHaveTextContent('never');
  });
});
