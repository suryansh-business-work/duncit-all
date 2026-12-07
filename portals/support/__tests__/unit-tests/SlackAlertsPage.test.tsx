import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import SlackAlertsPage from '../../src/pages/slack-alerts/SlackAlertsPage';
import { renderWithProviders } from '../testkit';
import { makeProblemSlack, problemSlackMock } from '../mocks';

/**
 * Support › Slack alerts: every Support queue gets its own channel picker, so a
 * team can send SOS alerts to one channel and FAQ submissions to another.
 */
describe('SlackAlertsPage (Support)', () => {
  it('offers a channel for each of the six Support queues', async () => {
    renderWithProviders(<SlackAlertsPage />, { mocks: [problemSlackMock(makeProblemSlack())] });

    expect(screen.getByRole('heading', { name: 'Slack alerts', level: 1 })).toBeInTheDocument();
    for (const queue of ['SOS Alerts', 'Callback Requests', 'Tickets', 'Chat with Us', 'FAQ Submissions', 'Reported Problems']) {
      expect(await screen.findByText(queue)).toBeInTheDocument();
    }
    expect(screen.getAllByRole('combobox', { name: 'Slack channel' })).toHaveLength(6);
    // Reported Problems already has a channel saved; the rest start off.
    expect(screen.getAllByRole('combobox', { name: 'Slack channel' })[5]).toHaveTextContent('#support-alerts');
    expect(screen.getAllByRole('combobox', { name: 'Slack channel' })[0]).toHaveTextContent('Off (not posted)');
  });
});
