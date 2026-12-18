// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The Plans page composes the price cards and the list of Venue Kit requests,
 * each with its own specs; here they are stand-ins, and what is checked is the
 * page's own job: who may change a price, the counts, and that a status change
 * refreshes both the list and the counts.
 */
const mocks = vi.hoisted(() => ({
  summary: { data: undefined as unknown, refetch: vi.fn() },
  roles: undefined as string[] | undefined,
  changed: null as null | (() => void),
  tableRefetch: vi.fn(),
  logError: vi.fn(),
}));

vi.mock('@apollo/client/react', () => ({ useQuery: () => mocks.summary }));
vi.mock('@duncit/logs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/logs')>()),
  logs: { portal: { venues: { error: mocks.logError } } },
}));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: mocks.roles ? { roles: mocks.roles } : null }),
}));
vi.mock('@duncit/venue-smart/plans', () => ({ PlanPrices: ({ canEdit }: { canEdit: boolean }) => <div data-testid="plan-prices" data-edit={String(canEdit)} /> }));
vi.mock('../../../src/pages/venue-plans/VenueKitInterestsTable', () => ({
  INTEREST_STATUSES: ['NEW', 'CONTACTED', 'CONVERTED', 'NOT_INTERESTED'],
  default: ({ refetchRef, onChanged }: { refetchRef: { current: (() => void) | null }; onChanged: () => void }) => {
    refetchRef.current = mocks.tableRefetch;
    mocks.changed = onChanged;
    return <div data-testid="interests-table" />;
  },
}));

import VenuePlansPage from '../../../src/pages/venue-plans';

const SUMMARY = {
  total: 5,
  phone_verified: 2,
  by_status: [
    { status: 'NEW', count: 3 },
    { status: 'CONTACTED', count: 1 },
    { status: 'CONVERTED', count: 1 },
    { status: 'NOT_INTERESTED', count: 0 },
  ],
};

beforeEach(() => {
  mocks.summary = { data: { venueKitInterestSummary: SUMMARY }, refetch: vi.fn().mockResolvedValue({}) };
  mocks.roles = ['ONBOARDING_MANAGER'];
  vi.clearAllMocks();
});
afterEach(cleanup);

describe('VenuePlansPage', () => {
  it('shows the prices, then the Venue Kit requests', () => {
    render(<VenuePlansPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Plans' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Venue Kit requests' })).toBeTruthy();
    expect(screen.getByTestId('interests-table')).toBeTruthy();
  });

  it.each([
    [['SUPER_ADMIN'], 'true'],
    [['ONBOARDING_MANAGER'], 'false'],
    [undefined, 'false'],
  ])('lets only a Super Admin change a price (%o)', (roles, edit) => {
    mocks.roles = roles;
    render(<VenuePlansPage />);
    expect(screen.getByTestId('plan-prices').dataset.edit).toBe(edit);
  });

  it('counts every interested venue by status and by proved mobile', () => {
    render(<VenuePlansPage />);
    expect(screen.getByText('Interested: 5')).toBeTruthy();
    expect(screen.getByText('Mobile verified: 2')).toBeTruthy();
    expect(screen.getByText('New: 3')).toBeTruthy();
    expect(screen.getByText('Not interested: 0')).toBeTruthy();
  });

  it('reads zero everywhere before the counts arrive', () => {
    mocks.summary = { data: undefined, refetch: vi.fn() };
    render(<VenuePlansPage />);
    expect(screen.getByText('Interested: 0')).toBeTruthy();
    expect(screen.getByText('Contacted: 0')).toBeTruthy();
  });

  it('refreshes the list and the counts after a status change', async () => {
    render(<VenuePlansPage />);
    mocks.changed?.();
    expect(mocks.tableRefetch).toHaveBeenCalledTimes(1);
    expect(mocks.summary.refetch).toHaveBeenCalledTimes(1);
  });

  it('logs a counts refresh that fails rather than dropping it', async () => {
    mocks.summary = { data: { venueKitInterestSummary: SUMMARY }, refetch: vi.fn().mockRejectedValue(new Error('down')) };
    render(<VenuePlansPage />);
    mocks.changed?.();
    await waitFor(() => expect(mocks.logError).toHaveBeenCalledWith('venueKit', 'summary', expect.objectContaining({ reason: 'down' })));
  });
});
