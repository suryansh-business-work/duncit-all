import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import type { WaSelection } from '@duncit/utils';
import { WA_LEAD_LISTS } from '@/components/wa-shared/waOps.gql';
import ListsTab from '@/pages/user-leads/lists/ListsTab';
import { WA_DELETE_LIST, WA_SAVE_LIST, WA_SUGGEST_LISTS } from '@/pages/user-leads/waLeads.gql';
import { facetsMock, listsMock, manualList, smartList } from '../fixtures/waLeads';
import { renderWithApollo } from '../helpers/renderWithApollo';

const { notifySuccess, sent } = vi.hoisted(() => ({ notifySuccess: vi.fn(), sent: { selection: null as unknown, count: 0 } }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess }));
// The wizard has its own suite; here it only shows who it was opened for.
vi.mock('@/pages/user-leads/send/BulkSendDialog', () => ({
  default: ({ selection, count, onCreated, onClose }: { selection: WaSelection; count: number; onCreated: (id: string) => void; onClose: () => void }) => {
    sent.selection = selection;
    sent.count = count;
    return (
      <div role="dialog" aria-label="bulk send">
        <button type="button" onClick={() => onCreated('b1')}>
          created
        </button>
        <button type="button" onClick={onClose}>
          close send
        </button>
      </div>
    );
  },
}));

const render = async (mocks: MockedResponse[] = [], lists = listsMock()) => {
  renderWithApollo(<ListsTab />, [...mocks, lists, facetsMock()], { route: '/user-leads?selectedtab=lists' });
  await screen.findByTestId('wa-lists-tab');
};
const card = async (id: string) => within(await screen.findByTestId(`wa-list-${id}`));
const saveMock = (id: string | null, input: object, result: MockedResponse['result']): MockedResponse => ({
  request: { query: WA_SAVE_LIST, variables: { id, input } },
  result,
});
const saved = (name: string) => vi.fn(() => ({ data: { waSaveLeadList: { __typename: 'WaLeadList', id: 'x', name } } }));
const nameBox = (dialog: HTMLElement) => within(dialog).getByRole('textbox', { name: /^List name/ });

beforeEach(() => {
  notifySuccess.mockClear();
  window.sessionStorage.clear();
  sent.selection = null;
});

describe('Lists', () => {
  it('shows how each list is made, how many leads it has and how many can be written to', async () => {
    await render();
    const manual = await card('m1');
    expect(manual.getByText('By hand')).toBeInTheDocument();
    expect(manual.getByText('People from the walk')).toBeInTheDocument();
    expect(manual.getByText('12 leads')).toBeInTheDocument();
    expect(manual.getByText('9 can get a bulk send')).toBeInTheDocument();
    const smart = await card('s1');
    expect(smart.getByText('Saved filter')).toBeInTheDocument();
    expect(await smart.findByText('Match all: City is any of Lucknow / Group is any of Weekend Treks / Any of: Has replied is yes')).toBeInTheDocument();
    expect(smart.getByText('1 lead')).toBeInTheDocument();
  });

  it('says any of several rules is enough, and a single rule as it is', async () => {
    const city = { field: 'city', op: 'in', value: null, values: ['Lucknow'] };
    const replied = { field: 'has_replied', op: 'is_true', value: null, values: [] };
    await render([], listsMock([
      { ...smartList, filter: { match: 'ANY', rules: [city, replied], groups: [] } },
      { ...smartList, id: 's2', filter: { match: 'ALL', rules: [city], groups: [] } },
    ]));
    expect((await card('s1')).getByText('Match any: City is any of Lucknow / Has replied is yes')).toBeInTheDocument();
    expect((await card('s2')).getByText('City is any of Lucknow')).toBeInTheDocument();
  });

  it('opens a list with all of its leads, forgetting the filter of the last visit', async () => {
    window.sessionStorage.setItem('crm.whatsapp-leads.view', JSON.stringify({ filter: null, quick: ['replied'] }));
    await render();
    fireEvent.click((await card('m1')).getByRole('button', { name: 'Open list Sunday walkers' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/user-leads?selectedtab=leads&list=m1');
    expect(window.sessionStorage.getItem('crm.whatsapp-leads.view')).toContain('"quick":[]');
  });

  it('writes to the whole list, and not to one nobody in can be written to', async () => {
    await render();
    expect((await card('s1')).getByRole('button', { name: 'Send message to list Lucknow parents' })).toBeDisabled();
    fireEvent.click((await card('m1')).getByRole('button', { name: 'Send message to list Sunday walkers' }));
    expect(sent).toEqual({ selection: { all_matching: true, query: { list_id: 'm1' } }, count: 12 });
    fireEvent.click(screen.getByRole('button', { name: 'close send' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click((await card('m1')).getByRole('button', { name: 'Send message to list Sunday walkers' }));
    fireEvent.click(screen.getByRole('button', { name: 'created' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/user-leads/broadcasts/b1');
  });

  it('makes a list by hand', async () => {
    const answer = saved('Readers');
    await render([saveMock(null, { name: 'Readers', description: 'Book club', kind: 'MANUAL', filter: null }, answer)]);
    fireEvent.click(screen.getByRole('button', { name: 'New list' }));
    const dialog = await screen.findByRole('dialog', { name: 'New list' });
    expect(dialog).toHaveTextContent('You choose who is in this list.');
    fireEvent.change(nameBox(dialog), { target: { value: 'Readers' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Description/ }), { target: { value: 'Book club' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('List “Readers” saved.'));
    expect(answer).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the kind and the filter of a list whose name changes', async () => {
    const answer = saved('Parents');
    await render([saveMock('s1', { name: 'Parents', description: '', kind: 'SMART', filter: smartList.filter }, answer)]);
    fireEvent.click((await card('s1')).getByRole('button', { name: 'Edit list Lucknow parents' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit list' });
    expect(nameBox(dialog)).toHaveValue('Lucknow parents');
    fireEvent.change(nameBox(dialog), { target: { value: 'Parents' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
  });

  it.each(['MANUAL', 'IMPORTED'])('keeps a %s list without a filter one that is filled by hand', async (kind) => {
    const answer = saved('Walkers');
    await render(
      [saveMock('m1', { name: 'Walkers', description: 'People from the walk', kind: 'MANUAL', filter: null }, answer)],
      listsMock([{ ...manualList, kind }]),
    );
    const shown = await card('m1');
    expect(shown.getByText(kind === 'MANUAL' ? 'By hand' : 'Unknown')).toBeInTheDocument();
    fireEvent.click(shown.getByRole('button', { name: 'Edit list Sunday walkers' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit list' });
    expect(dialog).toHaveTextContent('You choose who is in this list.');
    fireEvent.change(nameBox(dialog), { target: { value: 'Walkers' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('List “Walkers” saved.'));
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it('shows why a list was refused, and keeps what was typed', async () => {
    await render([saveMock(null, { name: 'Sunday walkers', description: '', kind: 'MANUAL', filter: null }, { errors: [new GraphQLError('A list with this name already exists.')] })]);
    fireEvent.click(screen.getByRole('button', { name: 'New list' }));
    const dialog = await screen.findByRole('dialog', { name: 'New list' });
    fireEvent.change(nameBox(dialog), { target: { value: 'Sunday walkers' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('A list with this name already exists.')).toBeInTheDocument();
    expect(nameBox(dialog)).toHaveValue('Sunday walkers');
    expect(notifySuccess).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('deletes a list after a yes, and says its leads stay', async () => {
    const deleted = vi.fn(() => ({ data: { waDeleteLeadList: true } }));
    await render([{ request: { query: WA_DELETE_LIST, variables: { id: 'm1' } }, result: deleted }]);
    fireEvent.click((await card('m1')).getByRole('button', { name: 'Delete list Sunday walkers' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete the list “Sunday walkers”?' }));
    expect(dialog.getByText('Only the list is deleted. Its leads stay.')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('List “Sunday walkers” deleted.'));
    expect(deleted).toHaveBeenCalledTimes(1);
  });

  it('keeps a list when the answer is no, and says why a delete failed', async () => {
    await render([{ request: { query: WA_DELETE_LIST, variables: { id: 'm1' } }, result: { errors: [new GraphQLError('You may not delete lists.')] } }]);
    const askDelete = async () => fireEvent.click((await card('m1')).getByRole('button', { name: 'Delete list Sunday walkers' }));
    await askDelete();
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await askDelete();
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    const alert = (await screen.findByText('You may not delete lists.')).closest('[role="alert"]') as HTMLElement;
    expect(notifySuccess).not.toHaveBeenCalled();
    fireEvent.click(within(alert).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText('You may not delete lists.')).toBeNull());
  });

  it('asks AI once, saves only the list that was picked, with the filter AI gave', async () => {
    const filter = { match: 'ALL', rules: [{ field: 'city', op: 'in', value: null, values: ['Lucknow'] }], groups: [] };
    const suggested = vi.fn(() => ({
      data: {
        waAiSuggestLists: [
          {
            __typename: 'WaAiGroupSuggestion',
            name: 'Lucknow people',
            description: 'Everyone in Lucknow',
            leads_count: 12,
            filter: { __typename: 'WaLeadFilter', ...filter, rules: filter.rules.map((rule) => ({ __typename: 'WaFilterRule', ...rule })) },
          },
        ],
      },
    }));
    const answer = saved('Lucknow people');
    await render([
      { request: { query: WA_SUGGEST_LISTS }, result: suggested },
      saveMock(null, { name: 'Lucknow people', description: 'Everyone in Lucknow', kind: 'AI', filter }, answer),
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Suggest with AI' }));
    const row = within(await screen.findByTestId('wa-list-suggestion'));
    expect(row.getByText('City is any of Lucknow')).toBeInTheDocument();
    expect(row.getByText('12 leads')).toBeInTheDocument();
    expect(suggested).toHaveBeenCalledTimes(1);
    fireEvent.click(row.getByRole('button', { name: 'Save list Lucknow people' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save filter as a list' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
  });

  it('says AI found nothing, why it failed, and asks again on request', async () => {
    await render([
      { request: { query: WA_SUGGEST_LISTS }, result: { errors: [new GraphQLError('AI is busy.')] } },
      { request: { query: WA_SUGGEST_LISTS }, result: { data: { waAiSuggestLists: [] } } },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Suggest with AI' }));
    expect(await screen.findByText('AI is busy.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Suggest again' }));
    expect(await screen.findByText(/AI found no useful list yet/)).toBeInTheDocument();
    expect(screen.queryByText('AI is busy.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('starts empty with a way to make the first list', async () => {
    await render([], listsMock([]));
    expect(await screen.findByText('No lists yet')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'New list' })).toHaveLength(2);
  });

  it('shows why the lists could not be read', async () => {
    await render([], { request: { query: WA_LEAD_LISTS }, result: { errors: [new GraphQLError('Sign in again.')] } });
    expect(await screen.findByText('Sign in again.')).toBeInTheDocument();
  });
});
