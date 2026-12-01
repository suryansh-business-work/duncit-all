import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { endOfDay, startOfDay } from 'date-fns';
import { formatDate } from '@duncit/app-settings';
import { WA_FILTER_LIMITS, type WaLeadFilter } from '@duncit/utils';
import FilterDrawer from '@/pages/user-leads/filter/FilterDrawer';
import FilterSummary from '@/pages/user-leads/filter/FilterSummary';
import { addGroup, addRule, canAddGroup, canAddRule, changeRule, fromDraft, removeGroup, removeRule, setMatch, toDraft } from '@/pages/user-leads/filter/filterDraft';
import { groupText, ruleText } from '@/pages/user-leads/filter/ruleText';
import { WA_AI_FILTER, WA_COUNT_LEADS, WA_SAVE_LIST } from '@/pages/user-leads/waLeads.gql';
import { leadFacets, listsMock } from '../fixtures/waLeads';
import { englishT } from '../helpers/englishT';
import { renderWithApollo } from '../helpers/renderWithApollo';

const { notifySuccess } = vi.hoisted(() => ({ notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess }));
vi.mock('@mui/x-date-pickers/DatePicker', async () => ({ DatePicker: (await import('../helpers/pickerStub')).PickerStub }));

const cityRule = { field: 'city', op: 'in', value: null, values: ['Lucknow'] };
const filter: WaLeadFilter = { match: 'ALL', rules: [cityRule], groups: [] };

const countVariables = vi.fn((_variables: Record<string, unknown>) => true);
const countMock = (count: number): MockedResponse => ({
  request: { query: WA_COUNT_LEADS, variables: countVariables },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: { data: { waCountLeads: count } },
});

const open = (props: Partial<Parameters<typeof FilterDrawer>[0]> = {}, mocks: MockedResponse[] = [countMock(42)]) => {
  const onApply = vi.fn();
  const onClose = vi.fn();
  renderWithApollo(<FilterDrawer open filter={null} listId="" facets={leadFacets} onApply={onApply} onClose={onClose} {...props} />, [listsMock(), ...mocks]);
  return { onApply, onClose };
};
const rules = () => screen.getAllByTestId('wa-filter-rule');
const setField = async (rule: HTMLElement, label: string) => {
  const box = within(rule).getByRole('combobox', { name: 'Field' });
  fireEvent.mouseDown(box);
  fireEvent.click(await screen.findByRole('option', { name: label }));
};
const setCondition = async (rule: HTMLElement, label: string) => {
  fireEvent.mouseDown(within(rule).getByRole('combobox', { name: 'Condition' }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: label }));
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
};
const apply = () => screen.getByRole('button', { name: 'Apply' });

beforeEach(() => {
  countVariables.mockClear();
  notifySuccess.mockClear();
});

describe('the filter being edited', () => {
  it('starts with one empty rule, and copies a filter back unchanged', () => {
    expect(fromDraft(toDraft(null))).toEqual({ match: 'ALL', rules: [{ field: 'city', op: 'in', value: null, values: null }], groups: [] });
    const nested: WaLeadFilter = { ...filter, groups: [{ match: 'ANY', rules: [cityRule] }] };
    expect(fromDraft(toDraft(nested))).toEqual(nested);
  });

  it('changes, adds and removes rules in the group they belong to', () => {
    const start = addGroup(toDraft(filter));
    const groupId = start.groups[0].id;
    const changed = changeRule(start, groupId, { ...start.groups[0].rules[0], op: 'contains', value: 'Pune' });
    expect(fromDraft(changed).groups[0].rules[0]).toMatchObject({ op: 'contains', value: 'Pune' });
    expect(fromDraft(changed).rules).toEqual([cityRule]);
    expect(fromDraft(addRule(changed, groupId)).groups[0].rules).toHaveLength(2);
    expect(fromDraft(removeRule(changed, groupId, changed.groups[0].rules[0].id)).groups[0].rules).toEqual([]);
    expect(fromDraft(setMatch(changed, changed.root.id, 'ANY')).match).toBe('ANY');
    expect(fromDraft(removeGroup(changed, groupId)).groups).toEqual([]);
  });

  it('stops at the limits of the server, counted over every group', () => {
    let draft = toDraft(filter);
    while (canAddGroup(draft)) draft = addGroup(draft);
    expect(draft.groups).toHaveLength(WA_FILTER_LIMITS.groups);
    while (canAddRule(draft)) draft = addRule(draft, draft.root.id);
    const total = draft.root.rules.length + draft.groups.reduce((sum, group) => sum + group.rules.length, 0);
    expect(total).toBe(WA_FILTER_LIMITS.rules);
  });
});

describe('a rule in words', () => {
  const t = englishT();
  it('names groups, dates and codes instead of their stored values', () => {
    expect(ruleText({ field: 'source_group_jids', op: 'in', values: ['g1@g.us'] }, t, leadFacets)).toBe('Group is any of Weekend Treks');
    expect(ruleText({ field: 'source_group_jids', op: 'in', values: ['g1@g.us'] }, t, null)).toBe('Group is any of g1@g.us');
    expect(ruleText({ field: 'imported_at', op: 'gte', value: '2026-11-01T00:00:00.000Z' }, t, null)).toBe(`Added on is on or after ${formatDate('2026-11-01T00:00:00.000Z')}`);
    expect(ruleText({ field: 'imported_at', op: 'last_days', value: '7' }, t, null)).toBe('Added on is in the last (days) 7');
    expect(ruleText({ field: 'stage', op: 'in', values: ['REPLIED'] }, t, null)).toBe('Stage is any of Replied');
    expect(ruleText({ field: 'retired', op: 'in', values: ['x'] }, t, null)).toBe('retired');
  });

  it('says whether all or any of a group must match', () => {
    const rules = [cityRule, { field: 'has_replied', op: 'is_true' }];
    expect(groupText({ match: 'ANY', rules }, t, leadFacets)).toBe('Any of: City is any of Lucknow / Has replied is yes');
    expect(groupText({ match: 'ALL', rules }, t, leadFacets)).toBe('All of: City is any of Lucknow / Has replied is yes');
  });
});

describe('FilterDrawer', () => {
  it('cannot apply an unfinished filter, and says what is missing', async () => {
    open();
    expect(screen.getByTestId('wa-filter-count')).toHaveTextContent('Finish a rule to see how many leads match.');
    expect(apply()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save as list' })).toBeDisabled();
    expect(countVariables).not.toHaveBeenCalled();
  });

  it('picks values with their counts, shows how many leads match, and applies', async () => {
    const { onApply } = open({ listId: 'm1' });
    const values = within(rules()[0]).getByRole('combobox', { name: 'Values' });
    fireEvent.mouseDown(values);
    fireEvent.click(await screen.findByRole('option', { name: 'Lucknow (12)' }));
    expect(screen.getByTestId('wa-filter-count')).toHaveTextContent('Counting…');
    await waitFor(() => expect(screen.getByTestId('wa-filter-count')).toHaveTextContent('42 leads match.'));
    expect(countVariables).toHaveBeenLastCalledWith({ query: { advanced: { match: 'ALL', rules: [cityRule], groups: [] }, list_id: 'm1' } });
    fireEvent.click(apply());
    expect(onApply).toHaveBeenCalledWith({ match: 'ALL', rules: [cityRule], groups: [] });
  });

  it('keeps a typed value that is not among the known ones, even without Enter', async () => {
    const { onApply } = open();
    const values = within(rules()[0]).getByRole('combobox', { name: 'Values' });
    fireEvent.change(values, { target: { value: ' Kanpur ' } });
    fireEvent.blur(values);
    fireEvent.click(apply());
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ rules: [{ ...cityRule, values: ['Kanpur'] }] }));
  });

  it('takes any text for a field whose known values are not listed or not read yet', async () => {
    const { onApply } = open({ facets: null });
    const type = (text: string) => {
      const values = within(rules()[0]).getByRole('combobox', { name: 'Values' });
      fireEvent.mouseDown(values);
      expect(screen.queryByRole('option')).toBeNull();
      fireEvent.change(values, { target: { value: text } });
      fireEvent.blur(values);
      fireEvent.click(apply());
    };
    type('Pune');
    expect(onApply.mock.lastCall?.[0].rules).toEqual([{ ...cityRule, values: ['Pune'] }]);
    await setField(rules()[0], 'Notes');
    type('likes treks');
    expect(onApply.mock.lastCall?.[0].rules).toEqual([{ field: 'notes', op: 'in', value: null, values: ['likes treks'] }]);
  });

  it('looks for a part of a text field', async () => {
    const { onApply } = open();
    await setField(rules()[0], 'Name');
    await setCondition(rules()[0], 'contains');
    const box = within(rules()[0]).getByRole('textbox', { name: 'Value' });
    expect(box).toHaveAttribute('type', 'text');
    fireEvent.change(box, { target: { value: 'asha' } });
    fireEvent.click(apply());
    expect(onApply.mock.calls[0][0].rules).toEqual([{ field: 'name', op: 'contains', value: 'asha', values: [] }]);
  });

  it('cannot apply a rule on a field that is gone, until another field is picked', async () => {
    const { onApply } = open({ filter: { match: 'ALL', rules: [{ field: 'retired', op: 'in', value: null, values: ['x'] }], groups: [] } });
    expect(within(rules()[0]).getByRole('combobox', { name: 'Field' })).toHaveValue('City');
    expect(within(rules()[0]).queryByRole('combobox', { name: 'Values' })).toBeNull();
    expect(apply()).toBeDisabled();
    await setField(rules()[0], 'Uses Duncit');
    fireEvent.click(apply());
    expect(onApply.mock.calls[0][0].rules).toEqual([{ field: 'is_duncit_user', op: 'is_true', value: null, values: [] }]);
  });

  it('asks nothing more of a yes or no field', async () => {
    const { onApply } = open();
    await setField(rules()[0], 'Uses Duncit');
    expect(within(rules()[0]).queryByRole('combobox', { name: 'Values' })).toBeNull();
    await setCondition(rules()[0], 'is no');
    fireEvent.click(apply());
    expect(onApply.mock.calls[0][0].rules).toEqual([{ field: 'is_duncit_user', op: 'is_false', value: null, values: [] }]);
  });

  it('compares numbers with one value or between two', async () => {
    const { onApply } = open();
    await setField(rules()[0], 'Messages sent');
    fireEvent.change(within(rules()[0]).getByRole('spinbutton', { name: 'Value' }), { target: { value: '3' } });
    await setCondition(rules()[0], 'is between');
    expect(apply()).toBeDisabled();
    fireEvent.change(within(rules()[0]).getByRole('spinbutton', { name: 'From' }), { target: { value: '1' } });
    fireEvent.change(within(rules()[0]).getByRole('spinbutton', { name: 'To' }), { target: { value: '5' } });
    fireEvent.click(apply());
    expect(onApply.mock.calls[0][0].rules).toEqual([{ field: 'messages_sent', op: 'between', value: null, values: ['1', '5'] }]);
  });

  it('covers whole days: from the first moment of one to the last of another', async () => {
    const { onApply } = open();
    await setField(rules()[0], 'Added on');
    fireEvent.change(within(rules()[0]).getByRole('spinbutton', { name: 'Days' }), { target: { value: '7' } });
    await setCondition(rules()[0], 'is between');
    const from = '2026-11-01T09:00:00.000Z';
    const to = '2026-11-20T09:00:00.000Z';
    fireEvent.change(within(rules()[0]).getByLabelText('From'), { target: { value: from } });
    fireEvent.change(within(rules()[0]).getByLabelText('To'), { target: { value: to } });
    fireEvent.click(apply());
    expect(onApply.mock.calls[0][0].rules[0].values).toEqual([startOfDay(new Date(from)).toISOString(), endOfDay(new Date(to)).toISOString()]);
  });

  it('counts "on or before" to the end of the day, and refuses a half-typed date', async () => {
    const { onApply } = open();
    await setField(rules()[0], 'Added on');
    await setCondition(rules()[0], 'is on or before');
    fireEvent.change(within(rules()[0]).getByLabelText('Value'), { target: { value: 'half' } });
    expect(apply()).toBeDisabled();
    const day = '2026-11-20T09:00:00.000Z';
    fireEvent.change(within(rules()[0]).getByLabelText('Value'), { target: { value: day } });
    fireEvent.click(apply());
    expect(onApply.mock.calls[0][0].rules[0].value).toBe(endOfDay(new Date(day)).toISOString());
  });

  it('offers codes as words, and takes no other text for them', async () => {
    const { onApply } = open();
    await setField(rules()[0], 'Stage');
    const values = within(rules()[0]).getByRole('combobox', { name: 'Values' });
    fireEvent.change(values, { target: { value: 'Whatever' } });
    fireEvent.blur(values);
    expect(apply()).toBeDisabled();
    fireEvent.mouseDown(values);
    fireEvent.click(await screen.findByRole('option', { name: 'Replied' }));
    fireEvent.click(apply());
    expect(onApply.mock.calls[0][0].rules).toEqual([{ field: 'stage', op: 'in', value: null, values: ['REPLIED'] }]);
  });

  it('keeps an operator only AI uses, with its one value', async () => {
    const { onApply } = open({ filter: { match: 'ALL', rules: [{ field: 'stage', op: 'eq', value: 'NEW', values: null }], groups: [] } });
    expect(within(rules()[0]).getByRole('combobox', { name: 'Condition' })).toHaveTextContent('is');
    fireEvent.mouseDown(within(rules()[0]).getByRole('combobox', { name: 'Value' }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Interested' }));
    fireEvent.click(apply());
    expect(onApply.mock.calls[0][0].rules).toEqual([{ field: 'stage', op: 'eq', value: 'INTERESTED', values: [] }]);
  });

  it('builds groups inside the filter, and removes them again', async () => {
    const { onApply } = open({ filter });
    fireEvent.click(screen.getByRole('button', { name: 'Add group' }));
    const group = screen.getByRole('group', { name: 'Group 1' });
    fireEvent.change(within(group).getByRole('combobox', { name: 'Values' }), { target: { value: 'Pune' } });
    fireEvent.blur(within(group).getByRole('combobox', { name: 'Values' }));
    fireEvent.click(within(group).getByRole('button', { name: 'Match all' }));
    fireEvent.click(within(group).getByRole('button', { name: 'Add rule' }));
    expect(rules()).toHaveLength(3);
    fireEvent.click(within(group).getAllByRole('button', { name: 'Remove rule: City' })[1]);
    fireEvent.click(apply());
    expect(onApply).toHaveBeenLastCalledWith({ ...filter, groups: [{ match: 'ALL', rules: [{ ...cityRule, values: ['Pune'] }] }] });

    fireEvent.click(within(group).getByRole('button', { name: 'Remove group' }));
    fireEvent.click(apply());
    expect(onApply).toHaveBeenLastCalledWith(filter);
  });

  it('says when a set of rules is empty, and clears the whole filter', () => {
    const { onApply } = open({ filter });
    fireEvent.click(screen.getByRole('button', { name: 'Remove rule: City' }));
    expect(screen.getByText('No rules here yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Match any' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onApply).toHaveBeenCalledWith(null);
  });

  it('shows why the count failed', async () => {
    open({ filter }, [
      { request: { query: WA_COUNT_LEADS, variables: () => true }, maxUsageCount: 5, result: { errors: [new GraphQLError('A filter takes up to 20 rules.')] } },
    ]);
    expect(await screen.findByText('A filter takes up to 20 rules.')).toBeInTheDocument();
  });

  it('keeps the filter as a list, without sending the AI question with it', async () => {
    const saved = vi.fn(() => ({ data: { waSaveLeadList: { __typename: 'WaLeadList', id: 's9', name: 'Lucknow' } } }));
    const { onApply } = open({ filter }, [
      countMock(42),
      { request: { query: WA_SAVE_LIST, variables: { id: null, input: { name: 'Lucknow', description: '', kind: 'SMART', filter: { match: 'ALL', rules: [cityRule], groups: [] } } } }, result: saved },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Save as list' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save filter as a list' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^List name/ }), { target: { value: 'Lucknow' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('List “Lucknow” saved.'));
    expect(saved).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Say who you are looking for.')).toBeNull();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('fills the rules from a sentence, says what they mean, and drops fields it does not know', async () => {
    const { onApply } = open({}, [
      countMock(7),
      {
        request: { query: WA_AI_FILTER, variables: { prompt: 'Parents in Lucknow' } },
        result: {
          data: {
            waAiFilter: {
              __typename: 'WaAiFilter',
              explanation: 'Parents who live in Lucknow.',
              matches: 7,
              filter: {
                __typename: 'WaLeadFilter',
                match: 'ALL',
                rules: [
                  { __typename: 'WaFilterRule', ...cityRule },
                  { __typename: 'WaFilterRule', field: 'secret', op: 'in', value: null, values: ['x'] },
                ],
                groups: [],
              },
            },
          },
        },
      },
    ]);
    fireEvent.change(screen.getByRole('textbox', { name: 'Who are you looking for?' }), { target: { value: 'Parents in Lucknow' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask AI' }));
    expect(await screen.findByTestId('wa-ai-filter-answer')).toHaveTextContent('Parents who live in Lucknow. 7 leads match.');
    expect(rules()).toHaveLength(1);
    fireEvent.click(apply());
    expect(onApply).toHaveBeenCalledWith(filter);
  });

  it('shows why AI could not answer', async () => {
    open({}, [
      countMock(0),
      { request: { query: WA_AI_FILTER, variables: { prompt: 'hmm' } }, result: { errors: [new GraphQLError('AI could not turn that into a filter.')] } },
    ]);
    fireEvent.change(screen.getByRole('textbox', { name: 'Who are you looking for?' }), { target: { value: 'hmm' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask AI' }));
    expect(await screen.findByText('AI could not turn that into a filter.')).toBeInTheDocument();
  });

  it('closes without applying', () => {
    const { onApply, onClose } = open({ filter });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onApply).not.toHaveBeenCalled();
  });
});

describe('FilterSummary', () => {
  const show = (props: Partial<Parameters<typeof FilterSummary>[0]>) => {
    const handlers = { onChange: vi.fn(), onCloseList: vi.fn(), onClear: vi.fn() };
    const { container } = renderWithApollo(<FilterSummary filter={null} listName="" facets={leadFacets} {...handlers} {...props} />);
    return { ...handlers, container };
  };

  it('is not there when nothing narrows the table', () => {
    show({});
    expect(screen.queryByTestId('wa-filter-summary')).toBeNull();
  });

  it('names the open list and closes it', () => {
    const { onCloseList } = show({ listName: 'Sunday walkers' });
    const chip = screen.getByText('List: Sunday walkers').closest('.MuiChip-root') as HTMLElement;
    fireEvent.click(within(chip).getByTestId('CancelIcon'));
    expect(onCloseList).toHaveBeenCalledTimes(1);
  });

  it('removes one rule or one group, and clears all of it', () => {
    const replied = { field: 'has_replied', op: 'is_true', value: null, values: [] };
    const whole: WaLeadFilter = { match: 'ANY', rules: [cityRule], groups: [{ match: 'ALL', rules: [replied] }] };
    const { onChange, onClear } = show({ filter: whole });
    expect(screen.getByText('Match any')).toBeInTheDocument();
    const remove = (text: string) => fireEvent.click(within(screen.getByText(text).closest('.MuiChip-root') as HTMLElement).getByTestId('CancelIcon'));
    remove('City is any of Lucknow');
    expect(onChange).toHaveBeenLastCalledWith({ ...whole, rules: [] });
    remove('All of: Has replied is yes');
    expect(onChange).toHaveBeenLastCalledWith({ ...whole, groups: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('says that all of several rules must match', () => {
    show({ filter: { ...filter, rules: [cityRule, { field: 'has_replied', op: 'is_true', value: null, values: [] }] } });
    expect(screen.getByText('Match all')).toBeInTheDocument();
    expect(screen.queryByText('Match any')).toBeNull();
  });

  it('does not say "match all" of a single rule', () => {
    show({ filter });
    expect(screen.getByText('City is any of Lucknow')).toBeInTheDocument();
    expect(screen.queryByText('Match all')).toBeNull();
  });
});
