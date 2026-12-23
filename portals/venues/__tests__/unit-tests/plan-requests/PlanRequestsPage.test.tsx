// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The Plan requests page composes the requests table and the shared Slack
 * route card, each with its own specs; here they are stand-ins, and what is
 * checked is the page's own job: the counts, refreshing them after a change,
 * and the two tabs kept in the address.
 */
const mocks = vi.hoisted(() => ({
  summary: { data: undefined as unknown, refetch: vi.fn() },
  changed: null as null | (() => void),
  logError: vi.fn(),
}));

vi.mock('@apollo/client/react', () => ({ useQuery: () => mocks.summary }));
vi.mock('@duncit/logs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/logs')>()),
  logs: { portal: { venues: { error: mocks.logError } } },
}));
vi.mock('@duncit/slack/mui', () => ({
  SlackAlertRouteCard: ({ portal }: { portal: string }) => <div data-testid="slack-route-card" data-portal={portal} />,
}));
vi.mock('../../../src/pages/plan-requests/PlanRequestsTable', () => ({
  default: ({ onChanged }: { onChanged: () => void }) => {
    mocks.changed = onChanged;
    return <div data-testid="plan-requests-table" />;
  },
}));

import PlanRequestsPage from '../../../src/pages/plan-requests';

const SUMMARY = {
  total: 5,
  by_status: [
    { status: 'NEW', count: 3 },
    { status: 'CONTACTED', count: 1 },
    { status: 'CONVERTED', count: 1 },
  ],
};

function Address() {
  const { search } = useLocation();
  return <output data-testid="address">{search}</output>;
}

function renderAt(entry = '/plan-requests') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <PlanRequestsPage />
      <Address />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.summary = { data: { venuePlanRequestSummary: SUMMARY }, refetch: vi.fn().mockResolvedValue({}) };
  mocks.changed = null;
});
afterEach(cleanup);

describe('PlanRequestsPage', () => {
  it('opens on the requests, with the page named for them', () => {
    renderAt();
    expect(screen.getByRole('heading', { level: 1, name: 'Plan requests' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Requests', selected: true })).toBeTruthy();
    expect(screen.getByTestId('plan-requests-table')).toBeTruthy();
    expect(screen.queryByTestId('slack-route-card')).toBeNull();
  });

  it('counts every request and each status, a status with none as zero', () => {
    renderAt();
    expect(screen.getByText('All requests: 5')).toBeTruthy();
    expect(screen.getByText('New: 3')).toBeTruthy();
    expect(screen.getByText('Contacted: 1')).toBeTruthy();
    expect(screen.getByText('Bought a plan: 1')).toBeTruthy();
    expect(screen.getByText('Not interested: 0')).toBeTruthy();
  });

  it('shows zeros before the counts arrive', () => {
    mocks.summary = { data: undefined, refetch: vi.fn() };
    renderAt();
    expect(screen.getByText('All requests: 0')).toBeTruthy();
    expect(screen.getByText('New: 0')).toBeTruthy();
  });

  it('refreshes the counts after a request moves', async () => {
    renderAt();
    act(() => mocks.changed?.());
    await waitFor(() => expect(mocks.summary.refetch).toHaveBeenCalledTimes(1));
    expect(mocks.logError).not.toHaveBeenCalled();
  });

  it('logs a count refresh that failed', async () => {
    mocks.summary.refetch = vi.fn().mockRejectedValue(new Error('Network down'));
    renderAt();
    act(() => mocks.changed?.());
    await waitFor(() =>
      expect(mocks.logError).toHaveBeenCalledWith('venuePlanRequests', 'summary', {
        msg: 'Plan request summary refetch failed',
        reason: 'Network down',
      })
    );
  });

  it('opens the Slack alerts tab from the address, on the Venues route', () => {
    renderAt('/plan-requests?selectedtab=slack');
    expect(screen.getByRole('tab', { name: 'Slack alerts', selected: true })).toBeTruthy();
    expect(screen.getByTestId('slack-route-card').dataset.portal).toBe('VENUES');
    expect(screen.getByText('Choose the Slack channel that hears about each new plan request.')).toBeTruthy();
    expect(screen.queryByTestId('plan-requests-table')).toBeNull();
  });

  it('writes the picked tab into the address', () => {
    renderAt();
    fireEvent.click(screen.getByRole('tab', { name: 'Slack alerts' }));
    expect(screen.getByTestId('address').textContent).toBe('?selectedtab=slack');
    expect(screen.getByTestId('slack-route-card')).toBeTruthy();
  });
});
