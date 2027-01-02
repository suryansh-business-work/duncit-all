import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { motion } from '@duncit/auth-tokens';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { StudioAccount, StudioMore } from '../StudioRows';

let fullName: string | null = 'Asha Verma';
let flags: { key: string; enabled: boolean }[] | undefined;
const logout = vi.fn();
vi.mock('../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: fullName ? { full_name: fullName } : undefined }) }));
vi.mock('../../hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => flags }));
vi.mock('@duncit/user-context', () => ({ useUserData: () => ({ logout }) }));

function Where() {
  const { pathname, search } = useLocation();
  return <span data-testid="where">{`${pathname}${search}`}</span>;
}

const show = (ui: React.ReactElement) =>
  render(
    <MemoryRouter initialEntries={['/start']}>
      {ui}
      <Where />
    </MemoryRouter>,
  );

beforeEach(() => {
  fullName = 'Asha Verma';
  flags = undefined;
  logout.mockReset();
});

describe('a studio’s Account tab', () => {
  it.each([
    ['Profile settings', '/account'],
    ['Verification', '/verification'],
    ['Help & support', '/support'],
  ])('opens %s', (label, path) => {
    show(<StudioAccount />);
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(screen.getByTestId('where')).toHaveTextContent(path);
  });

  it('opens the wallet the payouts go to', () => {
    show(<StudioAccount />);
    fireEvent.click(screen.getByTestId('studio-account-wallet'));
    expect(screen.getByTestId('where')).toHaveTextContent('/host/wallet');
  });

  it('names who is signed in and the version, and signs out', () => {
    show(<StudioAccount />);
    expect(screen.getByTestId('studio-account-name')).toHaveTextContent('Asha Verma');
    expect(screen.getByTestId('studio-account-version')).toHaveTextContent(`Version ${__APP_VERSION__}`);
    expect(within(screen.getByRole('button', { name: 'Sign out' })).getByTestId('LogoutIcon')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('leaves the name out until the account is in', () => {
    fullName = null;
    show(<StudioAccount />);
    expect(screen.queryByTestId('studio-account-name')).not.toBeInTheDocument();
  });
});

describe('the rows’ entrance', () => {
  it.each([
    ['Account', <StudioAccount key="a" />],
    ['More', <StudioMore key="m" />],
  ])('rises the %s rows in turn, and holds still for less motion', (_name, ui) => {
    show(ui);
    const css = Array.from(document.querySelectorAll('style'), (node) => node.textContent).join('');
    expect(css).toMatch(new RegExp(`nth-child\\(2\\)\\{[^}]*animation-delay:${motion.stagger}ms`));
    expect(css).toContain('prefers-reduced-motion');
  });
});

describe('Venue Smart’s More tab', () => {
  it('lists only the switched-on settings, then the plan, the options and the account', () => {
    flags = [{ key: VENUE_SMART_FLAGS.REPORTS, enabled: true }];
    show(<StudioMore />);
    expect(screen.getByTestId('venue-smart-more-insights')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-smart-more-devices')).not.toBeInTheDocument();
    expect(screen.queryByTestId('venue-smart-more-cameras')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('venue-smart-more-insights'));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/smart/insights');
  });

  it('opens every row at a page of its own once everything is on', () => {
    flags = Object.values(VENUE_SMART_FLAGS).map((key) => ({ key, enabled: true }));
    show(<StudioMore />);
    const opened = screen.getAllByRole('button').map((row) => {
      fireEvent.click(row);
      return screen.getByTestId('where').textContent;
    });
    expect(new Set(opened).size).toBe(opened.length);
    expect(opened).toContain('/venues/options?view=studio');
    expect(opened).toContain('/venues/options?view=account');
    // None falls back to the dashboard: every target is in the shared catalogue.
    expect(opened).not.toContain('/venues/options');
  });
});
