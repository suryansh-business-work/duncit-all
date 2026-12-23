import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../testkit';

// Each tab has its own spec; here every panel is a marker, so only the page's tab wiring is under test.
vi.mock('../../src/pages/email-warmup/DashboardTab', () => ({ default: () => <p>dashboard-panel</p> }));
vi.mock('../../src/pages/email-warmup/MailboxesTab', () => ({ default: () => <p>mailboxes-panel</p> }));
vi.mock('../../src/pages/email-warmup/LogsTab', () => ({ default: () => <p>logs-panel</p> }));
vi.mock('../../src/pages/email-warmup/DomainsTab', () => ({ default: () => <p>domains-panel</p> }));
vi.mock('../../src/pages/email-warmup/settings', () => ({ default: () => <p>settings-panel</p> }));

import EmailWarmupPage from '../../src/pages/email-warmup';

const mount = (url = '/emails/warm-up') => renderWithProviders(<EmailWarmupPage />, { initialEntries: [url] });

describe('Email Warm-up page', () => {
  it('opens on the dashboard with its five sections', () => {
    mount();
    expect(screen.getByRole('heading', { name: 'Email Warm-up' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Dashboard', 'Mailboxes', 'Logs', 'Domain health', 'Settings']);
    expect(screen.getByText('dashboard-panel')).toBeInTheDocument();
  });

  it('opens the section the link names, as Google’s return to Mailboxes does', () => {
    mount('/emails/warm-up?selectedtab=mailboxes&connected=asha@duncit.test');
    expect(screen.getByText('mailboxes-panel')).toBeInTheDocument();
    expect(screen.queryByText('dashboard-panel')).not.toBeInTheDocument();
  });

  it('falls back to the dashboard for a section it does not have', () => {
    mount('/emails/warm-up?selectedtab=billing');
    expect(screen.getByText('dashboard-panel')).toBeInTheDocument();
  });

  it('switches section when a tab is picked', () => {
    mount();
    fireEvent.click(screen.getByRole('tab', { name: 'Logs' }));
    expect(screen.getByText('logs-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Domain health' }));
    expect(screen.getByText('domains-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));
    expect(screen.getByText('settings-panel')).toBeInTheDocument();
  });
});
