import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HeaderBrand from '../HeaderBrand';
import { HOME_REFRESH_EVENT } from '../queries';

const navigateMock = vi.fn();

vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useNavigate: () => navigateMock };
});

function renderBrand(props: { logoUrl?: string | null; appName?: string | null; tagline?: string | null } = {}) {
  return render(
    <MemoryRouter>
      <HeaderBrand {...props} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  navigateMock.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('HeaderBrand', () => {
  it('draws the wordmark named for a screen reader, with the tagline under it', () => {
    renderBrand({ appName: 'Acme', tagline: '  It All Starts Here!  ' });
    expect(screen.getByRole('img', { name: 'Acme' })).toBe(screen.getByTestId('header-brand-wordmark'));
    expect(screen.getByTestId('header-brand-tagline')).toHaveTextContent(/^It All Starts Here!$/);
  });

  it("shows the admin's logo when Branding sets one, named for a screen reader, instead of the wordmark", () => {
    renderBrand({ logoUrl: ' https://ik.imagekit.io/d/wordmark.png ', appName: 'Acme' });
    const logo = screen.getByRole('img', { name: 'Acme' });
    expect(logo).toBe(screen.getByTestId('header-brand-logo'));
    expect(logo).toHaveAttribute('src', 'https://ik.imagekit.io/d/wordmark.png');
    expect(screen.queryByTestId('header-brand-wordmark')).toBeNull();
  });

  it('keeps the bundled wordmark when the admin logo is blank', () => {
    renderBrand({ logoUrl: '   ', appName: 'Acme' });
    expect(screen.getByTestId('header-brand-wordmark')).toBeInTheDocument();
    expect(screen.queryByTestId('header-brand-logo')).toBeNull();
  });

  it('names the wordmark Duncit and shows no tagline line when neither is set', () => {
    renderBrand({ appName: '  ', tagline: '   ' });
    expect(screen.getByRole('img', { name: 'Duncit' })).toBeInTheDocument();
    expect(screen.queryByTestId('header-brand-tagline')).toBeNull();
  });

  it('navigates home and scrolls to top on click', () => {
    const scrollSpy = vi.fn();
    const el = document.createElement('div');
    el.id = 'main-scroll';
    (el as unknown as { scrollTo: typeof scrollSpy }).scrollTo = scrollSpy;
    document.body.appendChild(el);

    renderBrand({ appName: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: 'Go to home and refresh' }));

    expect(navigateMock).toHaveBeenCalledWith('/');
    expect(scrollSpy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'smooth' });
    document.body.removeChild(el);
  });

  it('falls back to window.scrollTo when there is no main-scroll element', () => {
    const scrollSpy = vi.spyOn(globalThis, 'scrollTo').mockImplementation(() => {});
    renderBrand({ appName: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: 'Go to home and refresh' }));
    expect(scrollSpy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'smooth' });
  });

  it('dispatches the home-refresh event when already on the home path', () => {
    window.history.pushState({}, '', '/');
    const listener = vi.fn();
    globalThis.addEventListener(HOME_REFRESH_EVENT, listener);
    renderBrand({ appName: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: 'Go to home and refresh' }));
    expect(listener).toHaveBeenCalled();
    globalThis.removeEventListener(HOME_REFRESH_EVENT, listener);
  });

  it('does not dispatch the home-refresh event when not on the home path', () => {
    window.history.pushState({}, '', '/clubs');
    const listener = vi.fn();
    globalThis.addEventListener(HOME_REFRESH_EVENT, listener);
    renderBrand({ appName: 'Acme' });
    fireEvent.click(screen.getByRole('button', { name: 'Go to home and refresh' }));
    expect(listener).not.toHaveBeenCalled();
    globalThis.removeEventListener(HOME_REFRESH_EVENT, listener);
  });

  it('triggers goHome via the Enter key', () => {
    renderBrand({ appName: 'Acme' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Go to home and refresh' }), {
      key: 'Enter',
    });
    expect(navigateMock).toHaveBeenCalledWith('/');
  });

  it('triggers goHome via the Space key', () => {
    renderBrand({ appName: 'Acme' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Go to home and refresh' }), {
      key: ' ',
    });
    expect(navigateMock).toHaveBeenCalledWith('/');
  });

  it('ignores other keys', () => {
    renderBrand({ appName: 'Acme' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Go to home and refresh' }), {
      key: 'Tab',
    });
    expect(navigateMock).not.toHaveBeenCalled();
  });
});
