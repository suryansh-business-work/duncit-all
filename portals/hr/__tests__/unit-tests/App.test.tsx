import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import App from '../../src/App';
import { setToken, clearToken } from '../../src/lib/session';
import { renderWithProviders } from '../testkit';

vi.mock('../../src/components/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div data-testid="shell">{children}</div>,
}));
vi.mock('../../src/pages/LoginPage', () => ({ default: () => <div>LOGIN PAGE</div> }));
vi.mock('../../src/pages/DashboardPage', () => ({ default: () => <div>DASHBOARD PAGE</div> }));
vi.mock('../../src/pages/team-structure', () => ({ default: () => <div>TEAMS LIST PAGE</div> }));
vi.mock('../../src/pages/team-structure/TeamPage', () => ({ default: () => <div>TEAM CHART PAGE</div> }));
vi.mock('../../src/pages/team-structure/PublicTeamPage', () => ({ default: () => <div>PUBLIC TEAM PAGE</div> }));
vi.mock('../../src/pages/employees/list/EmployeesPage', () => ({ default: () => <div>EMPLOYEES PAGE</div> }));
vi.mock('../../src/pages/employees/hire/HireEmployeePage', () => ({ default: () => <div>HIRE PAGE</div> }));
vi.mock('../../src/pages/employees/profile/EmployeeProfilePage', async () => {
  const { useParams } = await import('react-router');
  return { default: () => <div>PROFILE OF {useParams().id}</div> };
});
vi.mock('../../src/pages/settings/HrSettingsPage', () => ({ default: () => <div>HR SETTINGS PAGE</div> }));
vi.mock('../../src/pages/payroll/PayrollPage', () => ({ default: () => <div>PAYROLL PAGE</div> }));
vi.mock('../../src/pages/payroll/run/PayrollRunPage', async () => {
  const { useParams } = await import('react-router');
  return { default: () => <div>PAYROLL RUN {useParams().runId}</div> };
});
vi.mock('../../src/pages/leave/LeavePage', () => ({ default: () => <div>LEAVE PAGE</div> }));
vi.mock('../../src/pages/bank-requests/BankRequestsPage', () => ({ default: () => <div>BANK CHANGES PAGE</div> }));
vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/shell')>()),
  ProfilePage: () => <div>PROFILE PAGE</div>,
}));

afterEach(() => clearToken());

describe('App routing', () => {
  it('redirects unauthenticated visitors to the login page', () => {
    renderWithProviders(<App />, { initialEntries: ['/'] });
    expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
  });

  it('renders the dashboard inside the shell when authenticated', () => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: ['/'] });
    expect(screen.getByTestId('shell')).toBeInTheDocument();
    expect(screen.getByText('DASHBOARD PAGE')).toBeInTheDocument();
  });

  it('renders the shared profile page behind auth', () => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: ['/profile'] });
    expect(screen.getByText('PROFILE PAGE')).toBeInTheDocument();
  });

  it('shows the login route directly without auth', () => {
    renderWithProviders(<App />, { initialEntries: ['/login'] });
    expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
  });

  it('keeps the teams list and a team’s chart behind sign-in', () => {
    renderWithProviders(<App />, { initialEntries: ['/team-structure'] });
    expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
    cleanup();
    renderWithProviders(<App />, { initialEntries: ['/team-structure/abc'] });
    expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
  });

  it('shows the teams list and a team’s chart inside the shell when authenticated', () => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: ['/team-structure'] });
    expect(screen.getByTestId('shell')).toHaveTextContent('TEAMS LIST PAGE');
    cleanup();
    renderWithProviders(<App />, { initialEntries: ['/team-structure/abc'] });
    expect(screen.getByTestId('shell')).toHaveTextContent('TEAM CHART PAGE');
  });

  it('serves a share link to anyone, with no sign-in and no portal chrome', () => {
    renderWithProviders(<App />, { initialEntries: ['/shared/some-token'] });
    expect(screen.getByText('PUBLIC TEAM PAGE')).toBeInTheDocument();
    expect(screen.queryByTestId('shell')).not.toBeInTheDocument();
    expect(screen.queryByText('LOGIN PAGE')).not.toBeInTheDocument();
  });

  it('keeps the employee, payroll, leave and bank-change pages and settings behind sign-in', () => {
    for (const path of ['/employees', '/employees/new', '/employees/abc', '/payroll', '/payroll/run1', '/leave', '/bank-requests', '/settings']) {
      renderWithProviders(<App />, { initialEntries: [path] });
      expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
      cleanup();
    }
  });

  it('routes the directory, hire, profile and settings pages inside the shell', () => {
    setToken('tok');
    const pages: [string, string][] = [
      ['/employees', 'EMPLOYEES PAGE'],
      ['/employees/new', 'HIRE PAGE'],
      ['/employees/abc', 'PROFILE OF abc'],
      ['/payroll', 'PAYROLL PAGE'],
      ['/payroll/run1', 'PAYROLL RUN run1'],
      ['/leave', 'LEAVE PAGE'],
      ['/bank-requests', 'BANK CHANGES PAGE'],
      ['/settings', 'HR SETTINGS PAGE'],
    ];
    for (const [path, text] of pages) {
      renderWithProviders(<App />, { initialEntries: [path] });
      expect(screen.getByTestId('shell')).toHaveTextContent(text);
      cleanup();
    }
  });

  it('redirects unknown routes to the dashboard', () => {
    setToken('tok');
    renderWithProviders(<App />, { initialEntries: ['/nope'] });
    expect(screen.getByText('DASHBOARD PAGE')).toBeInTheDocument();
  });
});
