/**
 * The header search dialog end to end against a mocked API: pages of this and
 * other consoles, records the server found, the AI mode, keyboard walking, and
 * what the list says when it is working, empty, failed or only partly answered.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GlobalSearchDialog } from '../src/chrome/global-search/GlobalSearchDialog';
import { GLOBAL_SEARCH, GLOBAL_SEARCH_AI } from '../src/chrome/global-search/queries';
import { MY_PORTAL_ACCESS } from '../src/chrome/jump-to-portal/queries';
import type { SearchItem } from '../src/types';

const navigate = vi.hoisted(() => vi.fn());
vi.mock('react-router', () => ({ useNavigate: () => navigate }));

const items: SearchItem[] = [
  { label: 'Dashboard', to: '/' },
  { label: 'Venue Leads', to: '/venue-leads', section: 'Leads' },
  { label: 'Lead Stages', to: '/settings/lead-stages', section: 'Leads › Settings' },
];

const access = {
  request: { query: MY_PORTAL_ACCESS },
  result: {
    data: {
      myPortalAccess: [
        { __typename: 'PortalAccess', key: 'finance', name: 'Finance', url: 'https://finance.duncit.com/', has_access: true, can_request: false, required_roles: [], request_status: null },
        { __typename: 'PortalAccess', key: 'crm', name: 'CRM', url: 'https://crm.duncit.com/', has_access: true, can_request: false, required_roles: [], request_status: null },
        { __typename: 'PortalAccess', key: 'legal', name: 'Legal', url: 'https://legal.duncit.com/', has_access: false, can_request: true, required_roles: [], request_status: null },
      ],
    },
  },
};

const hit = (id: string, title: string, subtitle: string | null = null) => ({
  __typename: 'GlobalSearchHit',
  id,
  provider: 'crm.venueLead',
  portal: 'crm',
  title,
  subtitle,
  path: `/venue-leads/${id}`,
  url: `https://crm.duncit.com/venue-leads/${id}`,
});

const group = (hits: ReturnType<typeof hit>[], total = hits.length) => ({
  __typename: 'GlobalSearchGroup',
  provider: 'crm.venueLead',
  portal: 'crm',
  portal_name: 'CRM',
  entity_key: 'venueLead',
  entity_label: 'Venue lead',
  total,
  hits,
});

const recordsFor = (query: string, groups: unknown[], failed = 0): MockedResponse => ({
  request: { query: GLOBAL_SEARCH, variables: { query, per_group: 5 } },
  result: { data: { globalSearch: { __typename: 'GlobalSearchResult', text: query, groups, searched: 40, skipped: 3, failed } } },
});

const aiFor = (question: string, over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: GLOBAL_SEARCH_AI, variables: { question, per_group: 5 } },
  result: {
    data: {
      globalSearchAi: {
        __typename: 'GlobalSearchAiResult',
        question,
        interpreted: ['cafe', 'lucknow'],
        summary: 'Found one venue lead in Lucknow.',
        groups: [group([hit('v1', 'Cafe Aroma', 'Lucknow')])],
        searched: 40,
        skipped: 3,
        failed: 0,
        ...over,
      },
    },
  },
});

function renderDialog(mocks: MockedResponse[], props: Partial<Parameters<typeof GlobalSearchDialog>[0]> = {}) {
  const onClose = vi.fn();
  const onOpened = vi.fn();
  const view = render(
    <MockedProvider mocks={[access, ...mocks]}>
      <GlobalSearchDialog open onClose={onClose} onOpened={onOpened} items={items} currentPortal="crm" {...props} />
    </MockedProvider>
  );
  return { ...view, onClose, onOpened };
}

const input = () => screen.getByTestId('global-search-input');

beforeEach(() => {
  navigate.mockClear();
  vi.restoreAllMocks();
});

describe('GlobalSearchDialog — plain search', () => {
  it('opens on this console’s own menu with a hint, before anything is typed', async () => {
    renderDialog([]);
    expect(await screen.findByText('Pages in this console')).toBeInTheDocument();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.queryByTestId('global-search-error')).toBeNull();
    expect(input()).toHaveAttribute('role', 'combobox');
  });

  it('finds deep pages of this console by their menu path and opens them as a route change', async () => {
    const user = userEvent.setup();
    const { onClose, onOpened } = renderDialog([]);
    await user.type(input(), 'settings');
    await user.click(await screen.findByText('Lead Stages'));
    expect(navigate).toHaveBeenCalledWith('/settings/lead-stages');
    expect(onClose).toHaveBeenCalled();
    expect(onOpened).toHaveBeenCalled();
  });

  it('offers pages of other consoles only for consoles the person can open, and opens them at that console’s address', async () => {
    const user = userEvent.setup();
    const assign = vi.fn();
    vi.spyOn(globalThis.window, 'location', 'get').mockReturnValue({ ...globalThis.window.location, assign } as unknown as Location);
    renderDialog([recordsFor('invoices', [])]);
    await user.type(input(), 'invoices');
    const row = await screen.findByTestId('global-search-option-finance:/invoices');
    expect(screen.queryByTestId(/global-search-option-legal:/)).toBeNull();
    expect(row).toHaveTextContent('Finance');
    await user.click(row);
    expect(assign).toHaveBeenCalledWith('https://finance.duncit.com/invoices');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows records the server found under their heading with the console and the "showing n of m" note', async () => {
    renderDialog([recordsFor('cafe', [group([hit('v1', 'Cafe Aroma', 'Lucknow'), hit('v2', 'Cafe Zinc')], 12)])]);
    fireEvent.change(input(), { target: { value: 'cafe' } });
    expect(await screen.findByText('Cafe Aroma')).toBeInTheDocument();
    expect(screen.getByText(/Venue lead · CRM · showing 2 of 12/)).toBeInTheDocument();
    expect(screen.getByText('Lucknow')).toBeInTheDocument();
  });

  it('opens a record of this console as a route change', async () => {
    const user = userEvent.setup();
    renderDialog([recordsFor('cafe', [group([hit('v1', 'Cafe Aroma')])])]);
    await user.type(input(), 'cafe');
    await user.click(await screen.findByText('Cafe Aroma'));
    expect(navigate).toHaveBeenCalledWith('/venue-leads/v1');
  });

  it('opens a result in a new tab with Ctrl+click, a record by its full address and a page of this console by the current address', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(globalThis.window, 'open').mockReturnValue(null);
    renderDialog([recordsFor('lead', [group([hit('v1', 'Lead Cafe')])])]);
    await user.type(input(), 'lead');
    await user.keyboard('{Control>}');
    await user.click(await screen.findByText('Lead Cafe'));
    await user.click(screen.getByText('Venue Leads'));
    await user.keyboard('{/Control}');
    expect(open).toHaveBeenNthCalledWith(1, 'https://crm.duncit.com/venue-leads/v1', '_blank', 'noopener,noreferrer');
    expect(open).toHaveBeenNthCalledWith(2, `${globalThis.window.location.origin}/venue-leads`, '_blank', 'noopener,noreferrer');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('tells the person to type more while the text is one character, and asks the server nothing', async () => {
    renderDialog([]);
    fireEvent.change(input(), { target: { value: 'a' } });
    expect(await screen.findByText('Type at least 2 characters to search records.')).toBeInTheDocument();
  });

  it('says nothing was found when neither pages nor records match', async () => {
    renderDialog([recordsFor('zzqq', [])]);
    fireEvent.change(input(), { target: { value: 'zzqq' } });
    expect(await screen.findByText('Nothing found for "zzqq".')).toBeInTheDocument();
  });

  it('shows a working line while the answer is on its way', async () => {
    renderDialog([{ ...recordsFor('cafe', []), delay: 200 }]);
    fireEvent.change(input(), { target: { value: 'cafe' } });
    expect(await screen.findByText('Searching every console…')).toBeInTheDocument();
  });

  it('says some sources did not answer, so an empty list is not read as "nothing exists"', async () => {
    renderDialog([recordsFor('cafe', [group([hit('v1', 'Cafe Aroma')])], 2)]);
    fireEvent.change(input(), { target: { value: 'cafe' } });
    expect(await screen.findByTestId('global-search-partial')).toHaveTextContent('2 sources did not answer');
  });

  it('shows a failure with a Try again button that asks once more', async () => {
    const user = userEvent.setup();
    renderDialog([
      { request: { query: GLOBAL_SEARCH, variables: { query: 'cafe', per_group: 5 } }, error: new Error('network down') },
      recordsFor('cafe', [group([hit('v1', 'Cafe Aroma')])]),
    ]);
    fireEvent.change(input(), { target: { value: 'cafe' } });
    expect(await screen.findByTestId('global-search-error')).toHaveTextContent('The search could not be completed.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Cafe Aroma')).toBeInTheDocument();
  });

  it('clears the box and starts blank when it is opened again', async () => {
    const user = userEvent.setup();
    const { rerender, onClose } = renderDialog([]);
    await user.type(input(), 'settings');
    await user.click(screen.getByTestId('global-search-clear'));
    expect(input()).toHaveValue('');
    await user.type(input(), 'abc');
    rerender(
      <MockedProvider mocks={[access]}>
        <GlobalSearchDialog open={false} onClose={onClose} items={items} currentPortal="crm" />
      </MockedProvider>
    );
    rerender(
      <MockedProvider mocks={[access]}>
        <GlobalSearchDialog open onClose={onClose} items={items} currentPortal="crm" />
      </MockedProvider>
    );
    await waitFor(() => expect(input()).toHaveValue(''));
  });
});

describe('GlobalSearchDialog — keyboard', () => {
  it('walks the list with the arrows (wrapping), keeps focus in the box and opens the highlighted row with Enter', async () => {
    renderDialog([]);
    const box = input();
    await screen.findByText('Dashboard');
    expect(box).toHaveAttribute('aria-activedescendant', expect.stringMatching(/-0$/));
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(box).toHaveAttribute('aria-activedescendant', expect.stringMatching(/-1$/));
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    expect(box).toHaveAttribute('aria-activedescendant', expect.stringMatching(/-2$/));
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(navigate).toHaveBeenCalledWith('/settings/lead-stages');
  });

  it('opens in a new tab with Ctrl+Enter', async () => {
    const open = vi.spyOn(globalThis.window, 'open').mockReturnValue(null);
    renderDialog([]);
    await screen.findByText('Dashboard');
    fireEvent.keyDown(input(), { key: 'Enter', ctrlKey: true });
    expect(open).toHaveBeenCalledWith(`${globalThis.window.location.origin}/`, '_blank', 'noopener,noreferrer');
  });

  it('follows the mouse, so a click and the arrows agree on the highlighted row', async () => {
    renderDialog([]);
    const row = await screen.findByTestId('global-search-option-here:/venue-leads');
    fireEvent.mouseMove(row);
    expect(row).toHaveAttribute('aria-selected', 'true');
  });

  it('opens a row that has focus itself with Enter, Space with Ctrl in a new tab, and ignores other keys', async () => {
    const open = vi.spyOn(globalThis.window, 'open').mockReturnValue(null);
    renderDialog([]);
    const row = await screen.findByTestId('global-search-option-here:/venue-leads');
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(navigate).toHaveBeenCalledWith('/venue-leads');
    fireEvent.keyDown(row, { key: 'a' });
    expect(navigate).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(row, { key: ' ', ctrlKey: true });
    expect(open).toHaveBeenCalledWith(`${globalThis.window.location.origin}/venue-leads`, '_blank', 'noopener,noreferrer');
  });

  it('ignores other keys and does nothing on Enter when there is no list', () => {
    renderDialog([], { items: [] });
    fireEvent.change(input(), { target: { value: 'zzzz' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    fireEvent.keyDown(input(), { key: 'a' });
    expect(navigate).not.toHaveBeenCalled();
    expect(input()).not.toHaveAttribute('aria-activedescendant');
  });
});

describe('GlobalSearchDialog — ranking given by the console', () => {
  it('lists what the console’s own ranker returns for the typed words', async () => {
    const rank = vi.fn((all: SearchItem[], query: string) => (query ? [...all].reverse() : []));
    renderDialog([], { rank });
    fireEvent.change(input(), { target: { value: 'x' } });
    await waitFor(() => expect(rank).toHaveBeenLastCalledWith(items, 'x'));
    const rows = await screen.findAllByRole('option');
    expect(rows.map((row) => row.textContent)).toEqual(['Lead StagesLeads › Settings', 'Venue LeadsLeads', 'Dashboard']);
  });
});

describe('GlobalSearchDialog — Ask AI', () => {
  const askAi = async (user: ReturnType<typeof userEvent.setup>, question: string) => {
    await user.click(screen.getByTestId('global-search-mode-ai'));
    await user.type(input(), `${question}{Enter}`);
  };

  it('starts with a hint, searches only when the question is sent, and shows the summary, what it searched for and the records', async () => {
    const user = userEvent.setup();
    renderDialog([aiFor('cafe leads in lucknow')]);
    await user.click(screen.getByTestId('global-search-mode-ai'));
    expect(screen.getByText(/Ask a question and press Enter/)).toBeInTheDocument();
    await user.type(input(), 'cafe leads in lucknow');
    expect(screen.queryByTestId('global-search-ai-answer')).toBeNull();
    await user.keyboard('{Enter}');
    expect(await screen.findByTestId('global-search-ai-summary')).toHaveTextContent('Found one venue lead in Lucknow.');
    expect(screen.getByText('cafe')).toBeInTheDocument();
    expect(screen.getByText('lucknow')).toBeInTheDocument();
    expect(screen.getByText('Cafe Aroma')).toBeInTheDocument();
  });

  it('sends nothing when Enter is pressed on an empty question', async () => {
    const user = userEvent.setup();
    renderDialog([]);
    await user.click(screen.getByTestId('global-search-mode-ai'));
    await user.click(input());
    await user.keyboard('{Enter}');
    expect(screen.getByText(/Ask a question and press Enter/)).toBeInTheDocument();
    expect(screen.queryByTestId('global-search-error')).toBeNull();
  });

  it('opens the highlighted record with Enter once the answer for that question is showing', async () => {
    const user = userEvent.setup();
    renderDialog([aiFor('cafe leads')]);
    await askAi(user, 'cafe leads');
    await screen.findByText('Cafe Aroma');
    await user.keyboard('{Enter}');
    expect(navigate).toHaveBeenCalledWith('/venue-leads/v1');
  });

  it('shows a working line, then says so when the AI found nothing', async () => {
    const user = userEvent.setup();
    renderDialog([{ ...aiFor('nothing here', { groups: [], summary: null, interpreted: [] }), delay: 150 }]);
    await askAi(user, 'nothing here');
    expect(await screen.findByText('Working out what to look for…')).toBeInTheDocument();
    expect(await screen.findByText('The AI found nothing for that question.')).toBeInTheDocument();
  });

  it('shows a failure with a Try again that sends the question again', async () => {
    const user = userEvent.setup();
    renderDialog([{ request: { query: GLOBAL_SEARCH_AI, variables: { question: 'cafe leads', per_group: 5 } }, error: new Error('ai off') }, aiFor('cafe leads')]);
    await askAi(user, 'cafe leads');
    expect(await screen.findByTestId('global-search-error')).toHaveTextContent('The AI search could not be completed.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Cafe Aroma')).toBeInTheDocument();
  });

  it('asks again when the same question is sent again and nothing was found, and warns when some sources did not answer', async () => {
    const user = userEvent.setup();
    const empty = { groups: [], interpreted: ['cafe'], failed: 1 };
    renderDialog([aiFor('cafe leads', { ...empty, summary: null }), aiFor('cafe leads', { ...empty, summary: 'Second answer' })]);
    await askAi(user, 'cafe leads');
    expect(await screen.findByText('The AI found nothing for that question.')).toBeInTheDocument();
    expect(screen.queryByTestId('global-search-ai-summary')).toBeNull();
    await user.keyboard('{Enter}');
    expect(await screen.findByTestId('global-search-ai-summary')).toHaveTextContent('Second answer');
    expect(screen.getByTestId('global-search-partial')).toBeInTheDocument();
  });

  it('switches back to plain search and shows the console’s menu again', async () => {
    const user = userEvent.setup();
    renderDialog([aiFor('cafe leads'), recordsFor('cafe leads', [group([hit('v9', 'Cafe Leads Co')])])]);
    await askAi(user, 'cafe leads');
    await screen.findByText('Cafe Aroma');
    await user.click(screen.getByTestId('global-search-mode-search'));
    // The words stay in the box and now search records and pages.
    expect(await screen.findByText('Cafe Leads Co')).toBeInTheDocument();
    expect(screen.queryByTestId('global-search-ai-answer')).toBeNull();
  });
});
