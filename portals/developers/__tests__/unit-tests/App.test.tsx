import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { JSX, ReactNode } from 'react';

vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/shell')>()),
  ProfilePage: () => <div>profile-page</div>,
  // Identity auth wrapper that still exercises App's `wrap` slot.
  createAuthed:
    ({ wrap }: { wrap: (el: JSX.Element) => JSX.Element }) =>
    (el: JSX.Element) =>
      wrap(el),
}));

vi.mock('../../src/components/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div data-testid="shell">{children}</div>,
}));
vi.mock('../../src/pages/DashboardPage', () => ({ default: () => <div>dashboard-page</div> }));
vi.mock('../../src/pages/LoginPage', () => ({ default: () => <div>login-page</div> }));
vi.mock('../../src/pages/api-keys/ApiKeysPage', () => ({ default: () => <div>api-keys-page</div> }));
vi.mock('../../src/pages/api-docs/ApiDocsPage', () => ({ default: () => <div>api-docs-page</div> }));
vi.mock('../../src/pages/onboarding-api/OnboardingApiPage', () => ({ default: () => <div>onboarding-api-page</div> }));
vi.mock('@duncit/onboarding-integrations', () => ({
  IntegrationLogsPage: ({ tableId }: { tableId: string }) => <div>{`logs-page:${tableId}`}</div>,
}));

import App from '../../src/App';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

describe('App routing', () => {
  it('renders the dashboard (in the shell) at /', () => {
    renderAt('/');
    expect(screen.getByText('dashboard-page')).toBeInTheDocument();
    expect(screen.getByTestId('shell')).toBeInTheDocument();
  });

  it('renders API keys at /keys', () => {
    renderAt('/keys');
    expect(screen.getByText('api-keys-page')).toBeInTheDocument();
    expect(screen.getByTestId('shell')).toBeInTheDocument();
  });

  it('renders API docs at /docs', () => {
    renderAt('/docs');
    expect(screen.getByText('api-docs-page')).toBeInTheDocument();
  });

  it('renders the Onboarding API workspace at /onboarding-api', () => {
    renderAt('/onboarding-api');
    expect(screen.getByText('onboarding-api-page')).toBeInTheDocument();
    expect(screen.getByTestId('shell')).toBeInTheDocument();
  });

  it('renders the shared integration logs page under its own table id at /onboarding-api/logs', () => {
    renderAt('/onboarding-api/logs');
    expect(screen.getByText('logs-page:developers-onboarding-logs')).toBeInTheDocument();
  });

  it('renders the profile page at /profile', () => {
    renderAt('/profile');
    expect(screen.getByText('profile-page')).toBeInTheDocument();
  });

  it('renders login without the shell chrome at /login', () => {
    renderAt('/login');
    expect(screen.getByText('login-page')).toBeInTheDocument();
    expect(screen.queryByTestId('shell')).not.toBeInTheDocument();
  });

  it('redirects any unknown path back to /', () => {
    renderAt('/nope/unknown');
    expect(screen.getByText('dashboard-page')).toBeInTheDocument();
  });
});
