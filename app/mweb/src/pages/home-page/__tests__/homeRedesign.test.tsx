import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fallbackT } from '../../../i18n/fallback';
import DiscoverNearbyCard from '../DiscoverNearbyCard';
import HostCtaBanner from '../HostCtaBanner';
import { DISCOVER_CARD_IMAGE } from '../useBrandingImage';
import { HOST_CTA_IMAGE, useHostCtaImage } from '../useHostCtaImage';

/** The Discover card asks Branding for its map picture; answer it (or with no picture). */
const mapAnswer = (url: string) => ({
  request: { query: DISCOVER_CARD_IMAGE },
  result: { data: { branding: { __typename: 'Branding', home_discover_card_image_url: url } } },
});
const withMap = (url: string, ui: ReactNode) => render(<MockedProvider mocks={[mapAnswer(url)]}>{ui}</MockedProvider>);

describe('HostCtaBanner', () => {
  it('titles a host card "Host your own pod" with pod in the accent, and creates a pod', () => {
    const onCreatePod = vi.fn();
    render(<HostCtaBanner isHost onCreatePod={onCreatePod} onBecomeHost={vi.fn()} imageUrl="https://ik.imagekit.io/d/host.png" />);
    const heading = screen.getByRole('heading');
    expect(heading).toHaveTextContent(`${fallbackT('mweb.home.hostCtaLead')} ${fallbackT('mweb.home.hostCtaAccent')}`);
    expect(heading.querySelector('em')).toHaveTextContent(fallbackT('mweb.home.hostCtaAccent'));
    expect(screen.getByText(fallbackT('mweb.home.hostCtaSubtitle'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: fallbackT('mweb.home.hostCtaButton') }));
    expect(onCreatePod).toHaveBeenCalledTimes(1);
  });

  it('invites everyone else to become a host, and draws text-only without a picture', () => {
    const onBecomeHost = vi.fn();
    render(<HostCtaBanner isHost={false} onCreatePod={vi.fn()} onBecomeHost={onBecomeHost} />);
    expect(screen.getByRole('heading')).toHaveTextContent(fallbackT('mweb.home.becomeHostCtaTitle'));
    expect(screen.queryByTestId('host-cta-banner-image')).toBeNull();
    expect(screen.queryByTestId('host-cta-banner-media')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: fallbackT('mweb.home.becomeHostCtaButton') }));
    expect(onBecomeHost).toHaveBeenCalledTimes(1);
  });
});

describe('DiscoverNearbyCard', () => {
  it('names the place the map opens on and opens it from See on Map', () => {
    const onOpen = vi.fn();
    withMap('', <DiscoverNearbyCard placeLabel="Gomti Nagar, Lucknow" onOpen={onOpen} />);
    expect(screen.getByRole('heading', { name: fallbackT('discoverNearby.entryTitle') })).toBeInTheDocument();
    expect(screen.getByTestId('discover-nearby-card-place')).toHaveTextContent('Gomti Nagar, Lucknow');
    expect(screen.getByTestId('discover-nearby-card-media')).toContainElement(screen.getByTestId('discover-nearby-card-pulse'));
    fireEvent.click(screen.getByRole('button', { name: fallbackT('discoverNearby.seeOnMap') }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('leaves the place line out when there is no place yet', () => {
    withMap('', <DiscoverNearbyCard placeLabel="" onOpen={vi.fn()} />);
    expect(screen.queryByTestId('discover-nearby-card-place')).toBeNull();
  });

  it("draws the admin's map picture behind the radar, inside the faded art area, and none without one", async () => {
    const { unmount } = withMap(' https://ik.imagekit.io/d/map.webp ', <DiscoverNearbyCard placeLabel="Lucknow" onOpen={vi.fn()} />);
    const map = await screen.findByTestId('discover-nearby-card-map');
    expect(map).toHaveAttribute('src', 'https://ik.imagekit.io/d/map.webp');
    // Decorative: the words on the card say what it is.
    expect(map).toHaveAttribute('alt', '');
    expect(screen.getByTestId('discover-nearby-card-media')).toContainElement(map);
    expect(screen.getByTestId('discover-nearby-card-media')).toContainElement(screen.getByTestId('discover-nearby-card-pulse'));
    unmount();
    withMap('', <DiscoverNearbyCard placeLabel="Lucknow" onOpen={vi.fn()} />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId('discover-nearby-card-map')).toBeNull();
  });
});

describe('useHostCtaImage', () => {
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
});
