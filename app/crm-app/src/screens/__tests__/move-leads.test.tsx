import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CrmAppLeadsToMoveDocument, CrmAppMoveLeadsDocument } from '@/graphql/leadMove';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { ApiError } from '@/utils/errors';
import { MoveLeadsScreen } from '../move-leads/MoveLeadsScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn() };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav }));

const request = gqlRequest as jest.Mock;
const SLOW = { timeout: 2000 };

const lead = (over: Record<string, unknown> = {}) => ({
  id: 'l1',
  name: 'Clay Studio',
  city: 'Pune',
  area: 'Baner',
  lead_status: 'Follow-up',
  assigned_to: 'Ravi',
  quality_score: 72.4,
  ...over,
});
const BARE = lead({
  id: 'l2',
  name: 'Nomad',
  city: '',
  area: '',
  assigned_to: '',
  quality_score: null,
});
const RESULT = {
  to: 'HOST_LEAD',
  moved: 1,
  skipped: 0,
  failed: 1,
  rows: [
    {
      lead_id: 'l1',
      name: 'Clay Studio',
      outcome: 'MOVED',
      reason: '',
      carried_fields: ['Capacity min', 'Amenities'],
    },
    {
      lead_id: 'l2',
      name: '',
      outcome: 'FAILED',
      reason: 'A venue lead needs a city.',
      carried_fields: [],
    },
  ],
};

let rows: ReturnType<typeof lead>[] = [];
let move: () => unknown = () => ({ moveCrmLeads: RESULT });
const serve = () =>
  request.mockImplementation(async (doc: unknown) => {
    if (doc === CrmAppLeadsToMoveDocument) return { crmLeadsToMove: { total: rows.length, rows } };
    if (doc === CrmAppMoveLeadsDocument) return move();
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = async (id: string) => {
  const target = screen.getByTestId(id);
  await act(async () => fireEvent.press(target));
};
const open = async () => {
  renderWithTheme(<MoveLeadsScreen />);
  await screen.findByTestId('move-lead-l1', {}, SLOW);
};

beforeEach(() => {
  jest.clearAllMocks();
  rows = [lead(), BARE];
  move = () => ({ moveCrmLeads: RESULT });
  serve();
});

describe('MoveLeadsScreen', () => {
  it('opens on venue leads, newest first, and cannot move until a lead is ticked', async () => {
    await open();
    expect(callsTo(CrmAppLeadsToMoveDocument)[0]?.[1]).toEqual({
      entity_type: 'VENUE_LEAD',
      query: { search: null, page: 1, page_size: 25, sort_by: 'created_at', sort_dir: 'desc' },
    });
    expect(screen.getByText('Baner, Pune · Follow-up')).toBeOnTheScreen();
    expect(screen.getByText('Ravi · Quality: 72')).toBeOnTheScreen();
    expect(screen.getByText('Unassigned')).toBeOnTheScreen();
    expect(screen.getByTestId('move-status')).toHaveTextContent(
      'Tick the leads to move in the list below.',
    );
    expect(screen.getByTestId('move-submit')).toBeDisabled();
  });

  it('ticks and unticks a lead, and counts the ticked ones', async () => {
    await open();
    await press('move-lead-l1');
    await press('move-lead-l2');
    expect(screen.getByTestId('move-lead-l1')).toHaveProp('aria-checked', true);
    expect(screen.getByTestId('move-status')).toHaveTextContent('2 leads ticked.');
    expect(screen.getByTestId('move-submit')).toHaveTextContent('Move 2 leads');
    await press('move-lead-l2');
    expect(screen.getByTestId('move-lead-l2')).toHaveProp('aria-checked', false);
    expect(screen.getByTestId('move-status')).toHaveTextContent('1 lead ticked.');
  });

  it('searches the leads of the From type', async () => {
    await open();
    fireEvent.changeText(screen.getByTestId('move-search'), ' clay ');
    await waitFor(
      () => expect(callsTo(CrmAppLeadsToMoveDocument).at(-1)?.[1].query.search).toBe('clay'),
      SLOW,
    );
  });

  it('never offers From as the target, and starts over when From changes', async () => {
    await open();
    expect(screen.queryByTestId('move-to-VENUE_LEAD')).toBeNull();
    await press('move-lead-l1');
    await press('move-to-HOST_LEAD');
    await press('move-from-HOST_LEAD');
    expect(screen.queryByTestId('move-to-HOST_LEAD')).toBeNull();
    expect(screen.getByTestId('move-to-VENUE_LEAD')).toHaveProp('aria-checked', false);
    expect(screen.getByTestId('move-submit')).toBeDisabled();
    await waitFor(
      () => expect(callsTo(CrmAppLeadsToMoveDocument).at(-1)?.[1].entity_type).toBe('HOST_LEAD'),
      SLOW,
    );
  });

  it('asks for a target, and for a shorter reason, before it asks for a yes', async () => {
    await open();
    await press('move-lead-l1');
    fireEvent.changeText(screen.getByTestId('move-reason'), 'r'.repeat(301));
    await press('move-submit');
    expect(screen.getByText('Pick the lead type to move them to.')).toBeOnTheScreen();
    expect(screen.getByTestId('move-reason-error')).toHaveTextContent(
      'Keep the reason under 300 characters.',
    );
    expect(screen.queryByTestId('move-dialog')).toBeNull();
    expect(callsTo(CrmAppMoveLeadsDocument)).toHaveLength(0);
  });

  it('moves the ticked leads after a yes, reloads the list, and opens a moved lead', async () => {
    await open();
    await press('move-lead-l1');
    await press('move-lead-l2');
    await press('move-to-HOST_LEAD');
    fireEvent.changeText(screen.getByTestId('move-reason'), ' They host workshops ');
    await press('move-submit');
    expect(screen.getByTestId('move-dialog')).toHaveTextContent(
      /Move 2 leads\?.*They leave Venue leads and become Host leads\./,
    );
    const reads = callsTo(CrmAppLeadsToMoveDocument).length;
    await press('move-dialog-confirm');

    expect(callsTo(CrmAppMoveLeadsDocument)[0]?.[1]).toEqual({
      input: {
        from: 'VENUE_LEAD',
        to: 'HOST_LEAD',
        lead_ids: ['l1', 'l2'],
        reason: 'They host workshops',
      },
    });
    expect(screen.queryByTestId('move-dialog')).toBeNull();
    expect(screen.getByTestId('move-result')).toHaveTextContent(/1 moved, 0 skipped, 1 failed\./);
    expect(screen.getByTestId('move-row-l1')).toHaveTextContent(
      /Moved.*Clay Studio.*Kept in its notes: Capacity min, Amenities/,
    );
    expect(screen.getByTestId('move-row-l2')).toHaveTextContent(
      /Failed.*l2.*A venue lead needs a city\./,
    );
    expect(screen.queryByTestId('move-open-l2')).toBeNull();
    expect(screen.getByTestId('move-submit')).toBeDisabled();
    expect(callsTo(CrmAppLeadsToMoveDocument).length).toBeGreaterThan(reads);

    await press('move-open-l1');
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadDetail', { kind: 'HOST_LEAD', id: 'l1' });
    await press('move-result-close');
    expect(screen.queryByTestId('move-result')).toBeNull();
  });

  it('sends no reason when none was given, and says when every lead moved', async () => {
    move = () => ({
      moveCrmLeads: { ...RESULT, failed: 0, rows: [{ ...RESULT.rows[0], carried_fields: [] }] },
    });
    await open();
    await press('move-lead-l1');
    await press('move-to-CREATOR_LEAD');
    await press('move-submit');
    await press('move-dialog-confirm');
    expect(callsTo(CrmAppMoveLeadsDocument)[0]?.[1].input).toMatchObject({
      to: 'CREATOR_LEAD',
      lead_ids: ['l1'],
      reason: null,
    });
    expect(screen.getByTestId('move-result')).toHaveTextContent(/1 moved, 0 skipped, 0 failed\./);
    expect(screen.queryByText(/Kept in its notes/)).toBeNull();
  });

  it('keeps the dialog open with the reason when the move is refused, and can be called off', async () => {
    move = () => {
      throw new ApiError('Access Denied');
    };
    await open();
    await press('move-lead-l1');
    await press('move-to-HOST_LEAD');
    await press('move-submit');
    await press('move-dialog-confirm');
    expect(screen.getByTestId('move-dialog-error')).toHaveTextContent('Access Denied');
    expect(screen.queryByTestId('move-result')).toBeNull();
    await press('move-dialog-cancel');
    expect(screen.queryByTestId('move-dialog')).toBeNull();
    expect(screen.getByTestId('move-status')).toHaveTextContent('1 lead ticked.');
  });

  it('will not move more than 100 leads at a time', async () => {
    rows = Array.from({ length: 101 }, (_, index) => lead({ id: `l${index + 1}` }));
    renderWithTheme(<MoveLeadsScreen />);
    const list = await screen.findByTestId('move-list', {}, SLOW);
    const { renderItem } = list.props as {
      renderItem?: (info: { item: ReturnType<typeof lead> }) => {
        props: { onToggle: (id: string) => void };
      };
    };
    const toggle = renderItem?.({ item: rows[0] as ReturnType<typeof lead> }).props.onToggle;
    act(() => rows.forEach((row) => toggle?.(row.id as string)));
    expect(screen.getByTestId('move-status')).toHaveTextContent(
      'Move at most 100 leads at a time.',
    );
    expect(screen.getByTestId('move-submit')).toBeDisabled();
  });

  it('says when the leads cannot be read, and reads them again on Retry', async () => {
    request.mockRejectedValue(new ApiError('Access Denied'));
    renderWithTheme(<MoveLeadsScreen />);
    expect(await screen.findByText('Access Denied', {}, SLOW)).toBeOnTheScreen();
    serve();
    await press('state-retry');
    expect(await screen.findByTestId('move-lead-l1', {}, SLOW)).toBeOnTheScreen();
  });
});
