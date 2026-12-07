import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { SLACK_ALERT_SETTINGS } from '@duncit/slack/mui';
import { SlackAlertsPage } from '../../src/pages/finance';
import { renderWithProviders } from '../testkit';
import { resetUserContext, userContextControls } from './mocks/user-context';

/**
 * Finance › Settings › Slack alerts. A Finance Manager picks where each money
 * event is posted; a Finance reader sees the same page but cannot change it,
 * which is what the server enforces too.
 */
const settingsMock: MockedResponse = {
  request: { query: SLACK_ALERT_SETTINGS, variables: { portal: 'FINANCE' } },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: {
    data: {
      slackAlertSettings: {
        __typename: 'SlackAlertSettings',
        portal: 'FINANCE',
        slack_configured: true,
        error: '',
        channels: [{ __typename: 'SlackChannel', id: 'C0FINANCE1', name: 'finance-desk', is_private: true, is_member: true }],
        routes: [
          {
            __typename: 'SlackAlertRoute',
            event: 'FINANCE_WITHDRAWAL_REQUESTED',
            channel_id: 'C0FINANCE1',
            channel_name: 'finance-desk',
            updated_at: null,
          },
        ],
      },
    },
  },
};

afterEach(resetUserContext);

describe('Finance Slack alerts page', () => {
  it('lets a Finance Manager pick a channel for each of the thirteen money events', async () => {
    userContextControls.user = { roles: ['FINANCE_MANAGER'] };
    renderWithProviders(<SlackAlertsPage />, { mocks: [settingsMock] });

    expect(await screen.findByText('Withdrawal requested')).toBeInTheDocument();
    expect(screen.getByText('Refund refused')).toBeInTheDocument();
    expect(screen.getByText('Expense claim')).toBeInTheDocument();
    const pickers = screen.getAllByRole('combobox', { name: 'Slack channel' });
    expect(pickers).toHaveLength(13);
    expect(pickers[0]).toHaveTextContent('#finance-desk');
    expect(pickers[0]).not.toHaveAttribute('aria-disabled');
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.queryByText(/Only a manager can change them/)).not.toBeInTheDocument();
  });

  it('shows a Finance reader where alerts go, without letting them change it', async () => {
    userContextControls.user = { roles: ['FINANCE_USER'] };
    renderWithProviders(<SlackAlertsPage />, { mocks: [settingsMock] });

    expect(await screen.findByText(/Only a manager can change them/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('combobox', { name: 'Slack channel' })[0]).toHaveAttribute('aria-disabled', 'true');
  });

  it('treats a signed-out view as read-only rather than crashing', async () => {
    userContextControls.user = null;
    renderWithProviders(<SlackAlertsPage />, { mocks: [settingsMock] });

    expect(await screen.findByText(/Only a manager can change them/)).toBeInTheDocument();
  });
});
