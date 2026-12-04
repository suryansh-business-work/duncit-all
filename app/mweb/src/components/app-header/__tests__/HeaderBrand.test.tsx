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

function renderBrand(props: { tagline?: string | null } = {}) {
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
  it("shows the tagline as Home's large headline, with no logo, named by its own words", () => {
    renderBrand({ tagline: '  It All Starts Here!  ' });
    const headline = screen.getByRole('button', { name: 'It All Starts Here!' });
    expect(headline).toBe(screen.getByTestId('header-brand-tagline'));
    // A real button (Enter and Space work natively) inside the page's one h1.
    expect(headline.tagName).toBe('BUTTON');
    expect(screen.getByRole('heading', { level: 1 })).toContainElement(headline);
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('draws nothing when Branding has no tagline', () => {
    const { container } = renderBrand({ tagline: '   ' });
    expect(container).toBeEmptyDOMElement();
  });

  it('navigates home and scrolls to top on click', () => {
    const scrollSpy = vi.fn();
    const el = document.createElement('div');
    el.id = 'main-scroll';
    (el as unknown as { scrollTo: typeof scrollSpy }).scrollTo = scrollSpy;
    document.body.appendChild(el);

    renderBrand({ tagline: 'It All Starts Here!' });
    fireEvent.click(screen.getByRole('button', { name: 'It All Starts Here!' }));

    expect(navigateMock).toHaveBeenCalledWith('/');
    expect(scrollSpy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'smooth' });
    document.body.removeChild(el);
  });

  it('falls back to window.scrollTo when there is no main-scroll element', () => {
    const scrollSpy = vi.spyOn(globalThis, 'scrollTo').mockImplementation(() => {});
    renderBrand({ tagline: 'It All Starts Here!' });
    fireEvent.click(screen.getByRole('button', { name: 'It All Starts Here!' }));
    expect(scrollSpy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'smooth' });
  });

  it('dispatches the home-refresh event when already on the home path', () => {
    window.history.pushState({}, '', '/');
    const listener = vi.fn();
    globalThis.addEventListener(HOME_REFRESH_EVENT, listener);
    renderBrand({ tagline: 'It All Starts Here!' });
    fireEvent.click(screen.getByRole('button', { name: 'It All Starts Here!' }));
    expect(listener).toHaveBeenCalled();
    globalThis.removeEventListener(HOME_REFRESH_EVENT, listener);
  });

  it('does not dispatch the home-refresh event when not on the home path', () => {
    window.history.pushState({}, '', '/clubs');
    const listener = vi.fn();
    globalThis.addEventListener(HOME_REFRESH_EVENT, listener);
    renderBrand({ tagline: 'It All Starts Here!' });
    fireEvent.click(screen.getByRole('button', { name: 'It All Starts Here!' }));
    expect(listener).not.toHaveBeenCalled();
    globalThis.removeEventListener(HOME_REFRESH_EVENT, listener);
  });
});
