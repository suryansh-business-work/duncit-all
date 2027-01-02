import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BottomNav from '../BottomNav';
import { setVenueToastRoom } from '../venue-request-toast/toastRoom';

const navigateMock = vi.fn();
const cartState = { totalCount: 0 };
const visibility = { visible: false, pending: false };

vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useNavigate: () => navigateMock };
});

vi.mock('../cart/CartContext', () => ({
  useCart: () => cartState,
}));

vi.mock('@duncit/app-settings', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, useProductVisibility: () => visibility };
});

class MockResizeObserver {
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
}

const ALWAYS_TABS = ['Home', 'Explore', 'Clubs', 'Venues'];

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <BottomNav />
    </MemoryRouter>,
  );

beforeEach(() => {
  navigateMock.mockReset();
  cartState.totalCount = 0;
  visibility.visible = false;
  (globalThis as unknown as { ResizeObserver: typeof MockResizeObserver }).ResizeObserver =
    MockResizeObserver;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('BottomNav', () => {
  it('renders the four always-present tabs and no cart while products are hidden', () => {
    renderAt('/');
    for (const label of ALWAYS_TABS) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByText('Cart')).not.toBeInTheDocument();
    // Chats and Following moved into the account menu.
    expect(screen.queryByText('Chats')).not.toBeInTheDocument();
    expect(screen.queryByText('Following')).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
  });

  it('adds the cart tab with its item count when products are visible', () => {
    visibility.visible = true;
    cartState.totalCount = 3;
    renderAt('/');
    expect(screen.getByTestId('tab-bar-Cart')).toHaveTextContent('Cart');
    expect(screen.getByTestId('tab-bar-cart-count')).toHaveTextContent('3');
  });

  it.each([
    ['/', '0'],
    ['/explore', '1'],
    ['/clubs', '2'],
    ['/venue/v1', '3'],
  ])('slides the highlight behind the open tab on %s', (path, index) => {
    renderAt(path);
    expect(screen.getByTestId('bottom-nav-highlight')).toHaveAttribute('data-index', index);
    expect(screen.getByTestId('bottom-nav-highlight')).toHaveStyle({
      width: 'calc((100% - 16px) / 4)',
      transform: `translateX(${Number(index) * 100}%)`,
    });
  });

  it('shares the bar with five once the cart is on it', () => {
    visibility.visible = true;
    renderAt('/cart');
    expect(screen.getByTestId('bottom-nav-highlight')).toHaveStyle({
      width: 'calc((100% - 16px) / 5)',
      transform: 'translateX(400%)',
    });
  });

  it('highlights nothing on a page that belongs to no tab', () => {
    renderAt('/account');
    expect(screen.queryByTestId('bottom-nav-highlight')).not.toBeInTheDocument();
  });

  it.each([
    ['light', 'rgba(156, 39, 176, 0.14)'],
    ['dark', 'rgba(206, 147, 216, 0.26)'],
  ] as const)('tints the highlight for %s mode', (mode, tint) => {
    render(
      <ThemeProvider theme={createTheme({ palette: { mode } })}>
        <MemoryRouter>
          <BottomNav />
        </MemoryRouter>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('bottom-nav-highlight')).toHaveStyle({ backgroundColor: tint });
  });

  it('floats clear of the screen edges', () => {
    renderAt('/');
    const frame = screen.getByTestId('bottom-nav').parentElement;
    expect(frame).toHaveStyle({ position: 'fixed', paddingLeft: '16px', paddingRight: '16px', transform: 'none' });
    expect(screen.getByTestId('bottom-nav')).toHaveStyle({ borderRadius: '24px' });
  });

  it('sets CSS custom properties for the bottom-nav offsets on mount', () => {
    renderAt('/');
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--duncit-bottom-nav-height')).not.toBe('');
    expect(root.style.getPropertyValue('--duncit-bottom-nav-offset')).not.toBe('');
    expect(root.style.getPropertyValue('--duncit-bottom-nav-content-offset')).not.toBe('');
  });

  it('cleans up the custom properties on unmount', () => {
    const { unmount } = renderAt('/');
    unmount();
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--duncit-bottom-nav-height')).toBe('');
    expect(root.style.getPropertyValue('--duncit-bottom-nav-offset')).toBe('');
  });

  it('navigates when a tab is clicked', () => {
    renderAt('/');
    fireEvent.click(screen.getByText('Explore'));
    expect(navigateMock).toHaveBeenCalledWith('/explore');
  });

  it('recomputes offsets on window resize', () => {
    renderAt('/');
    const root = document.documentElement;
    root.style.removeProperty('--duncit-bottom-nav-height');
    fireEvent(window, new Event('resize'));
    expect(root.style.getPropertyValue('--duncit-bottom-nav-height')).not.toBe('');
  });

  it.each([
    ['/', 'Home'],
    ['/explore/coffee', 'Explore'],
    ['/clubs', 'Clubs'],
    ['/club/some-slug', 'Clubs'],
    ['/venues', 'Venues'],
    ['/venue/abc', 'Venues'],
    ['/cart', 'Cart'],
  ])('marks the active tab for path %s', (path, label) => {
    visibility.visible = true;
    renderAt(path);
    const button = screen.getByText(label).closest('button');
    expect(button).toHaveClass('Mui-selected');
    expect(button).toHaveAttribute('aria-current', 'page');
  });

  it.each(['/clubs/manage', '/clubs/c1/pods', '/venues/dashboard', '/venues/fees', '/venues/food-menu'])(
    'highlights no tab inside the Studio, though its pages sit under /clubs and /venues (%s)',
    (path) => {
      renderAt(path);
      for (const label of ALWAYS_TABS) {
        expect(screen.getByText(label).closest('button')).not.toHaveClass('Mui-selected');
      }
    },
  );

  it.each(['/settings', '/chats/42', '/follow'])('highlights no tab for an unmatched path %s', (path) => {
    renderAt(path);
    for (const label of ALWAYS_TABS) {
      const button = screen.getByText(label).closest('button');
      expect(button).not.toHaveClass('Mui-selected');
    }
  });
});

describe('BottomNav while a page is read', () => {
  const mountPage = (path: string, scrollTop = 0) => {
    const page = document.createElement('div');
    page.id = 'main-scroll';
    Object.defineProperties(page, {
      scrollHeight: { value: 2000 },
      clientHeight: { value: 800 },
      scrollTop: { value: scrollTop, writable: true },
    });
    document.body.appendChild(page);
    const view = renderAt(path);
    const scrollTo = (y: number) =>
      act(() => {
        page.scrollTop = y;
        page.dispatchEvent(new Event('scroll'));
      });
    return { ...view, page, scrollTo };
  };
  const bar = () => screen.getByTestId('bottom-nav');
  const shift = () => document.documentElement.style.getPropertyValue('--duncit-bottom-nav-shift');

  afterEach(() => {
    document.getElementById('main-scroll')?.remove();
  });

  it.each(['/', '/clubs', '/venues'])('leaves on the way down %s and returns on the way up', (path) => {
    const { scrollTo } = mountPage(path);

    scrollTo(300);
    expect(bar()).toHaveAttribute('data-hidden', 'true');
    expect(shift()).toBe('var(--duncit-bottom-nav-height, 0px)');

    scrollTo(250);
    expect(bar()).not.toHaveAttribute('data-hidden');
    expect(shift()).toBe('');
  });

  it.each(['/explore', '/cart', '/club/run'])('stays put on %s', (path) => {
    const { scrollTo } = mountPage(path);

    scrollTo(300);

    expect(bar()).not.toHaveAttribute('data-hidden');
  });

  it('measures from where a restored page already is', () => {
    const { scrollTo } = mountPage('/', 600);

    scrollTo(605);

    expect(bar()).not.toHaveAttribute('data-hidden');
  });

  it('stops listening, and gives the shift back, once the bar is gone', () => {
    const { scrollTo, unmount, page } = mountPage('/');
    const remove = vi.spyOn(page, 'removeEventListener');
    scrollTo(300);

    unmount();

    expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(shift()).toBe('');
  });
});

describe('BottomNav swipes', () => {
  const swipe = (from: number, to: number) => {
    const page = screen.getByTestId('page');
    fireEvent.touchStart(page, { touches: [{ clientX: from, clientY: 300 }] });
    fireEvent.touchEnd(page, { changedTouches: [{ clientX: to, clientY: 300 }] });
  };
  const renderWithPage = (path: string) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <div id="main-scroll">
          <p data-testid="page">page</p>
        </div>
        <BottomNav />
      </MemoryRouter>,
    );

  it('steps to the next tab on a swipe left', () => {
    renderWithPage('/');
    swipe(320, 100);
    expect(navigateMock).toHaveBeenCalledWith('/explore');
  });

  it('opens the menu on a swipe past the first tab', () => {
    renderWithPage('/');
    swipe(100, 320);
    expect(navigateMock).toHaveBeenCalledWith('/menu');
  });

  it('counts the cart as the last tab only while it is on the bar', () => {
    renderWithPage('/venues');
    swipe(320, 100);
    expect(navigateMock).toHaveBeenLastCalledWith('/menu');
  });

  it('goes on to the cart once products are visible', () => {
    visibility.visible = true;
    renderWithPage('/venues');
    swipe(320, 100);
    expect(navigateMock).toHaveBeenLastCalledWith('/cart');
  });

  it('does nothing on a page that is not a tab', () => {
    renderWithPage('/club/c1');
    swipe(320, 100);
    expect(navigateMock).not.toHaveBeenCalled();
  });
});

describe('BottomNav with the venue requests card on it', () => {
  it('publishes its offset over the card, so what floats above clears both', () => {
    const offset = () => document.documentElement.style.getPropertyValue('--duncit-bottom-nav-overlay-offset');
    renderAt('/');
    expect(offset()).toBe('10px');
    act(() => setVenueToastRoom(90));
    expect(offset()).toBe('100px');
    act(() => setVenueToastRoom(0));
    expect(offset()).toBe('10px');
  });
});
