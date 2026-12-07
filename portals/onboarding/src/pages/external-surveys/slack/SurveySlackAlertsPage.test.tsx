/** Onboarding › Surveys › Slack Alerts: the page heading and the shared route card, pinned to the Onboarding portal. */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@duncit/slack/mui', async (io) => ({
  ...(await io<typeof import('@duncit/slack/mui')>()),
  SlackAlertRouteCard: ({ portal }: { portal: string }) => <div data-testid="route-card">{portal}</div>,
}));

import SurveySlackAlertsPage from './SurveySlackAlertsPage';

describe('SurveySlackAlertsPage', () => {
  it('heads the page and shows the Onboarding portal’s Slack routes', () => {
    render(<SurveySlackAlertsPage />);
    expect(screen.getByRole('heading', { name: 'Slack alerts' })).toBeInTheDocument();
    expect(screen.getByText('Where this portal posts on Slack, one channel per event.')).toBeInTheDocument();
    expect(screen.getByTestId('route-card')).toHaveTextContent('ONBOARDING');
  });
});
