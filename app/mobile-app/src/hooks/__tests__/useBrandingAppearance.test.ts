import { renderHook, waitFor } from '@testing-library/react-native';

import { print } from 'graphql';

import { BrandingDocument } from '@/graphql/branding';
import { BrandingAppearanceDocument } from '@/graphql/brandingAppearance';
import { useAppBranding, useBrandingAppearance } from '@/hooks/useBrandingAppearance';
import { graphqlRequest } from '@/services/graphql.client';
import { useBrandingAppearanceStore } from '@/stores/branding-appearance.store';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = jest.mocked(graphqlRequest);

const APPEARANCE = {
  default_color_theme: 'ocean',
  default_color_mode: 'LIGHT',
  enabled_color_themes: ['violet', 'ocean'],
  home_host_cta_image_url: 'https://ik.imagekit.io/d/host.png',
  home_discover_card_image_url: 'https://ik.imagekit.io/d/map.webp',
};

beforeEach(() => {
  mockRequest.mockReset();
  useBrandingAppearanceStore.setState({ data: undefined, isLoading: false, error: undefined });
});

describe('useBrandingAppearance', () => {
  it('asks for the colour-theme fields in their own request and answers them', async () => {
    mockRequest.mockResolvedValue({ branding: APPEARANCE });
    const { result } = renderHook(() => useBrandingAppearance());
    await waitFor(() => expect(result.current).toEqual(APPEARANCE));
    expect(mockRequest).toHaveBeenCalledWith(BrandingAppearanceDocument);
  });

  it('answers nothing when an older server refuses the fields', async () => {
    mockRequest.mockRejectedValue(
      new Error('Cannot query field "default_color_theme" on type "Branding".'),
    );
    const { result } = renderHook(() => useBrandingAppearance());
    await waitFor(() => expect(useBrandingAppearanceStore.getState().error).toBeTruthy());
    expect(result.current).toBeUndefined();
  });
});

describe('useAppBranding', () => {
  const branding = { app_name: 'Duncit', home_header_tagline: 'It All Starts Here!' };

  it('lays the colour-theme fields over Branding', async () => {
    mockRequest.mockResolvedValue({ branding: APPEARANCE });
    const { result } = renderHook(() => useAppBranding(branding));
    await waitFor(() => expect(result.current).toEqual({ ...branding, ...APPEARANCE }));
  });

  it('keeps Branding whole when the colour-theme request fails, so the logo and tagline stay', async () => {
    mockRequest.mockRejectedValue(
      new Error('Cannot query field "default_color_theme" on type "Branding".'),
    );
    const { result } = renderHook(() => useAppBranding(branding));
    await waitFor(() => expect(useBrandingAppearanceStore.getState().error).toBeTruthy());
    expect(result.current).toEqual(branding);
  });

  it('is undefined until Branding itself has arrived', () => {
    mockRequest.mockResolvedValue({ branding: APPEARANCE });
    const { result } = renderHook(() => useAppBranding(undefined));
    expect(result.current).toBeUndefined();
  });
});

describe('MobileBranding stays safe on an older server', () => {
  it('never asks for the colour-theme fields: a server without them would refuse all Branding', () => {
    const fields = [
      'default_color_theme',
      'default_color_mode',
      'enabled_color_themes',
      'home_host_cta_image_url',
      'home_discover_card_image_url',
    ];
    const branding = print(BrandingDocument);
    const appearance = print(BrandingAppearanceDocument);
    for (const field of fields) {
      expect(branding).not.toContain(field);
      expect(appearance).toContain(field);
    }
  });
});
