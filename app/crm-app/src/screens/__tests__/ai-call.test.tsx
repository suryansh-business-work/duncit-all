import { act, fireEvent, screen, within } from '@testing-library/react-native';

import type { CallLead } from '@/features/calls/callLine';
import { AI_CALL_POLL_MS } from '@/features/calls/useAiCall';
import * as docs from '@/graphql/call';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { AiCallSheet } from '../call/AiCallSheet';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn() };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav }));

/** AI Call: the Static Content and voice are picked, the server calls, and Twilio's status is followed to the end. */

const request = gqlRequest as jest.Mock;
const LEAD: CallLead = {
  to: '9811000001',
  kind: 'CREATOR_LEAD',
  leadId: 'c1',
  leadName: 'Riya',
  contactName: 'Riya S',
};
const SETUP = {
  crmCallPrompts: [
    { id: 'p1', name: 'Creator pitch', language: 'hi-IN' },
    { id: 'p2', name: 'Follow-up', language: 'auto' },
  ],
  crmCallFromNumber: '+15550100',
  crmCallSetup: { missing: ['auth_token'], can_configure: true },
};
type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppAiCallSetupDocument) return SETUP;
    if (doc === docs.CrmAppStartAiCallDocument)
      return { startCrmAiCall: { ok: true, message: '', code: null, log_id: 'log1' } };
    if (doc === docs.CrmAppReconcileCallDocument)
      return { reconcileCrmCall: { ok: true, status: 'RINGING' } };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const refuse = (answer: object) =>
  serve(
    new Map<unknown, Handler>([
      [docs.CrmAppStartAiCallDocument, () => ({ startCrmAiCall: { ok: false, ...answer } })],
    ]),
  );
const open = (lead: CallLead | null = LEAD, onClose = jest.fn()) => {
  renderWithTheme(<AiCallSheet lead={lead} onClose={onClose} />);
  return onClose;
};
const start = () => act(async () => fireEvent.press(screen.getByTestId('ai-call-start')));
const pickAndStart = async () => {
  fireEvent.press(await screen.findByTestId('ai-call-prompt-p1'));
  await start();
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  serve();
});

describe('AiCallSheet', () => {
  it('is closed without somebody to call', () => {
    open(null);
    expect(screen.queryByTestId('ai-call-sheet')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it('offers the active Static Content with its language, and the voices', async () => {
    open();
    expect(screen.getByText('AI Call · Riya')).toBeOnTheScreen();
    expect(await screen.findByText('Creator pitch · hi-IN')).toBeOnTheScreen();
    expect(screen.getByText('Follow-up')).toBeOnTheScreen();
    expect(screen.getByTestId('ai-call-voice-anushka')).toHaveTextContent(/Anushka/);
  });

  it('will not call without a Static Content', async () => {
    open();
    await screen.findByTestId('ai-call-prompt-p1');
    await start();
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppStartAiCallDocument)).toHaveLength(0);
  });

  it('calls with the picked content and voice, shows who is called from where, and follows the status', async () => {
    jest.useFakeTimers();
    open();
    fireEvent.press(await screen.findByTestId('ai-call-prompt-p2'));
    fireEvent.press(screen.getByTestId('ai-call-voice-karun'));
    await start();
    expect(callsTo(docs.CrmAppStartAiCallDocument)[0]?.[1]).toEqual({
      entity_type: 'CREATOR_LEAD',
      id: 'c1',
      contact_number: '9811000001',
      prompt_id: 'p2',
      voice: 'karun',
      contact_name: 'Riya S',
    });
    const stage = within(screen.getByTestId('ai-call-stage'));
    expect(stage.getByText('+15550100')).toBeOnTheScreen();
    expect(stage.getByText('+91 9811000001')).toBeOnTheScreen();
    expect(screen.getByTestId('ai-call-status')).toHaveTextContent('Connecting…');
    // While it goes on, the sheet is cancelled; once it is over, it is closed.
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(AI_CALL_POLL_MS);
    });
    expect(callsTo(docs.CrmAppReconcileCallDocument)[0]?.[1]).toEqual({ log_id: 'log1' });
    expect(screen.getByTestId('ai-call-status')).toHaveTextContent('Ringing…');

    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppReconcileCallDocument,
          () => ({ reconcileCrmCall: { ok: true, status: 'COMPLETED' } }),
        ],
      ]),
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(AI_CALL_POLL_MS);
    });
    expect(screen.getByTestId('ai-call-status')).toHaveTextContent('Call over');
    expect(screen.getByText('Close')).toBeOnTheScreen();
    const checks = callsTo(docs.CrmAppReconcileCallDocument).length;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(AI_CALL_POLL_MS * 3);
    });
    expect(callsTo(docs.CrmAppReconcileCallDocument)).toHaveLength(checks);
  });

  it('leaves the voice and the contact’s name to the server when there are none', async () => {
    open({ ...LEAD, contactName: undefined });
    await pickAndStart();
    expect(callsTo(docs.CrmAppStartAiCallDocument)[0]?.[1]).toMatchObject({
      voice: null,
      contact_name: null,
    });
  });

  it('says why a call was not placed, in the server’s words or its own', async () => {
    refuse({ message: 'This contact opted out.', code: 'OPTED_OUT', log_id: null });
    open();
    await pickAndStart();
    expect(screen.getByTestId('ai-call-error')).toHaveTextContent(/This contact opted out\./);
    expect(screen.queryByTestId('ai-call-stage')).toBeNull();

    refuse({ message: '', code: null, log_id: null });
    await start();
    expect(screen.getByTestId('ai-call-error')).toHaveTextContent(/Could not place the call\./);

    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppStartAiCallDocument, () => Promise.reject(new Error('Servam is down'))],
      ]),
    );
    await start();
    expect(screen.getByTestId('ai-call-error')).toHaveTextContent(/Servam is down/);
  });

  it('shows what Twilio is missing instead of an error when the call line is not set up', async () => {
    refuse({
      message: 'Twilio is not configured.',
      code: 'TWILIO_NOT_CONFIGURED',
      log_id: null,
    });
    open();
    await pickAndStart();
    expect(screen.getByTestId('twilio-setup-notice')).toHaveTextContent(/Auth Token/);
    expect(screen.queryByTestId('ai-call-error')).toBeNull();
    fireEvent.press(screen.getByTestId('twilio-configure'));
    expect(mockNav.navigate).toHaveBeenCalledWith('TwilioSetup');
  });

  it('cannot call without any active Static Content, and closes', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppAiCallSetupDocument, () => ({ ...SETUP, crmCallPrompts: [] })],
      ]),
    );
    const onClose = open();
    expect(await screen.findByTestId('ai-call-no-prompts')).toBeOnTheScreen();
    expect(screen.getByTestId('ai-call-start')).toBeDisabled();
    fireEvent.press(screen.getByTestId('ai-call-dismiss'));
    expect(onClose).toHaveBeenCalled();
  });

  it('retries when the Static Content could not be read', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppAiCallSetupDocument, () => Promise.reject(new Error('Network down'))],
      ]),
    );
    open();
    expect(await screen.findByText('Network down')).toBeOnTheScreen();
    serve();
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByTestId('ai-call-prompt-p1')).toBeOnTheScreen();
  });
});
