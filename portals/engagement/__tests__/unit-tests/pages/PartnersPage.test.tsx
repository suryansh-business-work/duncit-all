/**
 * Engagement > Partners: the kind tabs and the inactive switch reach the
 * query, quiet partners are red unless Settings turned that off, ticked rows go
 * to Marketing, and a row opens (and closes) its drawer through the URL.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import PartnersPage from '../../../src/pages/partners/PartnersPage';
import {
  CREATE_ENGAGEMENT_AUDIENCE,
  ENGAGEMENT_PARTNER,
  ENGAGEMENT_SETTINGS,
  REFRESH_ENGAGEMENT_PARTNERS,
} from '../../../src/lib/queries';
import { tableControls } from '../../mocks/table';
import { partner, renderAt, searchNow } from '../../fixtures';

const { notifySuccess, notifyError } = vi.hoisted(() => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess,
  notifyError,
}));

const settingsMock = (highlight_inactive = true): MockedResponse => ({
  request: { query: ENGAGEMENT_SETTINGS },
  result: { data: { engagementSettings: { __typename: 'EngagementSettings', inactive_after_days: 45, highlight_inactive, updated_at: null } } },
});

const QUIET = partner({ id: 'p2', name: 'Quiet Venue', kind: 'VENUE', inactive: true, last_activity_at: null });
const BUSY = partner();

const rows = () => screen.findAllByTestId('table-row');

beforeEach(() => {
  notifySuccess.mockClear();
  notifyError.mockClear();
  tableControls.rows = [BUSY, QUIET];
});

describe('PartnersPage', () => {
  it('lists every partner, and paints the inactive ones red with the window from Settings', async () => {
    renderAt(<PartnersPage />, { mocks: [settingsMock()] });
    expect(await screen.findByText('No activity in the last 45 days. Their rows are red.')).toBeInTheDocument();
    const [busy, quiet] = await rows();
    expect(busy).not.toHaveAttribute('style');
    expect(quiet.getAttribute('style')).toContain('box-shadow');
    expect(quiet).toHaveTextContent('Inactive');
    expect(quiet).toHaveTextContent('Venue');
    expect(busy).not.toHaveTextContent('Inactive');
    expect(tableControls.externalFilters).toEqual([]);
    expect(tableControls.extraVariables).toEqual({ inactive_only: false });
  });

  it('leaves inactive rows unpainted when Settings turned the red off', async () => {
    renderAt(<PartnersPage />, { mocks: [settingsMock(false)] });
    await waitFor(() => expect(screen.getByText('No activity in the last 45 days. Their rows are red.')).toBeInTheDocument());
    const [, quiet] = await rows();
    await waitFor(() => expect(quiet.style.boxShadow).toBe(''));
    expect(quiet).toHaveTextContent('Inactive');
  });

  it('filters by kind from the tab, and keeps the tab in the URL', async () => {
    renderAt(<PartnersPage />, { mocks: [settingsMock()] });
    fireEvent.click(await screen.findByTestId('engagement-kind-tab-CLUB_ADMIN'));
    await waitFor(() => expect(tableControls.externalFilters).toEqual([{ field: 'kind', op: 'eq', value: 'CLUB_ADMIN' }]));
    expect(searchNow(screen.getByTestId).get('kind')).toBe('CLUB_ADMIN');
    fireEvent.click(screen.getByTestId('engagement-kind-tab-ALL'));
    await waitFor(() => expect(tableControls.externalFilters).toEqual([]));
  });

  it('asks only for inactive partners when the switch is on, which the dashboard link turns on', async () => {
    renderAt(<PartnersPage />, { mocks: [settingsMock()], route: '/partners?inactive=1' });
    await rows();
    expect(tableControls.extraVariables).toEqual({ inactive_only: true });
    expect(screen.getByRole('switch')).toBeChecked();
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(tableControls.extraVariables).toEqual({ inactive_only: false }));
    expect(searchNow(screen.getByTestId).has('inactive')).toBe(false);
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(searchNow(screen.getByTestId).get('inactive')).toBe('1'));
  });

  it('refreshes the numbers and reads the list again', async () => {
    renderAt(<PartnersPage />, {
      mocks: [settingsMock(), { request: { query: REFRESH_ENGAGEMENT_PARTNERS }, result: { data: { refreshEngagementPartners: 2 } } }],
    });
    await rows();
    const before = tableControls.fetches;
    fireEvent.click(screen.getByTestId('engagement-refresh'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Numbers refreshed for 2 partners.'));
    expect(tableControls.fetches).toBeGreaterThan(before);
  });

  it('sends the ticked partners to Marketing, then clears the ticks', async () => {
    const create: MockedResponse = {
      request: {
        query: CREATE_ENGAGEMENT_AUDIENCE,
        variables: { input: { name: 'Quiet ones', description: '', partner_ids: ['p1', 'p2'] } },
      },
      result: { data: { createEngagementAudience: { __typename: 'EngagementAudienceResult', list_id: 'l1', name: 'Quiet ones', added: 1, skipped: 1 } } },
    };
    renderAt(<PartnersPage />, { mocks: [settingsMock(), create] });
    await rows();
    expect(screen.queryByTestId('engagement-send-marketing')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('select-all'));
    fireEvent.click(await screen.findByTestId('engagement-send-marketing'));
    expect(screen.getByRole('dialog')).toHaveTextContent('Send 2 partners to Marketing');
    const name = screen.getByTestId('send-audience-name') as HTMLInputElement;
    expect(name.value).toMatch(/^Engagement required · /);
    fireEvent.change(name, { target: { value: 'Quiet ones' } });
    fireEvent.click(screen.getByTestId('send-audience-submit'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('1 people added to the Marketing audience “Quiet ones”. 1 left out.'));
    await waitFor(() => expect(screen.queryByTestId('engagement-send-marketing')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes the Marketing dialog when cancelled, keeping the ticks', async () => {
    renderAt(<PartnersPage />, { mocks: [settingsMock()] });
    await rows();
    fireEvent.click(screen.getByTestId('select-all'));
    fireEvent.click(await screen.findByTestId('engagement-send-marketing'));
    fireEvent.click(screen.getByTestId('send-audience-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('engagement-send-marketing')).toHaveTextContent('Send 2 to Marketing');
  });

  it('opens a row in the drawer through the URL, and closing it drops the partner and its tab', async () => {
    renderAt(<PartnersPage />, {
      mocks: [settingsMock(), { request: { query: ENGAGEMENT_PARTNER, variables: { id: 'p1' } }, result: { data: { engagementPartner: BUSY } } }],
      route: '/partners?detail=calls',
    });
    const [busy] = await rows();
    fireEvent.click(busy.querySelector('[data-testid="row-open"]') as HTMLElement);
    expect(await screen.findByRole('heading', { name: 'Asha Rao' })).toBeInTheDocument();
    expect(searchNow(screen.getByTestId).get('partner')).toBe('p1');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(searchNow(screen.getByTestId).has('partner')).toBe(false));
    expect(searchNow(screen.getByTestId).has('detail')).toBe(false);
  });
});
