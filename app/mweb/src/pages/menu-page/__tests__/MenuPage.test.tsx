import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MenuPage from '../MenuPage';

const navigateMock = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useNavigate: () => navigateMock };
});
vi.mock('@duncit/user-context', () => ({ useUserData: () => ({ logout: vi.fn() }) }));
vi.mock('../../../user-info/useUserInfo', () => ({
  useUserInfo: () => ({ me: null, policies: [], loading: false }),
}));
vi.mock('../../../components/app-header/profile-drawer/MenuPanel', () => ({
  default: ({ onClose }: { onClose: () => void }) => (
    <button type="button" onClick={onClose}>
      close
    </button>
  ),
}));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/menu']}>
      <div id="main-scroll">
        <MenuPage />
      </div>
    </MemoryRouter>,
  );

const swipe = (from: number, to: number) => {
  const button = screen.getByRole('button', { name: 'close' });
  fireEvent.touchStart(button, { touches: [{ clientX: from, clientY: 300 }] });
  fireEvent.touchEnd(button, { changedTouches: [{ clientX: to, clientY: 300 }] });
};

afterEach(() => {
  navigateMock.mockReset();
  globalThis.history.replaceState(null, '');
});

describe('MenuPage', () => {
  it('lands on Home when there is nothing to go back to', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(navigateMock).toHaveBeenCalledWith('/', { replace: true });
  });

  it('goes back to the page it was opened from on a swipe either way', () => {
    globalThis.history.replaceState({ idx: 2 }, '');
    renderPage();
    swipe(320, 100);
    swipe(100, 320);
    expect(navigateMock.mock.calls).toEqual([[-1], [-1]]);
  });
});
