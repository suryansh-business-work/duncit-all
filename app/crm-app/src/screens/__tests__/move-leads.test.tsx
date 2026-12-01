import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CrmAppLeadsToMoveDocument, CrmAppMoveLeadsDocument } from '@/graphql/leadMove';
import { gqlRequest } from '@/services/graphql.client';
import { STORAGE_KEYS } from '@/services/secure-storage';
import { renderWithTheme } from '@/test-utils';
import { ApiError } from '@/utils/errors';
import { MoveLeadsScreen } from '../move-leads/MoveLeadsScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn() };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav }));

const request = gqlRequest as jest.Mock;
const stored = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const SLOW = { timeout: 2000 };

const lead = (over: Record<string, unknown> = {}) => ({
  id: 'l1',
  name: 'Clay Studio',
  city: 'Pune',
  area: 'Baner',
  lead_status: 'Follow-up',
  assigned_to: 'Ravi',
  quality_score: 72.4,
  created_at: '2026-11-02T06:00:00.000Z',
  ...over,
});
const BARE = lead({
  id: 'l2',
  name: 'Nomad',
  city: '',
  area: '',
  assigned_to: '',
  quality_score: null,
  created_at: null,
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
  stored.clear();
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
    // When each was added; nothing to say of one with no date.
    expect(screen.getByText('Added: 02 Nov 2026')).toBeOnTheScreen();
    expect(screen.getAllByText(/^Added: /)).toHaveLength(1);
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

  it('sorts by any column the server sorts by, its usual way round first, and turns it around', async () => {
    await open();
    const sorted = () => {
      const { query } = callsTo(CrmAppLeadsToMoveDocument).at(-1)?.[1] ?? {};
      return [query?.sort_by, query?.sort_dir];
    };
    expect(screen.getByLabelText('Added, Descending')).toHaveProp('aria-checked', true);
    const steps: [string, string[]][] = [
      ['name', ['name', 'asc']],
      ['name', ['name', 'desc']],
      ['quality_score', ['quality_score', 'desc']],
      ['city', ['city', 'asc']],
      ['lead_status', ['lead_status', 'asc']],
      ['assigned_to', ['assigned_to', 'asc']],
      ['created_at', ['created_at', 'desc']],
    ];
    for (const [field, expected] of steps) {
      fireEvent.press(screen.getByTestId(`move-sort-${field}`));
      await waitFor(() => expect(sorted()).toEqual(expected), SLOW);
    }
  });

  it('ticks every loaded lead at once, and unticks them', async () => {
    await open();
    const all = () => screen.getByTestId('move-select-all');
    expect(all()).toHaveProp('aria-checked', false);
    fireEvent.press(all());
    expect(screen.getByTestId('move-lead-l1')).toHaveProp('aria-checked', true);
    expect(screen.getByTestId('move-lead-l2')).toHaveProp('aria-checked', true);
    expect(screen.getByTestId('move-status')).toHaveTextContent('2 leads ticked.');
    // Every box ticked by hand reads the same as ticking them all.
    fireEvent.press(screen.getByTestId('move-lead-l2'));
    expect(all()).toHaveProp('aria-checked', false);
    fireEvent.press(screen.getByTestId('move-lead-l2'));
    expect(all()).toHaveProp('aria-checked', true);
    fireEvent.press(all());
    expect(screen.getByTestId('move-status')).toHaveTextContent(
      'Tick the leads to move in the list below.',
    );
    expect(screen.queryByTestId('move-select-all-cap')).toBeNull();
  });

  it('keeps the ticks of an earlier search when every loaded lead is ticked or unticked', async () => {
    await open();
    await press('move-lead-l1');
    rows = [lead({ id: 'l9', name: 'Lawn' })];
    fireEvent.changeText(screen.getByTestId('move-search'), 'lawn');
    await screen.findByTestId('move-lead-l9', {}, SLOW);
    fireEvent.press(screen.getByTestId('move-select-all'));
    expect(screen.getByTestId('move-status')).toHaveTextContent('2 leads ticked.');
    fireEvent.press(screen.getByTestId('move-select-all'));
    expect(screen.getByTestId('move-status')).toHaveTextContent('1 lead ticked.');
  });

  it('ticks as many as one move takes when more are loaded, and says so', async () => {
    rows = Array.from({ length: 101 }, (_, index) => lead({ id: `l${index + 1}` }));
    await open();
    fireEvent.press(screen.getByTestId('move-select-all'));
    expect(screen.getByTestId('move-status')).toHaveTextContent('100 leads ticked.');
    expect(screen.getByTestId('move-select-all-cap')).toHaveTextContent(
      'Move at most 100 leads at a time.',
    );
    expect(screen.getByTestId('move-submit')).toBeEnabled();
  });

  it('says how the page works, folds the steps away, and stays closed once dismissed', async () => {
    await open();
    expect(
      screen.getByText('1. Pick the lead type the leads are now, and the type they should be.'),
    ).toBeOnTheScreen();
    expect(screen.getByText(/^3\. Move them\./)).toBeOnTheScreen();
    await press('move-intro-steps');
    expect(screen.queryByText(/^3\. Move them\./)).toBeNull();
    await press('move-intro-steps');
    expect(screen.getByText(/^2\. Tick the leads to move\./)).toBeOnTheScreen();
    await press('move-intro-dismiss');
    expect(screen.queryByTestId('move-intro')).toBeNull();
    expect(stored.get(STORAGE_KEYS.moveLeadsIntro)).toBe('1');
    screen.unmount();
    await open();
    expect(screen.queryByTestId('move-intro')).toBeNull();
  });

  it('downloads the leads under the portal’s columns, and has the table’s other tools', async () => {
    await open();
    await press('move-tools-open');
    expect(screen.getByTestId('move-tools-changes')).toBeOnTheScreen();
    expect(screen.getByTestId('move-tools-api')).toBeOnTheScreen();
    expect(screen.queryByTestId('move-tools-delete-all')).toBeNull();
    await press('move-tools-download-all-csv');
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalled());
    expect(callsTo(CrmAppLeadsToMoveDocument).at(-1)?.[1]).toMatchObject({
      entity_type: 'VENUE_LEAD',
      query: { page: 1, page_size: 100, sort_by: 'created_at' },
    });
    const [uri, text] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0] as string[];
    expect(uri).toBe('file:///cache/crm-move-leads-VENUE_LEAD-all.csv');
    expect((text ?? '').slice(1).split('\r\n')).toEqual([
      'Lead,"Area, city",Status,Owner,Quality,Added',
      'Clay Studio,"Baner, Pune",Follow-up,Ravi,72,02 Nov 2026',
      'Nomad,—,Follow-up,Unassigned,—,—',
    ]);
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
