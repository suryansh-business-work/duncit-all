import { renderHook } from '@testing-library/react-native';

import { useStudioAppTheme } from '../useStudioAppTheme';

const mockChain: unknown[][] = [];
jest.mock('@/stores/theme.store', () => ({
  useThemeStore: (sel: (s: { scheme: string }) => string) => sel({ scheme: 'dark' }),
}));
jest.mock('@/hooks/useBranding', () => ({
  useBranding: () => ({ data: { branding: { id: 'b' } } }),
}));
jest.mock('@/hooks/useBrandFont', () => ({ useBrandFont: () => 'font' }));
jest.mock('@/hooks/useBrandingAppearance', () => ({
  useAppBranding: (b: unknown) => (mockChain.push(['branding', b]), 'branding'),
}));
jest.mock('@/hooks/useAppearancePalettes', () => ({
  useAppearancePalettes: (local: unknown, b: unknown) => (
    mockChain.push(['palettes', !!local, b]),
    'palettes'
  ),
}));
jest.mock('@/hooks/useOccasionAppearance', () => ({
  useOccasionAppearance: (p: unknown, scheme: unknown) => (
    mockChain.push(['occasion', p, scheme]),
    { palettes: 'final', mode: 'dark', navTheme: 'nav' }
  ),
}));
jest.mock('@/hooks/useBrandTamaguiConfig', () => ({
  useBrandTamaguiConfig: (...args: unknown[]) => (mockChain.push(['config', ...args]), 'config'),
}));

it('runs the member theme chain end to end', () => {
  const { result } = renderHook(() => useStudioAppTheme());
  expect(result.current).toEqual({
    config: 'config',
    mode: 'dark',
    navTheme: 'nav',
    festive: false,
  });
  expect(mockChain).toEqual([
    ['branding', { id: 'b' }],
    ['palettes', true, 'branding'],
    ['occasion', 'palettes', 'dark'],
    ['config', 'font', 'final', 'branding'],
  ]);
});
