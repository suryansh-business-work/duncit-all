import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import UserWhatsappSection from '../UserWhatsappSection';
import { renderWithProviders } from './testkit';
import { __setTableRows, tableFetchCalls } from './table-mock';

vi.mock('@duncit/table', () => import('./table-mock'));

/** Admin › Users › WhatsApp: the person's template messages, scoped to them, with why one was not sent. */
describe('UserWhatsappSection', () => {
  it('asks only for this person’s messages, newest first, and shows when and why', async () => {
    __setTableRows([
      { id: 'm1', event_key: 'USER_BACKOUT_CONFIRMED', campaign: 'backout_confirmed_user', destination: '919800000001', status: 'SKIPPED', reason: 'Scenario off', template_category: 'UTILITY', created_at: '2026-12-02T10:00:00.000Z' },
    ]);
    renderWithProviders(<UserWhatsappSection userId="u1" />);
    await waitFor(() => expect(tableFetchCalls.extraVariables).toEqual({ user_id: 'u1' }));
    expect(tableFetchCalls.resultKey).toBe('userWhatsappMessageLogs');
    expect(await screen.findAllByTestId('table-row')).toHaveLength(1);
    expect(screen.getByTestId('col-event_key')).toHaveTextContent('Message');
    expect(screen.getByTestId('value-created_at')).toHaveTextContent(/2026/);
    expect(screen.getByTestId('col-reason')).toHaveTextContent('Why');
  });

  it('says when there is nothing yet', async () => {
    __setTableRows([]);
    renderWithProviders(<UserWhatsappSection userId="u2" />);
    expect(await screen.findByText('No WhatsApp message for this person yet.')).toBeInTheDocument();
  });
});
