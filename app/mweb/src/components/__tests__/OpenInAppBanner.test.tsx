import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { gql } from '@apollo/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import OpenInAppBanner from '../OpenInAppBanner';

const APP_VERSION_INFO = gql`
  query AppVersionInfoBanner {
    appVersionInfo {
      android_store_url
      ios_store_url
    }
  }
`;

const storeMock = (ios: string | null, android: string | null) => ({
  request: { query: APP_VERSION_INFO },
  result: {
    data: {
      appVersionInfo: {
        ios_store_url: ios,
        android_store_url: android,
      },
    },
  },
});

function setUserAgent(ua: string) {
  Object.defineProperty(navigator, 'userAgent', {
    value: ua,
    configurable: true,
  });
}

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36';
const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

function renderBanner(mocks: unknown[], entries = ['/pods?ref=x']) {
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      <MemoryRouter initialEntries={entries}>
        <OpenInAppBanner />
      </MemoryRouter>
    </MockedProvider>,
  );
}

describe('OpenInAppBanner', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    setUserAgent(DESKTOP_UA);
  });

  it('renders nothing on desktop user agents', () => {
    setUserAgent(DESKTOP_UA);
    const { container } = renderBanner([]);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId('open-in-app-banner')).not.toBeInTheDocument();
  });

  it('renders the banner on Android and shows the Get app store button', async () => {
    setUserAgent(ANDROID_UA);
    renderBanner([storeMock(null, 'https://play.google.com/app')]);

    expect(await screen.findByTestId('open-in-app-banner')).toBeInTheDocument();
    expect(screen.getByText('Duncit is better in the app')).toBeInTheDocument();

    const getApp = await screen.findByRole('link', { name: 'Get app' });
    expect(getApp).toHaveAttribute('href', 'https://play.google.com/app');
    expect(getApp).toHaveAttribute('target', '_blank');
  });

  it('uses the iOS store url on iPhone user agents', async () => {
    setUserAgent(IOS_UA);
    renderBanner([storeMock('https://apps.apple.com/app', null)]);

    const getApp = await screen.findByRole('link', { name: 'Get app' });
    expect(getApp).toHaveAttribute('href', 'https://apps.apple.com/app');
  });

  it('does not render the Get app button when no store url is available', async () => {
    setUserAgent(ANDROID_UA);
    renderBanner([storeMock(null, null)]);

    await screen.findByTestId('open-in-app-banner');
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Get app' })).not.toBeInTheDocument(),
    );
  });

  it('deep-links into the app at the current path when Open is clicked', () => {
    setUserAgent(ANDROID_UA);
    const original = globalThis.location.href;
    let assigned = '';
    Object.defineProperty(globalThis, 'location', {
      value: { href: original, pathname: '/pods', search: '?ref=x' },
      configurable: true,
    });
    // Track assignment via a setter.
    Object.defineProperty(globalThis.location, 'href', {
      set: (v: string) => {
        assigned = v;
      },
      get: () => assigned,
      configurable: true,
    });

    renderBanner([storeMock(null, 'https://play.google.com/app')], ['/pods?ref=x']);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(assigned).toBe('duncit://pods?ref=x');
  });

  it('stays closed once closed, on every later load', async () => {
    setUserAgent(ANDROID_UA);
    const { unmount } = renderBanner([storeMock(null, 'https://play.google.com/app')]);
    await screen.findByTestId('open-in-app-banner');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() =>
      expect(screen.queryByTestId('open-in-app-banner')).not.toBeInTheDocument(),
    );

    unmount();
    renderBanner([storeMock(null, 'https://play.google.com/app')]);
    expect(screen.queryByTestId('open-in-app-banner')).not.toBeInTheDocument();
  });

  it('still shows and closes in a browser that blocks storage', async () => {
    setUserAgent(ANDROID_UA);
    const blocked = () => {
      throw new Error('blocked');
    };
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    const warn = vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
    renderBanner([storeMock(null, 'https://play.google.com/app')]);
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByTestId('open-in-app-banner')).not.toBeInTheDocument();
    expect(warn).toHaveBeenCalledWith('OpenInAppBanner', 'rememberDismissal', { error: expect.any(Error) });
    for (const spy of [read, write, warn]) spy.mockRestore();
  });

  it('sits above the bottom nav and publishes its height for other overlays', async () => {
    setUserAgent(ANDROID_UA);
    renderBanner([storeMock(null, 'https://play.google.com/app')]);

    const banner = await screen.findByTestId('open-in-app-banner');
    expect(banner).toHaveStyle({
      bottom: 'calc(12px + var(--duncit-bottom-nav-overlay-offset, env(safe-area-inset-bottom, 0px)))',
    });
    expect(
      document.documentElement.style.getPropertyValue('--duncit-app-banner-offset'),
    ).not.toBe('');
  });

  it('renders both actions at the same height and lets the copy wrap', async () => {
    setUserAgent(ANDROID_UA);
    renderBanner([storeMock(null, 'https://play.google.com/app')]);

    const open = await screen.findByRole('button', { name: 'Open' });
    const getApp = await screen.findByRole('link', { name: 'Get app' });
    expect(open).toHaveStyle({ height: '44px' });
    expect(getApp).toHaveStyle({ height: '44px' });
    expect(screen.getByText('Duncit is better in the app')).not.toHaveStyle({
      textOverflow: 'ellipsis',
    });
  });

  it('clears the published offset once dismissed', async () => {
    setUserAgent(ANDROID_UA);
    renderBanner([storeMock(null, 'https://play.google.com/app')]);

    await screen.findByTestId('open-in-app-banner');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    await waitFor(() =>
      expect(
        document.documentElement.style.getPropertyValue('--duncit-app-banner-offset'),
      ).toBe(''),
    );
  });
});
