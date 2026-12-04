import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { columnValue, searchRows } from '../mocks/table-stub';
import WaAccountsPanel from '../../src/pages/whatsapp-page/wa-hub/accounts';
import { WA_ACCOUNTS } from '../../src/pages/whatsapp-page/wa-hub/queries';

vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../mocks/table-stub')).StubTable }));

const LINKED = { __typename: 'WaConnection', id: 'default', status: 'CONNECTED', phone: '919800000001', name: 'Duncit Lucknow', is_linked: true, last_error: null, connected_at: '2026-12-01T06:00:00.000Z' };
const FREE = { __typename: 'WaConnection', id: 'b2', status: 'SOMETHING_NEW', phone: null, name: null, is_linked: false, last_error: 'auth timeout', connected_at: null };

describe('the linked numbers', () => {
  it('lists each number, its state in words, and checks again with the gateway when asked', async () => {
    const refreshed = vi.fn(() => ({ data: { waAccounts: [LINKED] } }));
    const mocks: MockedResponse[] = [
      { request: { query: WA_ACCOUNTS, variables: (vars) => !vars?.refresh }, result: { data: { waAccounts: [LINKED, FREE] } } },
      { request: { query: WA_ACCOUNTS, variables: (vars) => vars?.refresh === true }, result: refreshed },
    ];
    renderWithProviders(<WaAccountsPanel />, { mocks });
    await screen.findByTestId('row-default');
    expect(columnValue('phone', FREE)).toBe('Not linked');
    expect(columnValue('status', LINKED)).toBe('Connected');
    expect(columnValue('status', FREE)).toBe('SOMETHING_NEW');
    expect(columnValue('connected_at', FREE)).toBe('');
    expect(String(columnValue('connected_at', LINKED))).toMatch(/2026/);
    await expect(searchRows('lucknow')).resolves.toMatchObject({ total: 1 });
    await expect(searchRows('919800000001')).resolves.toMatchObject({ total: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(refreshed).toHaveBeenCalled());
  });

  it('says why the numbers could not be read', async () => {
    renderWithProviders(<WaAccountsPanel />, { mocks: [{ request: { query: WA_ACCOUNTS, variables: () => true }, result: { errors: [new GraphQLError('Access Denied')] } }] });
    expect(await screen.findByText('Access Denied')).toBeInTheDocument();
  });
});
