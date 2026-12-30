import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

import IntroGate from '../IntroGate';
import IntroLink from '../IntroLink';
import { hasSeenIntro, INTRO_SEEN_KEY, markIntroSeen } from '../introSeen';
import { opLink, type OpHandler } from '../../../__tests__/op-link';
import { fallbackT } from '../../../i18n/fallback';

const h = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock('@duncit/logs', async (orig) => {
  const actual = await orig<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, mWeb: { ...actual.logs.mWeb, warn: h.warn } } };
});
vi.mock('../../AuthWordmark', () => ({ default: () => <p>duncit</p> }));

const Where = () => {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
};

const pictures = (list: string[]): OpHandler => () => ({ memberIntroSlides: list });

function visit(address = '/login', slides: OpHandler = pictures([]), more: Record<string, OpHandler> = {}) {
  const ops = opLink({ MemberIntroSlides: slides, ...more });
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="/login" element={<IntroGate><div data-testid="login"><IntroLink /><Where /></div></IntroGate>} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );
  return ops;
}

const title = () => screen.getByRole('heading', { level: 1 });
const click = (testId: string) => fireEvent.click(screen.getByTestId(testId));
const swipeTo = (scrollLeft: number, clientWidth: number) => {
  const pager = screen.getByTestId('intro-pager');
  Object.defineProperty(pager, 'clientWidth', { configurable: true, value: clientWidth });
  Object.defineProperty(pager, 'scrollLeft', { configurable: true, value: scrollLeft });
  fireEvent.scroll(pager);
};

beforeEach(() => {
  localStorage.clear();
  h.warn.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe('who sees the intro', () => {
  it.each(['/login', '/login?redirect=%2F'])('shows it to a first visit at %s', (address) => {
    visit(address);
    expect(screen.getByTestId('intro-screen')).toBeInTheDocument();
    expect(screen.queryByTestId('login')).not.toBeInTheDocument();
  });

  it('goes straight to sign-in for a shared link', () => {
    visit('/login?redirect=%2Fpod%2Fchess');
    expect(screen.getByTestId('login')).toBeInTheDocument();
  });

  it('is not shown twice', () => {
    localStorage.setItem(INTRO_SEEN_KEY, '1');
    visit();
    expect(screen.getByTestId('login')).toBeInTheDocument();
  });
});

describe('the intro pictures', () => {
  it('uses the login picture from Branding while Admin has set no slide pictures', async () => {
    const login = 'https://cdn.test/login.jpg';
    visit('/login', pictures([]), {
      BrandingAssets: () => ({
        branding: {
          app_name: 'Duncit',
          logo_url: '',
          mweb_favicon_url: '',
          mweb_logo_url: '',
          mweb_splash_url: '',
          mweb_splash_type: 'IMAGE',
          mweb_splash_fold_url: '',
          mweb_splash_fold_type: 'IMAGE',
          venues_card_video_url: '',
          login_background_image_enabled: true,
          login_background_image_url: login,
          login_background_video_enabled: false,
          login_background_video_url: '',
          terms_url: '',
          privacy_url: '',
        },
      }),
    });
    await waitFor(() => expect(screen.getByTestId('intro-backdrop')).toHaveAttribute('src', login));
  });
});

describe('leaving the intro', () => {
  it('shows login on “Log in” and remembers', () => {
    visit();
    click('intro-login');
    expect(screen.getByTestId('login')).toBeInTheDocument();
    expect(localStorage.getItem(INTRO_SEEN_KEY)).toBe('1');
  });

  it('goes to sign-up on “Get started”, keeping the redirect', () => {
    visit('/login?redirect=%2F');
    click('intro-start');
    expect(screen.getByTestId('where')).toHaveTextContent('/register?redirect=%2F');
    expect(localStorage.getItem(INTRO_SEEN_KEY)).toBe('1');
  });
});

describe('reopening the intro from login', () => {
  const shared = '/login?redirect=%2Fpod%2Fchess';

  it.each(['/login', shared])('opens from %s for someone who has seen it, and “Log in” returns there', async (address) => {
    localStorage.setItem(INTRO_SEEN_KEY, '1');
    visit(address);
    expect(screen.getByTestId('login-intro')).toHaveTextContent('Getting started');
    click('login-intro');
    expect(screen.getByTestId('intro-screen')).toBeInTheDocument();
    click('intro-login');
    expect(await screen.findByTestId('where')).toHaveTextContent(address);
    expect(screen.queryByTestId('intro-screen')).not.toBeInTheDocument();
  });

  it('keeps the shared link on the way to sign-up', () => {
    visit(shared);
    click('login-intro');
    click('intro-start');
    expect(screen.getByTestId('where')).toHaveTextContent('/register?redirect=%2Fpod%2Fchess');
  });
});

describe('the slides', () => {
  it('moves by dot and by swipe, ignoring an overscroll', () => {
    visit();
    expect(title()).toHaveTextContent(fallbackT('mweb.intro.findTitle'));
    click('intro-dot-2');
    expect(title()).toHaveTextContent(fallbackT('mweb.intro.ticketTitle'));
    expect(screen.getByTestId('intro-dot-2')).toHaveAttribute('aria-current', 'step');
    swipeTo(400, 400);
    expect(title()).toHaveTextContent(fallbackT('mweb.intro.meetTitle'));
    swipeTo(1600, 400);
    expect(title()).toHaveTextContent(fallbackT('mweb.intro.meetTitle'));
    swipeTo(0, 0);
    expect(title()).toHaveTextContent(fallbackT('mweb.intro.findTitle'));
  });

  it('scrolls the pager smoothly, or at once for reduced motion', () => {
    const scrollTo = vi.fn();
    visit();
    Object.assign(screen.getByTestId('intro-pager'), { scrollTo });
    click('intro-dot-1');
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, behavior: 'smooth' });
  });

  it('jumps without the animation when the person asked for less motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }));
    const scrollTo = vi.fn();
    visit();
    Object.assign(screen.getByTestId('intro-pager'), { scrollTo });
    click('intro-dot-1');
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, behavior: 'auto' });
    vi.unstubAllGlobals();
  });

  it('draws icons while there are no pictures', () => {
    visit();
    expect(screen.queryByTestId('intro-backdrop')).not.toBeInTheDocument();
    expect(screen.getByTestId('intro-artwork-find').querySelector('svg')).not.toBeNull();
  });

  it('builds the art and the backdrop from Admin’s pictures, repeating a short list', async () => {
    visit('/login', pictures(['https://img.test/a.jpg', 'https://img.test/b.jpg']));
    await waitFor(() => expect(screen.getByTestId('intro-backdrop')).toHaveAttribute('src', 'https://img.test/a.jpg'));
    const sources = (slide: string) =>
      [...screen.getByTestId(`intro-artwork-${slide}`).querySelectorAll('img')].map((img) => img.getAttribute('src'));
    expect(sources('find')).toEqual(['https://img.test/a.jpg', 'https://img.test/b.jpg', 'https://img.test/a.jpg']);
    expect(sources('meet')).toHaveLength(3);
    expect(sources('ticket')).toEqual(['https://img.test/a.jpg']);
    expect(screen.getByTestId('intro-artwork-ticket')).toHaveTextContent(fallbackT('mweb.podPending.whatsapp'));
    click('intro-dot-1');
    expect(screen.getByTestId('intro-backdrop')).toHaveAttribute('src', 'https://img.test/b.jpg');
  });

  it('logs when the pictures cannot be read, and carries on', async () => {
    visit('/login', () => {
      throw new Error('offline');
    });
    await waitFor(() => expect(h.warn).toHaveBeenCalledWith('IntroSlider', 'memberIntroSlides', expect.anything()));
    expect(screen.getByTestId('intro-screen')).toBeInTheDocument();
  });
});

describe('storage a browser refuses', () => {
  it('counts as seen and only logs', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(hasSeenIntro()).toBe(true);
    markIntroSeen();
    expect(h.warn).toHaveBeenCalledWith('intro', 'readSeen', expect.anything());
    expect(h.warn).toHaveBeenCalledWith('intro', 'markSeen', expect.anything());
  });
});
