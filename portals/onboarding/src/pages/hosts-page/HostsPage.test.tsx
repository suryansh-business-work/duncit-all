import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import HostsPage from './HostsPage';
import { DEFAULT_HOST_COMMISSION, HOST_SURVEY_CATEGORY, SET_HOST_DEDUCTIONS, type HostRow } from './queries';

const notifyError = vi.fn();
vi.mock('@duncit/dialogs', () => ({ ConfirmDialog: () => null, notifyError: (m: string) => notifyError(m) }));
vi.mock('../../components/HardDeleteDialog', () => ({ default: () => null }));
vi.mock('../../components/useEntityLifecycle', () => ({ useEntityLifecycle: () => ({}) }));
vi.mock('./HostEditDialog', () => ({ default: () => null }));

const row = { id: 'h1', user_id: 'u1', full_name: 'Ananya Iyer', tags: [], host_categories: [] } as unknown as HostRow;

vi.mock('./HostsTable', () => ({
  default: ({ onReview }: { onReview: (host: HostRow) => void }) => (
    <button type="button" onClick={() => onReview(row)}>
      review
    </button>
  ),
}));

interface DialogProps {
  active: HostRow | null;
  defaultOwnVenuePct: number | null;
  saveError: string | null;
  onSaveOwnCommission: (pct: number | null) => Promise<boolean>;
}

const results: boolean[] = [];
vi.mock('./HostReviewDialog', () => ({
  default: ({ active, defaultOwnVenuePct, saveError, onSaveOwnCommission }: DialogProps) => (
    <div>
      <span data-testid="default-own">{String(defaultOwnVenuePct)}</span>
      <span data-testid="stored-own">{String(active?.own_venue_commission_override)}</span>
      <span data-testid="save-error">{saveError}</span>
      <button type="button" onClick={async () => results.push(await onSaveOwnCommission(18))}>
        save own
      </button>
    </div>
  ),
}));

const defaults = {
  request: { query: DEFAULT_HOST_COMMISSION },
  result: { data: { defaultHostCommissionPct: 10, defaultOwnVenueCommissionPct: 20 } },
};
const survey = {
  request: { query: HOST_SURVEY_CATEGORY, variables: { host_doc_id: 'h1' } },
  result: { data: { host: { __typename: 'Host', id: 'h1', survey_category: null } } },
};
const save = { query: SET_HOST_DEDUCTIONS, variables: { user_id: 'u1', own_venue_commission_pct: 18 } };

const renderPage = (write: { result?: object; error?: Error }) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[defaults, survey, { request: save, ...write }]}>
      <HostsPage />
    </MockedProvider>,
  );

const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

beforeEach(() => {
  notifyError.mockClear();
  results.length = 0;
});

describe('HostsPage own-venue commission', () => {
  it('hands the dialog the Finance own-venue default and keeps the saved rate on the row', async () => {
    renderPage({ result: { data: { setHostDeductions: true } } });
    await waitFor(() => expect(screen.getByTestId('default-own')).toHaveTextContent('20'));

    // Nothing is under review yet, so there is nothing to save.
    await click('save own');
    expect(results).toEqual([false]);

    await click('review');
    await click('save own');

    await waitFor(() => expect(screen.getByTestId('stored-own')).toHaveTextContent('18'));
    expect(results).toEqual([false, true]);
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('reports a refused save and leaves the stored rate alone', async () => {
    renderPage({ error: new Error('Not authorized') });
    await click('review');
    await click('save own');

    await waitFor(() => expect(screen.getByTestId('save-error')).toHaveTextContent('Not authorized'));
    expect(notifyError).toHaveBeenCalledWith('Not authorized');
    expect(screen.getByTestId('stored-own')).toHaveTextContent('undefined');
    expect(results).toEqual([false]);
  });
});
