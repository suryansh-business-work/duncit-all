import { renderHook } from '@testing-library/react-native';

import { useTranslation } from '@/hooks/useTranslation';

let mockExpoConfig: { extra?: { studioApp?: string } } | null = null;
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockExpoConfig;
    },
  },
}));

// What the server catalogue (or the member bundle) answers; anything else comes back as its key.
let mockServer: Record<string, string> = {};
const mockMember = {
  locale: 'en',
  isRtl: false,
  t: (key: string) => mockServer[key] ?? key,
  setLocale: jest.fn(),
};
jest.mock('../../../../mobile-app/src/hooks/useTranslation', () => ({
  useTranslation: () => mockMember,
}));

beforeEach(() => {
  mockExpoConfig = { extra: { studioApp: 'venue' } };
  mockServer = { 'mweb.login.title': 'Welcome', 'mweb.login.subtitle': 'Discover local events' };
});

describe('studio useTranslation', () => {
  it('passes every other key to the member translator, unchanged', () => {
    const { result } = renderHook(() => useTranslation());
    expect(result.current.t('mweb.login.title')).toBe('Welcome');
    expect(result.current.t('mweb.nope')).toBe('mweb.nope');
    expect(result.current.locale).toBe('en');
    expect(result.current.setLocale).toBe(mockMember.setLocale);
  });

  it.each([
    ['venue', 'Run your venue on Duncit', ['Pod requests', 'Hosts & guests', 'Your venue']],
    ['host', 'Host pods on Duncit', ['Your pods', 'Your guests', 'Venues nearby']],
    ['club', 'Run your club on Duncit', ['Club pods', 'Members', 'Your city']],
    ['brand', 'Sell on Duncit', ['Orders', 'Customers', 'Your store']],
    ['gig', 'Find paid gigs near you', ['Paid gigs', 'People hiring', 'Near you']],
  ] as const)(
    '%s: says the sign-in words its own way, not the member app’s',
    (studio, line, chips) => {
      mockExpoConfig = { extra: { studioApp: studio } };
      const { t } = renderHook(() => useTranslation()).result.current;
      expect(t('mweb.login.subtitle')).toMatch(new RegExp(`^${line}`));
      expect([
        t('mweb.login.chipLocalEvents'),
        t('mweb.login.chipMeetPeople'),
        t('mweb.login.chipNearbyPods'),
      ]).toEqual(chips);
    },
  );

  it('lets the server’s words for the studio key win over the bundled ones', () => {
    mockServer['studioApp.apps.venue.loginSubtitle'] = 'Server venue line';
    const { result } = renderHook(() => useTranslation());
    expect(result.current.t('mweb.login.subtitle')).toBe('Server venue line');
  });

  it('keeps one translator across renders', () => {
    const { result, rerender } = renderHook(() => useTranslation());
    const first = result.current;
    rerender({});
    expect(result.current).toBe(first);
  });
});
