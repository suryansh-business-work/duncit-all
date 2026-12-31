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
  mockServer = {
    'mweb.login.title': 'Welcome',
    'mweb.quickAuth.welcomeSubtitle': 'Your next plan is waiting.',
  };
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
    ['venue', 'Run your venue on Duncit'],
    ['host', 'Host pods on Duncit'],
    ['club', 'Run your club on Duncit'],
    ['brand', 'Sell on Duncit'],
    ['gig', 'Find paid gigs near you'],
  ] as const)('%s: says the sign-in line its own way, not the member app’s', (studio, line) => {
    mockExpoConfig = { extra: { studioApp: studio } };
    const { t } = renderHook(() => useTranslation()).result.current;
    expect(t('mweb.quickAuth.welcomeSubtitle')).toMatch(new RegExp(`^${line}`));
  });

  it.each([
    ['venue', 'Fill your empty slots', 'Guests come with a ticket'],
    ['host', 'Plan your own pods', 'Tickets go out for you'],
    ['club', 'Plan your club’s pods', 'Tickets go out for you'],
    ['brand', 'List your products', 'Buyers stay updated'],
    ['gig', 'Find paid gigs near you', 'Talk to them directly'],
  ] as const)('%s: says its Getting started slides its own way', (studio, first, last) => {
    mockExpoConfig = { extra: { studioApp: studio } };
    const { t } = renderHook(() => useTranslation()).result.current;
    expect(t('mweb.intro.findTitle')).toBe(first);
    expect(t('mweb.intro.ticketTitle')).toBe(last);
    for (const key of ['findBody', 'meetTitle', 'meetBody', 'ticketBody']) {
      expect(t(`mweb.intro.${key}`)).not.toMatch(/mweb|studioApp/);
    }
  });

  it('lets the server’s words for the studio key win over the bundled ones', () => {
    mockServer['studioApp.apps.venue.loginSubtitle'] = 'Server venue line';
    const { result } = renderHook(() => useTranslation());
    expect(result.current.t('mweb.quickAuth.welcomeSubtitle')).toBe('Server venue line');
  });

  it('keeps one translator across renders', () => {
    const { result, rerender } = renderHook(() => useTranslation());
    const first = result.current;
    rerender({});
    expect(result.current).toBe(first);
  });
});
