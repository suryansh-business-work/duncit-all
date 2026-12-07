import { renderHook } from '@testing-library/react-native';

import { useVenueCopy } from '../useVenueCopy';

const mockServer: Record<string, string> = {
  'mweb.common.save': 'Save',
  'venueApp.tabs.dashboard': 'Server dashboard',
};
const mockMemberT = jest.fn((key: string) => mockServer[key] ?? key);
const mockTranslator = { t: mockMemberT, locale: 'en', isRtl: false };
jest.mock('@/hooks/useTranslation', () => ({ useTranslation: () => mockTranslator }));

describe('useVenueCopy', () => {
  it('answers from the member mockTranslator first', () => {
    const { result } = renderHook(() => useVenueCopy());
    expect(result.current.t('mweb.common.save')).toBe('Save');
  });

  it('lets a mockServer venueApp key win over the bundled words', () => {
    const { result } = renderHook(() => useVenueCopy());
    expect(result.current.t('venueApp.tabs.dashboard')).toBe('Server dashboard');
  });

  it('falls back to the Venue Studio bundle, with variables filled in', () => {
    const { result } = renderHook(() => useVenueCopy());
    expect(result.current.t('venueApp.tabs.studio')).toBe('Studio');
    expect(result.current.t('venueApp.dashboard.greeting', { vars: { name: 'Asha' } })).toBe(
      'Hello, Asha',
    );
  });

  it('returns the key when nobody knows it', () => {
    const { result } = renderHook(() => useVenueCopy());
    expect(result.current.t('venueApp.nope')).toBe('venueApp.nope');
  });

  it('keeps the rest of the member mockTranslator', () => {
    const { result } = renderHook(() => useVenueCopy());
    expect(result.current.locale).toBe('en');
  });
});
