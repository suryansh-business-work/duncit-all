import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';

vi.mock('@apollo/client', () => ({
  gql: (s: TemplateStringsArray) => s,
}));
vi.mock('@apollo/client/react', () => ({
  useQuery: vi.fn(),
}));
vi.mock('@duncit/utils', () => ({ parseApiError: (e: { message?: string }) => `ERR:${e?.message ?? ''}` }));

// The draggable grid belongs to @duncit/dashboard (its own suite). Here it is a
// plain list, so the widgets THIS page builds are what is under test — and the
// grid's own save/reset mutations never run.
vi.mock('@duncit/dashboard', () => ({
  DuncitDashboard: ({ header, widgets }: { header?: ReactNode; widgets: readonly { id: string; content: ReactNode }[] }) => (
    <div>
      {header}
      {widgets.map((widget) => (
        <div key={widget.id}>{widget.content}</div>
      ))}
    </div>
  ),
}));

import { useQuery } from '@apollo/client/react';
import { WelcomeDashboard } from '../src/dashboard/WelcomeDashboard';

const mockQuery = vi.mocked(useQuery);
const set = (v: unknown) => mockQuery.mockReturnValue(v as never);

describe('WelcomeDashboard', () => {
  beforeEach(() => mockQuery.mockReset());

  it('shows a spinner while loading with no cached user', () => {
    set({ data: undefined, loading: true, error: undefined });
    render(<WelcomeDashboard dashboardId="hr.overview" name="HR" />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('renders an error alert', () => {
    set({ data: undefined, loading: false, error: { message: 'boom' } });
    render(<WelcomeDashboard dashboardId="hr.overview" name="HR" />);
    expect(screen.getByText('ERR:boom')).toBeInTheDocument();
  });

  it('opens on its panels: the body, the account and the modules, with no greeting and no roles', () => {
    set({
      data: { me: { first_name: 'Ada', roles: ['ADMIN', 'HR_MANAGER'] } },
      loading: false,
      error: undefined,
    });
    render(
      <WelcomeDashboard dashboardId="hr.overview" name="HR" modules={[{ title: 'Payroll', description: 'Pay', icon: 'payments' }]}>
        <div>custom-body</div>
      </WelcomeDashboard>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'HR dashboard' })).toBeInTheDocument();
    expect(screen.queryByText(/Welcome back/)).not.toBeInTheDocument();
    expect(screen.queryByText('HR MANAGER')).not.toBeInTheDocument();
    expect(screen.getByText('custom-body')).toBeInTheDocument();
    expect(screen.getByText('HR modules')).toBeInTheDocument();
    expect(screen.getByText('Payroll')).toBeInTheDocument();
  });

  it('translates a module carrying keys instead of literal copy', () => {
    set({
      data: { me: { first_name: 'Ada', roles: ['ADMIN'] } },
      loading: false,
      error: undefined,
    });
    render(
      <WelcomeDashboard
        dashboardId="hr.overview"
        name="HR"
        modules={[
          {
            title: 'literal title',
            titleKey: 'hr.welcome.payrollTitle',
            description: 'literal description',
            descriptionKey: 'hr.welcome.payrollDescription',
            icon: 'payments',
          },
        ]}
      />,
    );
    expect(screen.queryByText('literal title')).not.toBeInTheDocument();
    expect(screen.queryByText('literal description')).not.toBeInTheDocument();
    expect(screen.getByText('hr.welcome.payrollTitle')).toBeInTheDocument();
  });

  it('shows the account without a modules section when the console has none', () => {
    set({ data: { me: { full_name: 'Grace Hopper' } }, loading: false, error: undefined });
    render(<WelcomeDashboard dashboardId="hr.overview" name="HR" />);
    expect(screen.getByTestId('account-summary-card')).toHaveTextContent('Grace Hopper');
    expect(screen.queryByText('HR modules')).not.toBeInTheDocument();
  });

  it('renders even while re-validating a cached user', () => {
    set({ data: { me: {} }, loading: true, error: undefined });
    render(<WelcomeDashboard dashboardId="hr.overview" name="HR" />);
    expect(screen.getByTestId('account-summary-card')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
