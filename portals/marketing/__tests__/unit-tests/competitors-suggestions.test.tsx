import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import {
  businessesMock,
  createSuggestionMock,
  deleteSuggestionMock,
  makeSuggestion,
  peopleMock,
  seeTours,
  suggestionsMock,
  updateSuggestionsMock,
  type Asked,
} from '../mocks/competitors.mock';

vi.mock('@duncit/table', async () => (await import('../mocks/competitors.mock')).competitorTable());
// The picker's own calendar is MUI's to test; here it is a plain field that hands back what was typed.
vi.mock('@mui/x-date-pickers/DatePicker', async () => {
  const { parseISO } = await import('date-fns');
  return {
    DatePicker: ({ label, value, disabled, onChange }: { label: string; value: Date | null; disabled: boolean; onChange: (date: Date | null) => void }) => (
      <input aria-label={label} disabled={disabled} value={value ? value.toISOString() : ''} onChange={(event) => onChange(event.target.value ? parseISO(event.target.value) : null)} />
    ),
  };
});
// As in production, a date that cannot be read is written as nothing.
const dates = vi.hoisted(() => ({ formatDate: (date: Date) => (Number.isNaN(date.getTime()) ? '' : `on ${date.toISOString().slice(0, 10)}`) }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useDateFormat: () => dates }));
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
const dialogs = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogs.notify, useConfirm: () => dialogs.confirm }));

import CompetitorsSuggestionsPage from '../../src/pages/competitors/suggestions';
import SuggestionsTable from '../../src/pages/competitors/suggestions/SuggestionsTable';

/** Marketing › Competitors › Suggestions: the action items, planned, assigned and finished here. */

const open = (mocks: MockedResponse[], path = '/competitors/suggestions') => renderWithProviders(<CompetitorsSuggestionsPage />, { mocks: [businessesMock(), peopleMock(), ...mocks], initialEntries: [path] });
const rows = async () => (await screen.findAllByTestId('table-row')).map((one) => within(one));
const menuOf = async (title: string) => {
  fireEvent.click(await screen.findByRole('button', { name: `Options for ${title}` }));
  return within(await screen.findByRole('menu'));
};
const TITLE = 'Post a recap reel after every pod';

beforeEach(() => {
  vi.clearAllMocks();
  dialogs.confirm.mockResolvedValue(true);
  userCtx.roles = ['MARKETING_MANAGER'];
  seeTours();
});

describe('the list', () => {
  it('is of the business that is shown, what would change most first', async () => {
    const asked: Asked = [];
    open([suggestionsMock(undefined, { asked })], '/competitors/suggestions?business=b2');
    await rows();
    expect(asked[0]).toMatchObject({ business_id: 'b2', competitor_id: null, query: { sort_by: 'impact', sort_dir: 'desc' } });
    expect(screen.getByText('For Store')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Action items' })).toHaveAttribute('data-source', 'competitorSuggestionsTable');
    expect(screen.getByPlaceholderText('Search suggestions')).toBeInTheDocument();
  });

  it('says what to do, how much it would change, whose it is and by when', async () => {
    open([suggestionsMock()]);
    const [row] = await rows();
    expect(row.getByRole('button', { name: TITLE })).toBeInTheDocument();
    for (const [field, text] of [
      ['area', 'Content'],
      ['impact', 'High'],
      ['effort', 'Low'],
      ['status', 'New'],
      ['competitors', 'Misfits, Playo'],
      ['assignee_name', 'Asha Rao'],
      ['due_at', 'on 2026-12-10'],
      ['times_suggested', '2'],
      ['created_at', 'on 2026-11-29'],
    ]) {
      expect(row.getByTestId(`cell-${field}`)).toHaveTextContent(text);
    }
  });

  it('has a dash where nobody, no date or no competitor is set', async () => {
    open([suggestionsMock([makeSuggestion({ competitor_names: [], assignee_id: null, assignee_name: '', due_at: null })])]);
    const [row] = await rows();
    for (const field of ['competitors', 'assignee_name', 'due_at']) expect(row.getByTestId(`cell-${field}`)).toHaveTextContent('—');
  });

  it('says there is none yet', async () => {
    open([suggestionsMock([])]);
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('No suggestions yet.');
  });

  it('on a competitor’s page is of those that rest on it, and none is written there', async () => {
    const asked: Asked = [];
    renderWithProviders(<SuggestionsTable competitorId="c1" />, { mocks: [suggestionsMock(undefined, { asked })] });
    await rows();
    expect(asked[0]).toMatchObject({ business_id: null, competitor_id: 'c1' });
    expect(screen.queryByTestId('add-suggestion')).not.toBeInTheDocument();
  });

  it('waits for a business', async () => {
    renderWithProviders(<CompetitorsSuggestionsPage />, { mocks: [businessesMock([])], initialEntries: ['/competitors/suggestions'] });
    expect(await screen.findByTestId('no-business')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Action items' })).not.toBeInTheDocument();
  });
});

describe('a row’s menu', () => {
  it('moves one on, and the list is read again', async () => {
    const asked: Asked = [];
    const listed: Asked = [];
    open([suggestionsMock(undefined, { asked: listed }), updateSuggestionsMock(undefined, { asked })]);
    fireEvent.click((await menuOf(TITLE)).getByRole('menuitem', { name: 'Planned' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Saved', 'success'));
    expect(asked).toEqual([{ ids: ['s1'], input: { status: 'PLANNED' } }]);
    await waitFor(() => expect(listed).toHaveLength(2));
  });

  it.each([
    ['NEW', ['Planned', 'In progress', 'Done', 'Dismissed', 'Delete']],
    ['IN_PROGRESS', ['Planned', 'Done', 'Dismissed', 'Delete']],
    ['DISMISSED', ['Planned', 'In progress', 'Done', 'Delete']],
  ] as const)('from %s offers only what changes something', async (status, items) => {
    open([suggestionsMock([makeSuggestion({ status })])]);
    expect((await menuOf(TITLE)).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(items);
  });

  it('deletes one once that is confirmed', async () => {
    const asked: Asked = [];
    open([suggestionsMock(), deleteSuggestionMock({ asked })]);
    fireEvent.click((await menuOf(TITLE)).getByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Deleted', 'success'));
    expect(dialogs.confirm).toHaveBeenCalledExactlyOnceWith({ title: 'Delete this suggestion?', message: TITLE, confirmLabel: 'Delete', destructive: true });
    expect(asked).toEqual([{ id: 's1' }]);
  });

  it('deletes nothing when that is not confirmed, and says why when it is refused', async () => {
    const asked: Asked = [];
    dialogs.confirm.mockResolvedValueOnce(false);
    open([suggestionsMock(), deleteSuggestionMock({ asked, failWith: 'Access denied' })]);
    fireEvent.click((await menuOf(TITLE)).getByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(dialogs.confirm).toHaveBeenCalledTimes(1));
    expect(asked).toEqual([]);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    fireEvent.click((await menuOf(TITLE)).getByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Access denied', 'error'));
  });

  it('never offers deleting to an editor, who may still move one on', async () => {
    userCtx.roles = ['MARKETING_EDITOR'];
    open([suggestionsMock()]);
    expect((await menuOf(TITLE)).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Planned', 'In progress', 'Done', 'Dismissed']);
  });
});

describe('several at once', () => {
  const two = [makeSuggestion(), makeSuggestion({ id: 's2', title: 'Open a Noida pod' })];

  it('are moved on together, and nothing is ticked afterwards', async () => {
    const asked: Asked = [];
    open([suggestionsMock(two), updateSuggestionsMock(two, { asked })]);
    await rows();
    expect(screen.queryByTestId('suggestion-bulk')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('tick-0'));
    fireEvent.click(screen.getByLabelText('tick-1'));
    const bar = within(screen.getByTestId('suggestion-bulk'));
    expect(bar.getByRole('status')).toHaveTextContent('2 selected. Move to:');
    expect(bar.getAllByRole('button').map((button) => button.textContent)).toEqual(['New', 'Planned', 'In progress', 'Done', 'Dismissed']);
    fireEvent.click(bar.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(asked).toEqual([{ ids: ['s1', 's2'], input: { status: 'DONE' } }]));
    await waitFor(() => expect(screen.queryByTestId('suggestion-bulk')).not.toBeInTheDocument());
    expect(screen.getByLabelText('tick-0')).not.toBeChecked();
  });

  it('stay ticked when it is refused, and unticking them puts the bar away', async () => {
    open([suggestionsMock(two), updateSuggestionsMock(two, { failWith: 'Access denied' })]);
    await rows();
    fireEvent.click(screen.getByLabelText('tick-0'));
    fireEvent.click(within(screen.getByTestId('suggestion-bulk')).getByRole('button', { name: 'Planned' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Access denied', 'error'));
    expect(screen.getByLabelText('tick-0')).toBeChecked();
    expect(within(screen.getByTestId('suggestion-bulk')).getByRole('status')).toHaveTextContent('1 selected. Move to:');
    fireEvent.click(screen.getByLabelText('tick-0'));
    expect(screen.queryByTestId('suggestion-bulk')).not.toBeInTheDocument();
  });

  it('cannot be moved twice while the first is under way', async () => {
    open([suggestionsMock(two), updateSuggestionsMock(two, { waits: true })]);
    await rows();
    fireEvent.click(screen.getByLabelText('tick-0'));
    const bar = within(screen.getByTestId('suggestion-bulk'));
    fireEvent.click(bar.getByRole('button', { name: 'Planned' }));
    await waitFor(() => expect(bar.getByRole('button', { name: 'Done' })).toBeDisabled());
  });
});

describe('working one', () => {
  const work = async () => {
    fireEvent.click(await screen.findByRole('button', { name: TITLE }));
    return within(await screen.findByTestId('suggestion-drawer'));
  };
  const choose = async (inside: ReturnType<typeof within>, name: string, option: string) => {
    fireEvent.mouseDown(inside.getByRole('combobox', { name }));
    fireEvent.click(await screen.findByRole('option', { name: option }));
  };

  it('opens from its title and from its row, with why and what it rests on', async () => {
    open([suggestionsMock()]);
    await rows();
    fireEvent.click(screen.getByRole('button', { name: 'rowclick-0' }));
    const drawer = within(await screen.findByTestId('suggestion-drawer'));
    expect(screen.getByRole('heading', { level: 2, name: TITLE })).toBeInTheDocument();
    for (const text of ['Film ten seconds of each pod.', 'Misfits gets most of its views there.', 'Misfits, Playo', 'Impact: High', 'Effort: Low', 'Content', 'Suggested by AI in 2 comparisons.']) expect(drawer.getByText(text)).toBeInTheDocument();
    expect(drawer.getByRole('link', { name: 'Sunday recap' })).toHaveAttribute('href', 'https://www.instagram.com/p/abc/');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('suggestion-drawer')).not.toBeInTheDocument());
  });

  it('written by hand says nothing of an AI, and leaves out what it does not say', async () => {
    open([suggestionsMock([makeSuggestion({ origin: 'MANUAL', detail: '', why: '', competitor_names: [], evidence: [], assignee_id: null, due_at: null, note: '' })])]);
    const drawer = await work();
    expect(drawer.queryByText(/Suggested by AI/)).not.toBeInTheDocument();
    for (const title of ['Why', 'Competitors', 'Based on']) expect(drawer.queryByText(title)).not.toBeInTheDocument();
    expect(drawer.getByRole('combobox', { name: 'Owner' })).toHaveValue('');
    expect(drawer.getByLabelText('Due date')).toHaveValue('');
  });

  it('starts from what is saved, sends what was decided, and closes', async () => {
    const asked: Asked = [];
    const listed: Asked = [];
    open([suggestionsMock(undefined, { asked: listed }), updateSuggestionsMock(undefined, { asked })]);
    const drawer = await work();
    await waitFor(() => expect(drawer.getByRole('combobox', { name: 'Owner' })).toHaveValue('Asha Rao'));
    expect(drawer.getByLabelText('Due date')).toHaveValue('2026-12-10T06:30:00.000Z');
    await choose(drawer, 'Status', 'In progress');
    await choose(drawer, 'Effort', 'Medium');
    await choose(drawer, 'Impact', 'Low');
    fireEvent.mouseDown(drawer.getByRole('combobox', { name: 'Owner' }));
    // Someone with no name goes by their email.
    fireEvent.click(await screen.findByRole('option', { name: 'new.hire@duncit.com' }));
    fireEvent.change(drawer.getByLabelText('Due date'), { target: { value: '2026-12-20T06:30:00.000Z' } });
    fireEvent.change(drawer.getByRole('textbox', { name: 'Note' }), { target: { value: ' In Noida too ' } });
    fireEvent.click(drawer.getByTestId('form-actions-row-submit'));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Saved', 'success'));
    expect(asked).toEqual([{ ids: ['s1'], input: { status: 'IN_PROGRESS', impact: 'LOW', effort: 'MEDIUM', assignee_id: 'u8', due_at: '2026-12-20T06:30:00.000Z', note: 'In Noida too' } }]);
    await waitFor(() => expect(screen.queryByTestId('suggestion-drawer')).not.toBeInTheDocument());
    await waitFor(() => expect(listed).toHaveLength(2));
  });

  it('clears the owner and the date, and an unreadable date is none', async () => {
    const asked: Asked = [];
    open([suggestionsMock(), updateSuggestionsMock(undefined, { asked })]);
    const drawer = await work();
    await waitFor(() => expect(drawer.getByRole('combobox', { name: 'Owner' })).toHaveValue('Asha Rao'));
    fireEvent.click(drawer.getByTitle('Clear'));
    fireEvent.change(drawer.getByLabelText('Due date'), { target: { value: 'not a day' } });
    expect(drawer.getByLabelText('Due date')).toHaveValue('');
    fireEvent.click(drawer.getByTestId('form-actions-row-submit'));
    await waitFor(() => expect(asked[0]).toMatchObject({ input: { assignee_id: null, due_at: null } }));
  });

  it('clears a date that is taken out', async () => {
    const asked: Asked = [];
    open([suggestionsMock(), updateSuggestionsMock(undefined, { asked })]);
    const drawer = await work();
    fireEvent.change(drawer.getByLabelText('Due date'), { target: { value: '' } });
    fireEvent.click(drawer.getByTestId('form-actions-row-submit'));
    await waitFor(() => expect(asked[0]).toMatchObject({ input: { assignee_id: 'u7', due_at: null } }));
  });

  it('a saved date that cannot be read is shown as none', async () => {
    open([suggestionsMock([makeSuggestion({ due_at: 'soon' })])]);
    fireEvent.click(await screen.findByRole('button', { name: TITLE }));
    expect(within(await screen.findByTestId('suggestion-drawer')).getByLabelText('Due date')).toHaveValue('');
  });

  it('stays open with what was typed when it is refused', async () => {
    open([suggestionsMock(), updateSuggestionsMock(undefined, { failWith: 'That person cannot open this portal' })]);
    const drawer = await work();
    fireEvent.change(drawer.getByRole('textbox', { name: 'Note' }), { target: { value: 'In Noida too' } });
    fireEvent.click(drawer.getByTestId('form-actions-row-submit'));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('That person cannot open this portal', 'error'));
    expect(drawer.getByRole('textbox', { name: 'Note' })).toHaveValue('In Noida too');
  });

  it('refuses a note that is too long', async () => {
    const asked: Asked = [];
    open([suggestionsMock(), updateSuggestionsMock(undefined, { asked })]);
    const drawer = await work();
    fireEvent.change(drawer.getByRole('textbox', { name: 'Note' }), { target: { value: 'x'.repeat(2001) } });
    fireEvent.click(drawer.getByTestId('form-actions-row-submit'));
    expect(await drawer.findByText('Keep it under 2000 characters.')).toBeInTheDocument();
    expect(asked).toEqual([]);
  });

  it('says why the people could not be read, or that there are none', async () => {
    const first = renderWithProviders(<SuggestionsTable businessId="b1" />, { mocks: [suggestionsMock(), peopleMock([], { failWith: 'Directory unavailable' })] });
    expect(await (await work()).findByRole('alert')).toHaveTextContent('Directory unavailable');
    first.unmount();
    renderWithProviders(<SuggestionsTable businessId="b1" />, { mocks: [suggestionsMock(), peopleMock([])] });
    fireEvent.mouseDown((await work()).getByRole('combobox', { name: 'Owner' }));
    expect(await screen.findByText('Nobody to pick from.')).toBeInTheDocument();
  });
});

describe('Add suggestion', () => {
  const add = async () => {
    fireEvent.click(await screen.findByTestId('add-suggestion'));
    return within(await screen.findByRole('dialog', { name: 'Add suggestion' }));
  };

  it('is written for the business that is shown, and the list is read again', async () => {
    const asked: Asked = [];
    const listed: Asked = [];
    open([suggestionsMock(undefined, { asked: listed }), createSuggestionMock(undefined, { asked })], '/competitors/suggestions?business=b2');
    const form = await add();
    fireEvent.change(form.getByRole('textbox', { name: /^What to do/ }), { target: { value: ' Open a Noida pod ' } });
    fireEvent.change(form.getByRole('textbox', { name: 'Details' }), { target: { value: 'With Playo’s old venue' } });
    fireEvent.mouseDown(form.getByRole('combobox', { name: 'Area' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Partnership' }));
    fireEvent.click(form.getByTestId('suggestion-submit'));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Saved', 'success'));
    expect(asked).toEqual([{ input: { business_id: 'b2', title: 'Open a Noida pod', detail: 'With Playo’s old venue', area: 'PARTNERSHIP', impact: 'MEDIUM', effort: 'MEDIUM' } }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(listed).toHaveLength(2));
  });

  it('needs what to do', async () => {
    const asked: Asked = [];
    open([suggestionsMock(), createSuggestionMock(undefined, { asked })]);
    const form = await add();
    fireEvent.click(form.getByTestId('suggestion-submit'));
    expect(await form.findByText('Say what to do in at least 3 characters.')).toBeInTheDocument();
    expect(form.getByRole('textbox', { name: /^What to do/ })).toHaveAttribute('aria-invalid', 'true');
    expect(asked).toEqual([]);
  });

  it('keeps what was typed when it is refused, and can be cancelled', async () => {
    open([suggestionsMock(), createSuggestionMock(undefined, { failWith: 'There is already one' })]);
    const form = await add();
    fireEvent.change(form.getByRole('textbox', { name: /^What to do/ }), { target: { value: 'Open a Noida pod' } });
    fireEvent.click(form.getByTestId('suggestion-submit'));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('There is already one', 'error'));
    expect(form.getByRole('textbox', { name: /^What to do/ })).toHaveValue('Open a Noida pod');
    fireEvent.click(form.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
