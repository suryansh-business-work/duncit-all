import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { ObservableQuery } from '@apollo/client';
import { useApolloClient } from '@apollo/client/react';
import { refreshLearningLists } from '../../../src/lib/cache';
import { LEARNING_PORTAL_LOGGER } from '../../../src/lib/learning';
import { STAFF_LEARNING_CARDS } from '../../../src/lib/queries';
import { useStaffPages } from '../../../src/lib/useStaffPages';
import { cardRow } from '../helpers/fixtures';
import { renderScreen, sentNamed, staffPage, type SentOperation } from '../helpers/render';

function Pages() {
  const client = useApolloClient();
  const pages = useStaffPages<{ id: string }>(STAFF_LEARNING_CARDS, { portal: 'crm', search: null, language: 'en' });
  return (
    <>
      <output data-testid="ids">{pages.rows.map((row) => row.id).join(',')}</output>
      <button type="button" onClick={() => refreshLearningLists(client)}>
        refresh
      </button>
    </>
  );
}

const TWO_PAGES = (variables: Record<string, unknown>) => (variables.page === 1 ? staffPage([cardRow('a')], true, 1) : staffPage([cardRow('b')], false, 2));
const ids = () => screen.getByTestId('ids').textContent;
const pagesAsked = (sent: SentOperation[]) => sentNamed(sent, 'StaffLearningCards').map((operation) => operation.variables.page);

describe('useStaffPages', () => {
  it('asks for the next page until the server says there are no more', async () => {
    const sent: SentOperation[] = [];
    renderScreen(<Pages />, { StaffLearningCards: TWO_PAGES }, '/', sent);

    await waitFor(() => expect(ids()).toBe('a,b'));

    expect(pagesAsked(sent)).toEqual([1, 2]);
  });

  it('reads every page again after a refresh, and does not stop at the first one', async () => {
    const sent: SentOperation[] = [];
    renderScreen(<Pages />, { StaffLearningCards: TWO_PAGES }, '/', sent);
    await waitFor(() => expect(ids()).toBe('a,b'));

    fireEvent.click(screen.getByRole('button', { name: 'refresh' }));

    await waitFor(() => expect(pagesAsked(sent)).toEqual([1, 2, 1, 2]));
    await waitFor(() => expect(ids()).toBe('a,b'));
  });

  it.each<[string, unknown]>([
    ['an Error', new Error('link closed')],
    ['a bare value', 'link closed'],
  ])('keeps the first page and logs why when the next one is refused with %s', async (_kind, reason) => {
    const fetchMore = vi.spyOn(ObservableQuery.prototype, 'fetchMore').mockRejectedValue(reason);
    const warn = vi.spyOn(LEARNING_PORTAL_LOGGER, 'warn').mockImplementation(() => undefined);

    renderScreen(<Pages />, { StaffLearningCards: TWO_PAGES });

    await waitFor(() => expect(warn).toHaveBeenCalledWith('LearningPages', 'nextPage', { message: 'link closed' }));
    expect(ids()).toBe('a');
    expect(fetchMore).toHaveBeenCalledTimes(1);
    fetchMore.mockRestore();
    warn.mockRestore();
  });
});
