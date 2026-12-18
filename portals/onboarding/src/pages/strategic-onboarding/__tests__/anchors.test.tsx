/** The partner table and the research dialog it opens: one centre, several centres, and what the server is asked. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import type { StrategicType } from '@duncit/gql-types';
import { anchor, show, t } from './kit';
import { clearTicks, fetchArgs, reloadRows, rows } from './table-mock';
import { SCHEDULE_STRATEGIC_RESEARCH, START_STRATEGIC_RESEARCH, STRATEGIC_ANCHORS_TABLE } from '../queries';

vi.mock('@duncit/table', async (load) => ({ ...(await load<object>()), ...(await import('./table-mock')).tableMock }));

const { default: AnchorsTable } = await import('../anchors/AnchorsTable');
const { emptyResearchForm, toResearchInput } = await import('../research-form/research.types');

const input = toResearchInput(emptyResearchForm());
const second = () => anchor({ id: 'host-2', name: 'Neel Art', crm_url: null, partner_url: null });

const startMock = (ids: string[], over: Partial<MockedResponse> = {}): MockedResponse => ({
  request: { query: START_STRATEGIC_RESEARCH, variables: { anchor_ids: ids, input } },
  result: { data: { startStrategicResearch: ids.map((id) => ({ __typename: 'StrategicJob', id: `job-${id}`, anchor_id: id })) } },
  ...over,
});
const scheduleMock = (id: string, over: Partial<MockedResponse> = {}): MockedResponse => ({
  request: { query: SCHEDULE_STRATEGIC_RESEARCH, variables: { anchor_id: id, every_days: 7, input } },
  result: {
    data: { scheduleStrategicResearch: { __typename: 'StrategicSchedule', id: `s-${id}`, anchor_id: id, anchor_name: id, every_days: 7, next_run_at: '2026-12-25T10:00:00.000Z', last_error: '' } },
  },
  ...over,
});

const open = (mocks: MockedResponse[] = [], type: StrategicType = 'HOST') => {
  const onOpen = vi.fn();
  show(<AnchorsTable type={type} label="Partners" onOpen={onOpen} />, mocks);
  return onOpen;
};
const cell = (id: string, field: string) => within(screen.getByTestId(`row-${id}`)).getByTestId(`cell-${field}`);
const menu = (name: string) => fireEvent.click(screen.getByRole('button', { name: t('strategic.anchors.menuFor', { vars: { name } }) }));
const pick = (label: string) => fireEvent.click(screen.getByRole('menuitem', { name: label }));
const begin = () => fireEvent.click(screen.getByTestId('research-submit'));
const repeatWeekly = () => {
  fireEvent.mouseDown(within(screen.getByTestId('research-repeat')).getByRole('combobox'));
  fireEvent.click(screen.getByRole('option', { name: t('strategic.research.repeatDays', { vars: { days: '7' } }) }));
};

beforeEach(() => {
  vi.clearAllMocks();
  rows.current = [anchor(), second()];
});

describe('AnchorsTable', () => {
  it.each([
    ['HOST', 'searchHost'],
    ['VENUE', 'searchVenue'],
    ['COMMUNITY', 'searchCommunity'],
  ] as const)('reads the %s records only', (type, search) => {
    rows.current = [];
    open([], type);
    expect(fetchArgs).toHaveBeenLastCalledWith(expect.anything(), STRATEGIC_ANCHORS_TABLE, 'strategicAnchorsTable', { extraVariables: { type } }, [type]);
    expect(screen.getByLabelText(t(`strategic.anchors.${search}`))).toBeInTheDocument();
    expect(screen.getByText(t('strategic.anchors.empty'))).toBeInTheDocument();
  });

  it('shows the statuses in words, the same way they are exported', () => {
    open();
    expect(cell('host-1', 'onboarding_status')).toHaveTextContent('Onboarded');
    expect(cell('host-1', 'onboarding_status')).toHaveAttribute('data-value', 'Onboarded');
    expect(cell('host-1', 'research_status').textContent).toBe(cell('host-1', 'research_status').dataset.value);
  });

  it('opens a centre from its name, its row and its menu', () => {
    const onOpen = open();
    fireEvent.click(screen.getByTestId('anchor-open-host-1'));
    fireEvent.click(screen.getByRole('button', { name: 'row Neel Art' }));
    menu('Asha Pottery');
    pick(t('strategic.anchors.open'));
    expect(onOpen.mock.calls).toEqual([['host-1'], ['host-2'], ['host-1']]);
  });

  it('links to the partner and CRM records that exist, and offers none that do not', async () => {
    const visit = vi.spyOn(globalThis, 'open').mockReturnValue(null);
    open();
    menu('Asha Pottery');
    pick(t('strategic.anchor.openCrm'));
    expect(visit).toHaveBeenCalledWith('https://crm.example.com/leads/1', '_blank', 'noopener,noreferrer');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    menu('Neel Art');
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    visit.mockRestore();
  });

  it('researches one centre from its menu and opens it on the live progress', async () => {
    const onOpen = open([startMock(['host-1'])]);
    menu('Asha Pottery');
    pick(t('strategic.anchors.start'));
    begin();
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith('host-1'));
    expect(await screen.findByText(t('strategic.actions.researchStarted', { count: 1 }))).toBeInTheDocument();
    expect(reloadRows).not.toHaveBeenCalled();
  });

  it('researches several ticked centres, repeats them weekly and stays on the list', async () => {
    const onOpen = open([startMock(['host-1', 'host-2']), scheduleMock('host-1'), scheduleMock('host-2')]);
    expect(screen.queryByTestId('anchors-research')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'tick all' }));
    fireEvent.click(screen.getByTestId('anchors-research'));
    repeatWeekly();
    begin();
    await waitFor(() => expect(reloadRows).toHaveBeenCalledOnce());
    expect(clearTicks).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
    expect(await screen.findByText(t('strategic.schedules.saved', { vars: { days: 7 } }))).toBeInTheDocument();
  });

  it('keeps the form open with the reason when the research is refused', async () => {
    const onOpen = open([startMock(['host-1'], { result: { errors: [new GraphQLError('Daily AI limit reached')] } })]);
    menu('Asha Pottery');
    pick(t('strategic.anchors.start'));
    begin();
    expect(await screen.findByText('Daily AI limit reached')).toBeInTheDocument();
    expect(screen.getByTestId('research-submit')).toBeInTheDocument();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('still follows a research that started when only its repeat was refused', async () => {
    const onOpen = open([startMock(['host-1']), scheduleMock('host-1', { result: { errors: [new GraphQLError('Too many schedules')] } })]);
    menu('Asha Pottery');
    pick(t('strategic.anchors.start'));
    repeatWeekly();
    begin();
    expect(await screen.findByText('Too many schedules')).toBeInTheDocument();
    expect(onOpen).toHaveBeenCalledWith('host-1');
    expect(screen.queryByText(t('strategic.schedules.saved', { vars: { days: 7 } }))).toBeNull();
  });

  it('closes the form without asking the server for anything', async () => {
    open();
    menu('Asha Pottery');
    pick(t('strategic.anchors.start'));
    fireEvent.click(screen.getByRole('button', { name: t('strategic.cancel') }));
    await waitFor(() => expect(screen.queryByTestId('research-submit')).toBeNull());
  });

  it.each([
    [10, false],
    [11, true],
  ])('with %i ticked, blocks the start: %s', (count, blocked) => {
    rows.current = Array.from({ length: count }, (_, index) => anchor({ id: `host-${index}` }));
    open();
    fireEvent.click(screen.getByRole('button', { name: 'tick all' }));
    expect(screen.getByTestId('anchors-research')).toHaveProperty('disabled', blocked);
    expect(screen.queryAllByText(t('strategic.anchors.tooMany', { vars: { max: 10 } }))).toHaveLength(blocked ? 1 : 0);
  });
});
