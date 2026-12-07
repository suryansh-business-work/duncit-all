import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import IntegrationsPage from './IntegrationsPage';

// The workspace is @duncit/onboarding-integrations' own (tested there): here,
// only that the page mounts it with every tab and its own copy.
vi.mock('@duncit/onboarding-integrations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/onboarding-integrations')>()),
  OnboardingIntegrationsWorkspace: ({ title, subtitle, tabs }: { title: string; subtitle: string; tabs?: string[] }) => (
    <output data-testid="workspace">{`${title}|${subtitle}|${tabs ? tabs.join(',') : 'all'}`}</output>
  ),
}));

describe('IntegrationsPage', () => {
  it('mounts every tab, event channels included, under the APIs & Integrations title', () => {
    render(<IntegrationsPage />);
    expect(screen.getByTestId('workspace')).toHaveTextContent(/^APIs & Integrations\|One onboarding engine .+\|all$/);
  });
});
