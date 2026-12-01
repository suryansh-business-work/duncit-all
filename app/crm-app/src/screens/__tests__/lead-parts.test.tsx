import { act, fireEvent, screen, within } from '@testing-library/react-native';

import { CrmAppRemindersDocument, CrmAppToggleReminderDocument } from '@/graphql/reminders';
import {
  CrmAppDeleteReminderDocument,
  CrmAppUpdateReminderDocument,
} from '@/graphql/remindersExtra';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { LeadReminders } from '../lead/LeadReminders';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn() };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav }));

/** Lead › Reminders: the list, its urgency and notes, and what can be done with one without leaving the lead. */

const request = gqlRequest as jest.Mock;
const LEAD = { name: 'Grand Hall' };
const reminder = (id: string, title: string, due_at: string, over: object = {}) => ({
  id,
  entity_type: 'VENUE_LEAD',
  lead_id: 'v1',
  title,
  due_at,
  notes: null,
  status: 'PENDING',
  ...over,
});
const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

let rows: ReturnType<typeof reminder>[];
type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === CrmAppRemindersDocument) return { crmReminders: rows };
    if (doc === CrmAppToggleReminderDocument)
      return { toggleCrmReminderDone: { id: vars.id, status: 'DONE' } };
    if (doc === CrmAppUpdateReminderDocument) return { updateCrmReminder: { id: vars.id } };
    if (doc === CrmAppDeleteReminderDocument) return { deleteCrmReminder: true };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const show = () => renderWithTheme(<LeadReminders kind="VENUE_LEAD" id="v1" lead={LEAD} />);

beforeEach(() => {
  jest.clearAllMocks();
  rows = [reminder('r1', 'First call', inHours(3), { notes: 'Ask about Sunday' })];
  serve();
});

describe('LeadReminders', () => {
  it('lists this lead’s reminders, soonest first, asking only for this lead', async () => {
    rows = [
      reminder('r2', 'Second visit', '2026-12-10T10:00:00.000Z'),
      reminder('r1', 'First call', '2026-12-01T10:00:00.000Z'),
    ];
    show();
    expect(await screen.findByText('First call')).toBeOnTheScreen();
    const titles = screen.getAllByText(/First call|Second visit/).map((n) => n.props.children);
    expect(titles).toEqual(['First call', 'Second visit']);
    expect(request.mock.calls[0]?.[1]).toEqual({
      filter: { entity_type: 'VENUE_LEAD', lead_id: 'v1' },
    });
  });

  it('says how urgent each one is in words, with its notes', async () => {
    rows = [
      reminder('r1', 'Overdue one', inHours(-2)),
      reminder('r2', 'Soon', inHours(3), { notes: 'Ask about Sunday' }),
      reminder('r3', 'Next week', inHours(200)),
      reminder('r4', 'Finished', inHours(-9), { status: 'DONE' }),
    ];
    show();
    const row = async (id: string) => within(await screen.findByTestId(`reminder-${id}`));
    expect((await row('r1')).getByText(/^Overdue · /)).toBeOnTheScreen();
    expect((await row('r2')).getByText(/^Due within 24 hours · /)).toBeOnTheScreen();
    expect((await row('r2')).getByText('Ask about Sunday')).toBeOnTheScreen();
    expect((await row('r3')).getByText(/^Upcoming · /)).toBeOnTheScreen();
    expect((await row('r3')).queryByTestId('reminder-notes-r3')).toBeNull();
    expect((await row('r4')).getByText(/^Done · /)).toBeOnTheScreen();
  });

  it('opens a reminder’s details where it is, never the same lead again', async () => {
    show();
    fireEvent.press(await screen.findByText('First call'));
    const sheet = within(screen.getByTestId('event-sheet'));
    expect(sheet.getByText('Grand Hall')).toBeOnTheScreen();
    expect(sheet.getByText('Ask about Sunday')).toBeOnTheScreen();
    expect(screen.queryByTestId('event-open-lead')).toBeNull();
    expect(mockNav.navigate).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('event-sheet-close'));
    expect(screen.queryByTestId('event-sheet')).toBeNull();
  });

  it('marks one done, and edits one, reading the list again after each', async () => {
    show();
    fireEvent.press(await screen.findByTestId('reminder-details-r1'));
    await act(async () => fireEvent.press(screen.getByTestId('event-toggle')));
    expect(callsTo(CrmAppToggleReminderDocument)[0]?.[1]).toEqual({ id: 'r1' });
    expect(callsTo(CrmAppRemindersDocument)).toHaveLength(2);

    fireEvent.press(screen.getByTestId('reminder-details-r1'));
    fireEvent.press(screen.getByTestId('event-edit'));
    fireEvent.changeText(screen.getByTestId('reminder-title'), 'Call at 5');
    fireEvent.changeText(screen.getByTestId('reminder-notes'), '');
    await act(async () => fireEvent.press(screen.getByTestId('reminder-save')));
    expect(callsTo(CrmAppUpdateReminderDocument)[0]?.[1]).toEqual({
      id: 'r1',
      input: { title: 'Call at 5', due_at: rows[0]?.due_at, notes: '' },
    });
    expect(callsTo(CrmAppRemindersDocument)).toHaveLength(3);
    expect(screen.queryByTestId('event-sheet')).toBeNull();
  });

  it('deletes one only after asking, and says why it could not', async () => {
    serve(
      new Map<unknown, Handler>([
        [CrmAppDeleteReminderDocument, () => Promise.reject(new Error('Not yours to delete'))],
      ]),
    );
    show();
    fireEvent.press(await screen.findByTestId('reminder-details-r1'));
    fireEvent.press(screen.getByTestId('event-delete'));
    expect(screen.getByText('Delete "First call"?')).toBeOnTheScreen();
    expect(callsTo(CrmAppDeleteReminderDocument)).toHaveLength(0);
    await act(async () => fireEvent.press(screen.getByTestId('event-delete-dialog-confirm')));
    expect(screen.getByTestId('event-delete-dialog-error')).toHaveTextContent(
      'Not yours to delete',
    );

    rows = [];
    serve();
    await act(async () => fireEvent.press(screen.getByTestId('event-delete-dialog-confirm')));
    expect(callsTo(CrmAppDeleteReminderDocument).at(-1)?.[1]).toEqual({ id: 'r1' });
    expect(await screen.findByText('No reminders.')).toBeOnTheScreen();
    expect(screen.queryByTestId('event-sheet')).toBeNull();
  });

  it('offers a retry when the reminders could not load', async () => {
    serve(
      new Map<unknown, Handler>([
        [CrmAppRemindersDocument, () => Promise.reject(new Error('offline'))],
      ]),
    );
    show();
    expect(await screen.findByText('offline')).toBeOnTheScreen();
    rows = [reminder('r9', 'Back online', '2026-12-02T10:00:00.000Z')];
    serve();
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByText('Back online')).toBeOnTheScreen();
  });
});
