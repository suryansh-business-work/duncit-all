import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import OnboardingApiPage from '../../src/pages/onboarding-api/OnboardingApiPage';

// The workspace is @duncit/onboarding-integrations' own (tested there): here,
// only which tabs the Developers portal opens and the copy it titles them with.
vi.mock('@duncit/onboarding-integrations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/onboarding-integrations')>()),
  OnboardingIntegrationsWorkspace: ({ title, subtitle, tabs, idPrefix }: { title: string; subtitle: string; tabs: string[]; idPrefix: string }) => (
    <output data-testid="workspace">{`${title}|${subtitle}|${tabs.join(',')}|${idPrefix}`}</output>
  ),
}));

describe('OnboardingApiPage', () => {
  it('opens docs, Test API, credentials, hooks and health, but leaves event channels to the Onboarding portal', () => {
    render(<OnboardingApiPage />);
    expect(screen.getByTestId('workspace')).toHaveTextContent(
      /^Onboarding API\|Documentation, Test API, partner credentials.+\|api,integrations,hooks,health\|developers-onboarding$/,
    );
  });
});
