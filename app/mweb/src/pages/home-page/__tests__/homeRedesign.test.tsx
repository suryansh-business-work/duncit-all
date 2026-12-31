import { MockedProvider } from '@apollo/client/testing/react';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { DISCOVER_CARD_IMAGE, useDiscoverCardImage } from '../useBrandingImage';
import { HOST_CTA_IMAGE, useHostCtaImage } from '../useHostCtaImage';

describe("the tiles' admin pictures", () => {
  const wrapper =
    (mocks: unknown[]) =>
    ({ children }: { children: ReactNode }) => <MockedProvider mocks={mocks as never}>{children}</MockedProvider>;
  const answer = (url: string) => ({
    request: { query: HOST_CTA_IMAGE },
    result: { data: { branding: { __typename: 'Branding', home_host_cta_image_url: url } } },
  });

  it('answers the admin picture, trimmed', async () => {
    const { result } = renderHook(() => useHostCtaImage(), { wrapper: wrapper([answer(' https://ik.imagekit.io/d/host.png ')]) });
    await waitFor(() => expect(result.current).toBe('https://ik.imagekit.io/d/host.png'));
  });

  it('answers nothing when none is set or an older server refuses the field', async () => {
    const blank = renderHook(() => useHostCtaImage(), { wrapper: wrapper([answer('')]) });
    const refused = renderHook(() => useHostCtaImage(), {
      wrapper: wrapper([{ request: { query: HOST_CTA_IMAGE }, result: { errors: [{ message: 'Cannot query field "home_host_cta_image_url" on type "Branding".' }] } }]),
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(blank.result.current).toBeUndefined();
    expect(refused.result.current).toBeUndefined();
  });

  it('answers the map picture from its own request', async () => {
    const { result } = renderHook(() => useDiscoverCardImage(), {
      wrapper: wrapper([
        {
          request: { query: DISCOVER_CARD_IMAGE },
          result: { data: { branding: { __typename: 'Branding', home_discover_card_image_url: ' https://ik.imagekit.io/d/map.webp ' } } },
        },
      ]),
    });
    await waitFor(() => expect(result.current).toBe('https://ik.imagekit.io/d/map.webp'));
  });
});
