import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import { useLeadsView } from '@/features/wa-leads/viewStore';
import * as docs from '@/graphql/userLeads';
import * as ops from '@/graphql/waOps';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { UserLeadsScreen } from '../user-leads/UserLeadsScreen';
import { FilterRule } from '../user-leads/filter/FilterRule';
import { dayEdge } from '../user-leads/filter/RuleValue';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: undefined }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** The advanced filter builder: rules, groups, the live count, Ask AI and saving it as a list. */

const request = gqlRequest as jest.Mock;
const EMPTY_FACETS = {
  cities: [
    { value: 'Pune', label: 'Pune', count: 3 },
    { value: 'Lucknow', label: 'Lucknow', count: 8 },
  ],
  areas: [],
  states: [],
  countries: [],
  user_types: [],
  languages: [],
  tags: [],
  groups: [{ value: 'g1@g.us', label: 'Runners', count: 4 }],
  communities: [],
  stages: [],
};
type Handler = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const lastAdvanced = () => callsTo(docs.CrmAppUserLeadsDocument).at(-1)?.[1].input.advanced;
const lastCounted = () => callsTo(docs.CrmAppCountUserLeadsDocument).at(-1)?.[1].query;
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const choose = async (picker: string, value: string) => {
  await press(picker);
  await press(`${picker}-${value}`);
};
const SLOW = { timeout: 3000 };
const openFilter = async () => {
  renderWithTheme(<UserLeadsScreen />);
  await screen.findByText(/No WhatsApp leads yet/, {}, SLOW);
  await press('wa-leads-filters');
  await screen.findByTestId('wa-filter-sheet');
};

beforeEach(() => {
  jest.clearAllMocks();
  useLeadsView.getState().clear();
  answers = new Map<unknown, Handler>([
    [docs.CrmAppUserLeadsDocument, () => ({ waUserLeads: { total: 0, items: [] } })],
    [docs.CrmAppUserLeadFacetsDocument, () => ({ waLeadFacets: EMPTY_FACETS })],
    [docs.CrmAppCountUserLeadsDocument, () => ({ waCountLeads: 12 })],
    [
      ops.CrmAppWaLeadListsDocument,
      () => ({
        waLeadLists: [
          {
            id: 'l1',
            name: 'Campaign',
            description: '',
            kind: 'MANUAL',
            leads_count: 2,
            sendable_count: 1,
            updated_at: null,
            filter: null,
          },
        ],
      }),
    ],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

describe('The lead filter', () => {
  it('builds a rule, counts who matches, applies it and says it in words', async () => {
    await openFilter();
    expect(screen.getByTestId('wa-filter-count')).toHaveTextContent(
      'Finish a rule to see how many leads match.',
    );
    expect(screen.getByTestId('wa-filter-apply')).toBeDisabled();
    fireEvent.press(screen.getByTestId('wa-rule-values-option-Lucknow'));
    expect(screen.getByTestId('wa-filter-count')).toHaveTextContent('Counting…');
    expect(await screen.findByText('12 leads match.', {}, SLOW)).toBeOnTheScreen();
    expect(lastCounted()).toEqual({
      advanced: {
        match: 'ALL',
        rules: [{ field: 'city', op: 'in', value: null, values: ['Lucknow'] }],
        groups: [],
      },
      list_id: null,
    });
    await press('wa-filter-apply');
    await waitFor(
      () =>
        expect(lastAdvanced()).toMatchObject({
          rules: [{ field: 'city', op: 'in', values: ['Lucknow'] }],
        }),
      SLOW,
    );
    expect(screen.getByText('City is any of Lucknow')).toBeOnTheScreen();
    expect(screen.getByText('Filters, 1 on')).toBeOnTheScreen();
    await press('wa-summary-rule-0');
    await waitFor(() => expect(lastAdvanced()).toBeNull(), SLOW);
    expect(screen.queryByTestId('wa-filter-summary')).toBeNull();
  });

  it('offers the editor each kind of rule needs', async () => {
    (DateTimePickerAndroid.open as jest.Mock).mockImplementation(
      ({ onChange }: { onChange: (e: { type: string }, d?: Date) => void }) =>
        onChange({ type: 'set' }, new Date(2026, 10, 20, 15)),
    );
    await openFilter();
    const rule = 'wa-filter-root-rule-0';
    // A code: one of its values, nothing else can be typed.
    await press(`${rule}-field`);
    fireEvent.changeText(screen.getByTestId(`${rule}-field-search`), 'stage');
    expect(screen.queryByTestId(`${rule}-field-city`)).toBeNull();
    await press(`${rule}-field-stage`);
    expect(screen.queryByTestId('wa-rule-values-add')).toBeNull();
    fireEvent.press(screen.getByTestId('wa-rule-values-option-REPLIED'));
    expect(screen.getByTestId('wa-filter-apply')).toBeEnabled();
    // Text that contains something.
    await choose(`${rule}-op`, 'contains');
    expect(screen.getByTestId('wa-filter-apply')).toBeDisabled();
    await choose('wa-rule-value', 'CONTACTED');
    expect(screen.getByTestId('wa-filter-apply')).toBeEnabled();
    // A yes or no asks for nothing more.
    await choose(`${rule}-field`, 'has_replied');
    expect(screen.queryByTestId('wa-rule-value')).toBeNull();
    expect(screen.getByTestId('wa-filter-apply')).toBeEnabled();
    // Numbers: one, then two.
    await choose(`${rule}-field`, 'messages_sent');
    fireEvent.changeText(screen.getByTestId('wa-rule-value'), '3');
    await choose(`${rule}-op`, 'between');
    expect(screen.getByTestId('wa-filter-apply')).toBeDisabled();
    fireEvent.changeText(screen.getByTestId('wa-rule-from'), '1');
    fireEvent.changeText(screen.getByTestId('wa-rule-to'), '5');
    expect(screen.getByTestId('wa-filter-apply')).toBeEnabled();
    // AI confidence is 0 to 1, so a number takes a decimal, with a point whatever the keyboard writes.
    await choose(`${rule}-field`, 'ai_confidence');
    expect(screen.getByTestId('wa-rule-value')).toHaveProp('keyboardType', 'decimal-pad');
    fireEvent.changeText(screen.getByTestId('wa-rule-value'), '0,75');
    expect(screen.getByTestId('wa-rule-value')).toHaveProp('value', '0.75');
    // Dates: a number of days, then a day as the moment it starts or ends.
    await choose(`${rule}-field`, 'imported_at');
    expect(screen.getByTestId('wa-rule-days')).toHaveProp('keyboardType', 'number-pad');
    fireEvent.changeText(screen.getByTestId('wa-rule-days'), '7');
    expect(screen.getByTestId('wa-filter-apply')).toBeEnabled();
    await choose(`${rule}-op`, 'lte');
    await press('wa-rule-value');
    await press('wa-filter-apply');
    await waitFor(
      () =>
        expect(lastAdvanced()?.rules[0]).toMatchObject({
          field: 'imported_at',
          op: 'lte',
          value: new Date(2026, 10, 20, 23, 59, 59, 999).toISOString(),
        }),
      SLOW,
    );
    expect(dayEdge(null, 'start')).toBe('');
    expect(dayEdge(new Date(2026, 10, 20, 15), 'start')).toBe(new Date(2026, 10, 20).toISOString());
  });

  it('keeps what was picked when the new condition takes the same', async () => {
    await openFilter();
    fireEvent.press(screen.getByTestId('wa-rule-values-option-Lucknow'));
    await choose('wa-filter-root-rule-0-op', 'not_in');
    expect(screen.getByTestId('wa-rule-values-picked-Lucknow')).toBeOnTheScreen();
    await press('wa-filter-apply');
    await waitFor(
      () =>
        expect(lastAdvanced()).toMatchObject({
          rules: [{ field: 'city', op: 'not_in', values: ['Lucknow'] }],
        }),
      SLOW,
    );
    expect(screen.getByText('City is none of Lucknow')).toBeOnTheScreen();
  });

  it('offers nothing to pick where no values are known, and takes typed text instead', async () => {
    answers.set(docs.CrmAppUserLeadFacetsDocument, () => {
      throw new Error('facets down');
    });
    await openFilter();
    // The city's values could not be read.
    expect(screen.queryByTestId(/^wa-rule-values-option-/)).toBeNull();
    // A name has no list of values at all.
    await choose('wa-filter-root-rule-0-field', 'name');
    expect(screen.queryByTestId(/^wa-rule-values-option-/)).toBeNull();
    fireEvent.changeText(screen.getByTestId('wa-rule-values-input'), 'Asha');
    await press('wa-rule-values-add');
    await press('wa-filter-apply');
    await waitFor(
      () =>
        expect(lastAdvanced()).toMatchObject({
          rules: [{ field: 'name', op: 'in', values: ['Asha'] }],
        }),
      SLOW,
    );
  });

  it('draws nothing for a rule on a field this build does not know', () => {
    renderWithTheme(
      <FilterRule
        rule={{ id: 'r1', field: 'made_up', op: 'in' }}
        facets={null}
        onChange={jest.fn()}
        onRemove={jest.fn()}
        testID="rule"
      />,
    );
    expect(screen.queryByTestId('rule')).toBeNull();
    expect(screen.queryByTestId('rule-remove')).toBeNull();
  });

  it('keeps the count of the filter on screen when an older count answers late', async () => {
    const asked: { resolve: (value: unknown) => void; reject: (reason: Error) => void }[] = [];
    answers.set(
      docs.CrmAppCountUserLeadsDocument,
      () => new Promise((resolve, reject) => asked.push({ resolve, reject })),
    );
    const counted = (times: number) => waitFor(() => expect(asked).toHaveLength(times), SLOW);
    await openFilter();
    fireEvent.press(screen.getByTestId('wa-rule-values-option-Lucknow'));
    await counted(1);
    fireEvent.press(screen.getByTestId('wa-rule-values-option-Pune'));
    await counted(2);
    fireEvent.press(screen.getByTestId('wa-rule-values-picked-Lucknow'));
    await counted(3);
    await act(async () => asked[2]?.resolve({ waCountLeads: 3 }));
    expect(screen.getByTestId('wa-filter-count')).toHaveTextContent('3 leads match.');
    await act(async () => asked[0]?.resolve({ waCountLeads: 99 }));
    await act(async () => asked[1]?.reject(new Error('Too slow')));
    expect(screen.getByTestId('wa-filter-count')).toHaveTextContent('3 leads match.');
    expect(screen.queryByTestId('wa-filter-count-error')).toBeNull();
  });

  it('keeps typed text, finds a group by name, and nests groups up to the limit', async () => {
    await openFilter();
    fireEvent.changeText(screen.getByTestId('wa-rule-values-input'), 'Kanpur');
    fireEvent(screen.getByTestId('wa-rule-values-input'), 'blur');
    expect(screen.getByText('Kanpur')).toBeOnTheScreen();
    await press('wa-filter-add-group');
    const nested = 'wa-filter-group-0-rule-0';
    await choose(`${nested}-field`, 'source_group_jids');
    fireEvent.press(screen.getByTestId('wa-rule-values-option-g1@g.us'));
    expect(screen.getByTestId('wa-filter-group-0-ANY')).toBeChecked();
    await press('wa-filter-group-0-ALL');
    await press('wa-filter-group-0-add');
    expect(screen.getByTestId('wa-filter-group-0-rule-1')).toBeOnTheScreen();
    await press('wa-filter-group-0-rule-1-remove');
    await press('wa-filter-root-ANY');
    await press('wa-filter-apply');
    await waitFor(
      () =>
        expect(lastAdvanced()).toMatchObject({
          match: 'ANY',
          rules: [{ field: 'city', values: ['Kanpur'] }],
          groups: [{ match: 'ALL', rules: [{ field: 'source_group_jids', values: ['g1@g.us'] }] }],
        }),
      SLOW,
    );
    expect(screen.getByText('Match any')).toBeOnTheScreen();
    expect(screen.getByText('All of: Group is any of Runners')).toBeOnTheScreen();
    // A filter that matches any of several groups has no room for the chips.
    expect(screen.getByTestId('wa-quick-off')).toBeOnTheScreen();
    await press('wa-summary-group-0');
    await waitFor(() => expect(lastAdvanced()?.groups).toEqual([]), SLOW);
    await press('wa-summary-clear');
    await waitFor(() => expect(lastAdvanced()).toBeNull(), SLOW);

    await press('wa-leads-filters');
    await press('wa-filter-root-rule-0-remove');
    expect(screen.getByText('No rules here yet.')).toBeOnTheScreen();
    for (let i = 0; i < 5; i += 1) await press('wa-filter-add-group');
    expect(screen.getByTestId('wa-filter-add-group')).toBeDisabled();
    await press('wa-filter-group-4-remove');
    expect(screen.queryByTestId('wa-filter-group-4')).toBeNull();
    await press('wa-filter-clear');
    expect(screen.queryByTestId('wa-filter-sheet')).toBeNull();
  });

  it('turns a sentence into rules and says what they mean', async () => {
    answers.set(docs.CrmAppAiFilterUserLeadsDocument, () => ({
      waAiFilter: {
        explanation: 'Parents in Lucknow.',
        matches: 4,
        filter: {
          match: 'ALL',
          rules: [
            { field: 'city', op: 'eq', value: 'Lucknow', values: null },
            { field: 'made_up', op: 'in', value: null, values: ['x'] },
          ],
          groups: [],
        },
      },
    }));
    await openFilter();
    await press('wa-ask-submit');
    expect(await screen.findByText('Say who you are looking for.')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('wa-ask-prompt'), 'Parents in Lucknow');
    await press('wa-ask-submit');
    expect(callsTo(docs.CrmAppAiFilterUserLeadsDocument)[0]?.[1]).toEqual({
      prompt: 'Parents in Lucknow',
    });
    expect(await screen.findByTestId('wa-ask-answer')).toHaveTextContent(
      /Parents in Lucknow\. 4 leads match\./,
    );
    // Only fields this build knows; the operator AI used stays offered.
    expect(screen.queryByTestId('wa-filter-root-rule-1')).toBeNull();
    expect(screen.getByTestId('wa-rule-value')).toHaveProp('value', 'Lucknow');
    await press('wa-filter-root-rule-0-op');
    expect(screen.getByTestId('wa-filter-root-rule-0-op-eq')).toBeChecked();
    answers.set(docs.CrmAppAiFilterUserLeadsDocument, () => {
      throw new Error('AI is off');
    });
    await press('wa-filter-root-rule-0-op-sheet-close');
    await press('wa-ask-submit');
    expect(await screen.findByTestId('wa-ask-error')).toHaveTextContent(/AI is off/);
  });

  it('saves the filter as a list, and shows why the count or the save failed', async () => {
    answers.set(docs.CrmAppCountUserLeadsDocument, () => {
      throw new Error('Too slow');
    });
    answers.set(docs.CrmAppSaveUserLeadListDocument, () => {
      throw new Error('That name is taken');
    });
    await openFilter();
    fireEvent.press(screen.getByTestId('wa-rule-values-option-Pune'));
    expect(await screen.findByTestId('wa-filter-count-error', {}, SLOW)).toHaveTextContent(
      /Too slow/,
    );
    await press('wa-filter-save');
    expect(screen.getByText('Save filter as a list')).toBeOnTheScreen();
    await press('wa-list-dialog-submit');
    expect(await screen.findByText('Enter a name.')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('wa-list-name'), ' Pune people ');
    await press('wa-list-dialog-submit');
    expect(await screen.findByTestId('wa-list-dialog-error')).toHaveTextContent(
      'That name is taken',
    );
    answers.set(docs.CrmAppSaveUserLeadListDocument, () => ({
      waSaveLeadList: { id: 'l9', name: 'Pune people' },
    }));
    await press('wa-list-dialog-submit');
    expect(callsTo(docs.CrmAppSaveUserLeadListDocument).at(-1)?.[1]).toEqual({
      id: null,
      input: {
        name: 'Pune people',
        description: '',
        kind: 'SMART',
        filter: {
          match: 'ALL',
          rules: [{ field: 'city', op: 'in', value: null, values: ['Pune'] }],
          groups: [],
        },
      },
    });
    expect(await screen.findByTestId('wa-filter-saved')).toHaveTextContent(
      /List “Pune people” saved/,
    );
    await press('wa-filter-sheet-close');
  });

  it('goes back to the filter when saving it as a list is cancelled', async () => {
    await openFilter();
    fireEvent.press(screen.getByTestId('wa-rule-values-option-Pune'));
    await press('wa-filter-save');
    expect(screen.getByTestId('wa-list-dialog')).toBeOnTheScreen();
    await press('wa-list-dialog-cancel');
    expect(screen.queryByTestId('wa-list-dialog')).toBeNull();
    expect(screen.queryByTestId('wa-filter-saved')).toBeNull();
    expect(screen.getByTestId('wa-rule-values-picked-Pune')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppSaveUserLeadListDocument)).toHaveLength(0);
  });

  it('counts inside the open list, names it, and closes it', async () => {
    useLeadsView.getState().openList('l1');
    renderWithTheme(<UserLeadsScreen />);
    expect(await screen.findByText('List: Campaign', {}, SLOW)).toBeOnTheScreen();
    await waitFor(
      () =>
        expect(callsTo(docs.CrmAppUserLeadsDocument)[0]?.[1].input).toMatchObject({
          list_id: 'l1',
        }),
      SLOW,
    );
    await press('wa-leads-filters');
    fireEvent.press(await screen.findByTestId('wa-rule-values-option-Pune'));
    await waitFor(() => expect(lastCounted()).toMatchObject({ list_id: 'l1' }), SLOW);
    await press('wa-filter-sheet-close');
    await press('wa-summary-list');
    await waitFor(
      () =>
        expect(callsTo(docs.CrmAppUserLeadsDocument).at(-1)?.[1].input).toMatchObject({
          list_id: null,
        }),
      SLOW,
    );
    act(() => useLeadsView.getState().openList('gone'));
    expect(screen.getByText('List: A list')).toBeOnTheScreen();
  });
});
