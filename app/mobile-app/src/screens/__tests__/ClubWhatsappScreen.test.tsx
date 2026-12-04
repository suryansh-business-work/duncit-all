import { screen } from '@testing-library/react-native';
import type { ClubWaSettingsSource } from '@duncit/forms/schemas';

import { useClubWhatsappSettings } from '@/hooks/useClubWhatsappSettings';
import { ClubWhatsappScreen } from '@/screens/ClubWhatsappScreen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@react-navigation/native', () => ({ useRoute: () => ({ params: { clubId: 'c1' } }) }));
jest.mock('@/hooks/useClubWhatsappSettings', () => ({ useClubWhatsappSettings: jest.fn() }));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({
    title,
    testID,
    children,
  }: {
    title: string;
    testID: string;
    children: unknown;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text, View } = require('react-native');
    return (
      <View testID={testID}>
        <Text testID="screen-title">{title}</Text>
        {children}
      </View>
    );
  },
}));
// Each card is tested on its own; here only what the screen hands them.
jest.mock('@/components/club-admin/whatsapp/WhatsappSettingsCard', () => ({
  WhatsappSettingsCard: ({ state }: { state: { version: number } }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return <Text testID="settings-card">{`version ${state.version}`}</Text>;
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

describe('ClubWhatsappScreen', () => {
  it('reads the club from the route and lays out every card, the follower card once settings are in', () => {
    state({ ...base, destinations: [destination], last_follower_message_at: '2031-01-01' });
    renderWithProviders(<ClubWhatsappScreen />);
    expect(screen.getByTestId('screen-title')).toHaveTextContent('directory.clubs.tabWhatsapp');
    expect(settingsMock).toHaveBeenCalledWith('c1', 'mweb.common.somethingWentWrong');
    expect(screen.getByTestId('settings-card')).toHaveTextContent('version 2');
    expect(screen.getByTestId('preview-card')).toHaveTextContent('c1 can test');
    expect(screen.getByTestId('status-card')).toHaveTextContent('c1');
    expect(screen.getByTestId('follower-card')).toHaveTextContent('2031-01-01');
    expect(screen.getByTestId('log-card')).toHaveTextContent('c1');
  });

  it('offers no test without a group and no follower card before the settings are read', () => {
    state(null);
    renderWithProviders(<ClubWhatsappScreen />);
    expect(screen.getByTestId('preview-card')).toHaveTextContent('c1 cannot test');
    expect(screen.queryByTestId('follower-card')).toBeNull();
  });

  it('offers no test when the club has no group yet', () => {
    state(base);
    renderWithProviders(<ClubWhatsappScreen />);
    expect(screen.getByTestId('preview-card')).toHaveTextContent('c1 cannot test');
    expect(screen.getByTestId('follower-card')).toHaveTextContent('never');
  });
});
