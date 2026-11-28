import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import App from '../../src/App';
import { setToken, clearToken } from '../../src/lib/session';
import { renderWithProviders } from '../testkit';

vi.mock('../../src/components/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div data-testid="shell">{children}</div>,
}));
vi.mock('../../src/pages/DashboardPage', () => ({ default: () => <div>DASHBOARD PAGE</div> }));
vi.mock('../../src/pages/LoginPage', () => ({ default: () => <div>LOGIN PAGE</div> }));
vi.mock('../../src/pages/payslips', () => ({ default: () => <div>PAYSLIPS PAGE</div>, PayslipDetailPage: () => <div>PAYSLIP DETAIL PAGE</div> }));
vi.mock('../../src/pages/leave', () => ({ default: () => <div>LEAVE PAGE</div> }));
vi.mock('../../src/pages/calendar', () => ({ default: () => <div>CALENDAR PAGE</div> }));
vi.mock('../../src/pages/bank-account', () => ({ default: () => <div>BANK ACCOUNT PAGE</div> }));
vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/shell')>()),
  ProfilePage: () => <div>PROFILE PAGE</div>,
}));

afterEach(() => {
  clearToken();
});

describe('App routing', () => {
  it('redirects unauthenticated visitors to the login page', () => {
    renderWithProviders(<App />, { initialEntries: ['/'] });
    expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
    expect(screen.queryByTestId('shell')).not.toBeInTheDocument();
  });

  it('renders the dashboard inside the shell when authenticated', () => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: ['/'] });
    expect(screen.getByTestId('shell')).toBeInTheDocument();
    expect(screen.getByText('DASHBOARD PAGE')).toBeInTheDocument();
  });

  it('renders the shared profile page inside the shell behind auth', () => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: ['/profile'] });
    expect(screen.getByTestId('shell')).toContainElement(screen.getByText('PROFILE PAGE'));
  });

  it('shows the login route directly without auth', () => {
    renderWithProviders(<App />, { initialEntries: ['/login'] });
    expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
  });

  it.each([
    ['/payslips', 'PAYSLIPS PAGE'],
    ['/payslips/ps-11', 'PAYSLIP DETAIL PAGE'],
    ['/leave', 'LEAVE PAGE'],
    // Leave notifications to a manager link here, so it must open the leave page too.
    ['/leave/team', 'LEAVE PAGE'],
    ['/calendar', 'CALENDAR PAGE'],
    ['/bank-account', 'BANK ACCOUNT PAGE'],
  ])('renders %s inside the shell behind auth', (path, page) => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: [path] });
    expect(screen.getByTestId('shell')).toContainElement(screen.getByText(page));
  });

  it('redirects unknown routes to the dashboard', () => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: ['/nowhere'] });
    expect(screen.getByText('DASHBOARD PAGE')).toBeInTheDocument();
  });
});
