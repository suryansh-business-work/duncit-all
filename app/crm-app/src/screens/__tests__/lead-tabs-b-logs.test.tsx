import { Linking } from 'react-native';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import type { Lead } from '@/features/leads/useLead';
import { makeManualLogSchema } from '@/forms/manual-log';
import * as docs from '@/graphql/leadTabsB';
import { fallbackT } from '@/i18n/fallback';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { ManualLogsTab } from '../lead/tabs/ManualLogsTab';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** Lead › Manual Logs: the team's rich notes by day, @mentions, edits, deletes and their history. */

const request = gqlRequest as jest.Mock;
const { __injected: injected } = jest.requireMock('react-native-webview') as {
  __injected: jest.Mock;
};
const ASHA = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const MEERA = 'bbbbbbbbbbbbbbbbbbbbbbbb';
/** A log as the portal's editor writes one: everything in it must survive the phone. */
const RICH =
  '<h2>Visit</h2><p>Liked the <strong>turf</strong>, see <a target="_blank" rel="noreferrer" href="https://turf.in">site</a></p>' +
  '<ul><li><p>Two courts</p></li></ul><img src="https://ik.imagekit.io/x/turf.png" alt="Turf">' +
  '<table style="min-width: 50px"><tbody><tr><th colspan="1" rowspan="1"><p>Rate</p></th></tr><tr><td colspan="1" rowspan="1"><p>900</p></td></tr></tbody></table>' +
  `<p>Ask <span data-type="mention" class="rich-text-mention" data-id="${ASHA}" data-label="Asha">@Asha</span></p>`;
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
const log = (over: Record<string, unknown>) => ({
  id: 'n0',
  type: 'NOTE',
  summary: '',
  target: '',
  body_html: '',
  body_text: '',
  created_by: 'u1',
  created_at: minutesAgo(5),
  updated_by: null,
  updated_at: null,
  deleted_by: null,
  deleted_at: null,
  is_deleted: false,
  can_change: false,
  ...over,
});
const LOGS = [
  log({
    id: 'n1',
    summary: 'Visited',
    body_html: RICH,
    body_text: 'Visit',
    updated_by: 'u1',
    updated_at: minutesAgo(2),
    can_change: true,
  }),
  log({
    id: 'n2',
    created_by: 'u2',
    deleted_by: 'u2',
    deleted_at: minutesAgo(1),
    is_deleted: true,
  }),
  log({
    id: 'n3',
    summary: 'Old call',
    body_html: '<p>Budget <b>5k</b></p>',
    created_by: 'u2',
    created_at: daysAgo(45),
  }),
  log({
    id: 'n4',
    body_text: 'Written before <rich> text',
    created_at: daysAgo(50),
    can_change: true,
  }),
  log({ id: null, type: 'NOTE_CREATED', target: 'n1', created_by: 'u1' }),
];
const LEAD: Lead = {
  id: 'v1',
  name: 'Smash Arena',
  city: 'Pune',
  lead_status: 'Contacted',
  priority: 'High',
  assigned_to: 'Asha',
  next_follow_up_date: null,
  contacts: [],
  activity_log: [],
};

type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppLeadLogsDocument) return { venue: { id: 'v1', activity_log: LOGS } };
    if (doc === docs.CrmAppUsersByIdsDocument)
      return {
        crmUsersByIds: [
          {
            id: 'u1',
            name: 'Asha Rao',
            email: 'asha@duncit.com',
            roles: ['CRM_MANAGER'],
            is_staff: true,
          },
          { id: 'u2', name: 'Ravi', email: null, roles: [], is_staff: false },
        ],
      };
    if (doc === docs.CrmAppMentionSearchDocument)
      return { crmAssignableUsers: [{ id: MEERA, name: 'Meera Shah', email: 'meera@duncit.com' }] };
    if (doc === docs.CrmAppAddManualLogDocument) return { addCrmManualLog: { id: 'n9' } };
    if (doc === docs.CrmAppUpdateManualLogDocument) return { updateCrmManualLog: { id: 'n1' } };
    if (doc === docs.CrmAppDeleteManualLogDocument) return { deleteCrmManualLog: { id: 'n1' } };
    throw new Error('unexpected operation');
  });
/** The first of several nodes with one test id (a name shows on a card and in the history). */
const first = (testID: string) => {
  const [node] = screen.getAllByTestId(testID);
  if (!node) throw new Error(`no ${testID}`);
  return node;
};
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
/** Opens the log's editor; its page is then spoken for with pageSays. */
const openEditor = () => {
  fireEvent.press(screen.getByTestId('manual-log-body'));
  return screen.getByTestId('manual-log-body-editor-editor');
};
const pageSays = (message: unknown) =>
  fireEvent(screen.getByTestId('manual-log-body-editor-editor'), 'message', {
    nativeEvent: { data: JSON.stringify(message) },
  });
const closeEditor = () => fireEvent.press(screen.getByTestId('manual-log-body-editor-done'));
const save = () => act(async () => fireEvent.press(screen.getByTestId('manual-log-save')));
const editLog = async (at: number) => {
  await screen.findByText('Visited');
  const button = screen.getAllByTestId('manual-log-edit')[at];
  if (!button) throw new Error('no log to edit');
  fireEvent.press(button);
};
const onChanged = jest.fn();
const renderTab = () =>
  renderWithTheme(<ManualLogsTab kind="VENUE_LEAD" id="v1" lead={LEAD} onChanged={onChanged} />);

beforeEach(() => {
  jest.clearAllMocks();
  serve();
});

describe('ManualLogsTab', () => {
  it('lists the logs by day with their authors, edits, deleted placeholders and history', async () => {
    renderTab();
    expect(await screen.findByText('Visited')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppLeadLogsDocument)[0]?.[1]).toMatchObject({
      id: 'v1',
      venue: true,
      host: false,
    });
    expect(screen.getByText('Budget 5k')).toBeOnTheScreen();
    expect(screen.getByText('Written before <rich> text')).toBeOnTheScreen();
    expect(screen.getByText('This log was deleted')).toBeOnTheScreen();
    expect(screen.getByText(/^Edited /)).toBeOnTheScreen();
    expect(screen.getByText('Log activity')).toBeOnTheScreen();
    expect(screen.getByText('Created')).toBeOnTheScreen();
    expect(await screen.findAllByText('Asha Rao')).not.toHaveLength(0);
    expect(callsTo(docs.CrmAppUsersByIdsDocument)[0]?.[1]).toEqual({ ids: ['u1', 'u2'] });
    // Only the logs the server lets this user change offer edit and delete.
    expect(screen.getAllByTestId('manual-log-edit')).toHaveLength(2);
  });

  it('shows a log as it was written: heading, bold, link, list, picture, table and mention', async () => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderTab();
    await screen.findByText('Visited');
    const body = within(first('manual-log-body-view'));
    expect(body.getByRole('heading', { name: 'Visit' })).toBeOnTheScreen();
    expect(body.getByText('turf')).toHaveStyle({ fontWeight: '700' });
    expect(body.getByText('Two courts')).toBeOnTheScreen();
    expect(body.getByTestId('rich-text-image').props.source).toEqual({
      uri: 'https://ik.imagekit.io/x/turf.png',
    });
    expect(within(body.getByTestId('rich-text-table')).getByText('900')).toBeOnTheScreen();
    expect(body.getByText('@Asha')).toBeOnTheScreen();
    fireEvent.press(body.getByText('site'));
    expect(Linking.openURL).toHaveBeenCalledWith('https://turf.in');
  });

  it('keeps a window: the last 30 days leave out an older log', async () => {
    renderTab();
    expect(await screen.findByText('Old call')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('manual-log-range-month'));
    expect(screen.queryByText('Old call')).toBeNull();
    expect(screen.getByText('Visited')).toBeOnTheScreen();
  });

  it('opens a person: staff with email and roles, a former member without them', async () => {
    renderTab();
    await screen.findAllByText('Asha Rao');
    fireEvent.press(first('person-u1'));
    expect(screen.getByText('asha@duncit.com')).toBeOnTheScreen();
    expect(screen.getByText('CRM_MANAGER')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('person-sheet-close'));
    fireEvent.press(first('person-u2'));
    expect(
      screen.getByText(
        'This person is no longer on the CRM team, so their contact details are hidden.',
      ),
    ).toBeOnTheScreen();
  });

  it('writes a rich log, refusing an empty one, with a teammate picked after "@"', async () => {
    renderTab();
    fireEvent.press(await screen.findByTestId('manual-log-add'));
    await save();
    expect(screen.getByText('Write something in the log before saving.')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('manual-log-title'), 'Follow up');
    openEditor();
    pageSays({ type: 'mention', query: 'Me' });
    fireEvent.press(await screen.findByTestId(`mention-${MEERA}`));
    expect(callsTo(docs.CrmAppMentionSearchDocument)[0]?.[1]).toEqual({ search: 'Me', limit: 8 });
    expect(injected).toHaveBeenLastCalledWith(
      expect.stringContaining(`{"type":"mention","id":"${MEERA}","label":"Meera Shah"}`),
    );
    const body = `<p>Call <span data-type="mention" class="rich-text-mention" data-id="${MEERA}" data-label="Meera Shah">@Meera Shah</span>&nbsp;</p>`;
    pageSays({ type: 'change', html: body });
    closeEditor();
    await save();
    expect(callsTo(docs.CrmAppAddManualLogDocument)[0]?.[1]).toEqual({
      input: {
        entity_type: 'VENUE_LEAD',
        entity_id: 'v1',
        summary: 'Follow up',
        body_html: body,
        body_text: 'Call @Meera Shah',
      },
    });
    await waitFor(() => expect(screen.queryByTestId('manual-log-form')).toBeNull());
    expect(onChanged).toHaveBeenCalled();
  });

  it('loses nothing of a rich log when only its title is edited', async () => {
    renderTab();
    await editLog(0);
    expect(screen.getByText('Edit manual log')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('manual-log-title'), 'Second visit');
    await save();
    expect(callsTo(docs.CrmAppUpdateManualLogDocument)[0]?.[1]).toMatchObject({
      input: { log_id: 'n1', summary: 'Second visit', body_html: RICH },
    });
  });

  it('opens the stored body in the editor and saves what the editor answers', async () => {
    renderTab();
    await editLog(0);
    const { html } = openEditor().props.source as { html: string };
    // Every tag of the stored body is in the page's script, as a string.
    expect(html.split(String.fromCharCode(92, 117) + '003c').join('<')).toContain(
      JSON.stringify(RICH),
    );
    pageSays({ type: 'change', html: `${RICH}<p>More</p>` });
    closeEditor();
    await save();
    expect(callsTo(docs.CrmAppUpdateManualLogDocument)[0]?.[1]).toMatchObject({
      input: { body_html: `${RICH}<p>More</p>` },
    });
  });

  it('edits a log written before bodies were rich, its text kept', async () => {
    renderTab();
    await editLog(1);
    await save();
    expect(callsTo(docs.CrmAppUpdateManualLogDocument)[0]?.[1]).toMatchObject({
      input: {
        log_id: 'n4',
        body_html: '<p>Written before &lt;rich&gt; text</p>',
        body_text: 'Written before <rich> text',
      },
    });
  });

  it('keeps the form open with the reason when a change is refused', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppUpdateManualLogDocument,
          () => Promise.reject(new Error('Only the person who wrote this log can change it.')),
        ],
      ]),
    );
    renderTab();
    await editLog(0);
    openEditor();
    pageSays({ type: 'change', html: '<p>New</p>' });
    closeEditor();
    await save();
    expect(
      await screen.findByText('Only the person who wrote this log can change it.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('manual-log-cancel'));
    expect(screen.queryByTestId('manual-log-form')).toBeNull();
  });

  it('deletes a log only after confirming, and says when the delete fails', async () => {
    renderTab();
    await screen.findByText('Visited');
    fireEvent.press(first('manual-log-delete'));
    expect(screen.getByText('Delete this log?')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('manual-log-delete-confirm-cancel'));
    expect(callsTo(docs.CrmAppDeleteManualLogDocument)).toHaveLength(0);

    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppDeleteManualLogDocument, () => Promise.reject(new Error('Log not found'))],
      ]),
    );
    fireEvent.press(first('manual-log-delete'));
    await act(async () => fireEvent.press(screen.getByTestId('manual-log-delete-confirm-confirm')));
    expect(callsTo(docs.CrmAppDeleteManualLogDocument)[0]?.[1]).toEqual({
      entity_type: 'VENUE_LEAD',
      entity_id: 'v1',
      log_id: 'n1',
    });
    expect(await screen.findByText('Log not found')).toBeOnTheScreen();
  });

  it('says when there are no logs, and offers a retry when they cannot be read', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppLeadLogsDocument, () => Promise.reject(new Error('Network down'))],
      ]),
    );
    renderTab();
    expect(await screen.findByText('Network down')).toBeOnTheScreen();
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppLeadLogsDocument, () => ({ venue: { id: 'v1', activity_log: [] } })],
      ]),
    );
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(
      await screen.findByText(
        'No manual logs in this window. Capture conversations, follow-ups, or decisions here.',
      ),
    ).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppUsersByIdsDocument)).toHaveLength(0);
  });
});

describe('manual log rules', () => {
  const schema = makeManualLogSchema(fallbackT);
  const messages = (input: unknown) => {
    const result = schema.safeParse(input);
    return result.success ? [] : result.error.issues.map((issue) => issue.message);
  };

  it('needs the log itself; the title is optional but capped like the server', () => {
    expect(messages({ summary: '', body: '<p>Met the owner</p>' })).toEqual([]);
    expect(messages({ summary: '', body: '<img src="https://x/a.png">' })).toEqual([]);
    ['', '<p></p>', '<p>&nbsp;<br></p>'].forEach((body) =>
      expect(messages({ summary: '', body })).toEqual([
        'Write something in the log before saving.',
      ]),
    );
    expect(messages({ summary: 'x'.repeat(201), body: '<p>ok</p>' })).toEqual([
      'Keep it under 200 characters',
    ]);
  });

  it('refuses a log whose stored HTML would pass the server’s limit', () => {
    expect(messages({ summary: '', body: `<p>${'x'.repeat(100_000)}</p>` })).toEqual([
      'This log is too long. Split it into two logs.',
    ]);
  });
});
