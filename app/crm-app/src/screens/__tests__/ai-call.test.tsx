import { act, fireEvent, screen, within } from '@testing-library/react-native';

import type { CallLead } from '@/features/calls/callLine';
import { AI_CALL_POLL_MS } from '@/features/calls/useAiCall';
import * as docs from '@/graphql/call';
import { CrmAppCreateCallPromptDocument } from '@/graphql/callPrompts';
import { CrmAppCallWorkflowsDocument } from '@/graphql/callWorkflows';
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
const carrier = (provider: 'TWILIO' | 'VOBIZ', over: Record<string, unknown> = {}) => ({
  provider,
  configured: true,
  missing: [],
  from_number: provider === 'TWILIO' ? '+15550100' : '+918071234567',
  recording_enabled: true,
  live_transcription: true,
  supports_hold: provider === 'TWILIO',
  realtime_ai: provider === 'VOBIZ',
  ...over,
});
const SETUP = {
  crmCallPrompts: [
    { id: 'p1', name: 'Creator pitch', language: 'hi-IN' },
    { id: 'p2', name: 'Follow-up', language: 'auto' },
  ],
  crmCallFromNumber: '+15550100',
  crmCallSetup: {
    configured: true,
    missing: [],
    can_configure: true,
    provider: 'TWILIO',
    providers: [carrier('TWILIO'), carrier('VOBIZ', { configured: false, missing: ['auth_id'] })],
  },
  crmAiCallOptions: {
    realtime_available: true,
    stt_model: 'saarika:v2.5',
    tts_model: 'bulbul:v2',
    voices: ['anushka', 'meera'],
    default_voice: 'anushka',
  },
};
/** Both carriers can call; Vobiz talks in real time. */
const BOTH = {
  ...SETUP,
  crmCallSetup: { ...SETUP.crmCallSetup, providers: [carrier('TWILIO'), carrier('VOBIZ')] },
};
type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppAiCallSetupDocument) return SETUP;
    // A CRM agent may not read the model list: the picker stays hidden.
    if (doc === docs.CrmAppAiModelOptionsDocument) throw new Error('Access Denied');
    if (doc === docs.CrmAppStartAiCallDocument)
      return { startCrmAiCall: { ok: true, message: '', code: null, log_id: 'log1' } };
    if (doc === docs.CrmAppReconcileCallDocument)
      return { reconcileCrmCall: { ok: true, status: 'RINGING' } };
    if (doc === CrmAppCallWorkflowsDocument) return { crmCallWorkflows: [] };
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
      provider: 'TWILIO',
      ai_model: null,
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

  it('leaves the voice, the model and the contact’s name to the server when there are none', async () => {
    open({ ...LEAD, contactName: undefined });
    await pickAndStart();
    expect(callsTo(docs.CrmAppStartAiCallDocument)[0]?.[1]).toMatchObject({
      voice: null,
      ai_model: null,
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
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppAiCallSetupDocument,
          () => ({
            ...SETUP,
            crmCallSetup: {
              ...SETUP.crmCallSetup,
              providers: [carrier('TWILIO', { missing: ['auth_token'] })],
            },
          }),
        ],
        [
          docs.CrmAppStartAiCallDocument,
          () => ({
            startCrmAiCall: {
              ok: false,
              message: 'Twilio is not configured.',
              code: 'TWILIO_NOT_CONFIGURED',
              log_id: null,
            },
          }),
        ],
      ]),
    );
    open();
    await pickAndStart();
    expect(screen.getByTestId('twilio-setup-notice')).toHaveTextContent(/Auth Token/);
    expect(screen.queryByTestId('ai-call-error')).toBeNull();
    fireEvent.press(screen.getByTestId('twilio-configure'));
    expect(mockNav.navigate).toHaveBeenCalledWith('TwilioSetup');
  });

  it('shows the Vobiz notice, with its own fields, when Vobiz refused the call', async () => {
    refuse({ message: 'Vobiz is not configured.', code: 'VOBIZ_NOT_CONFIGURED', log_id: null });
    open();
    await pickAndStart();
    expect(screen.getByTestId('carrier-setup-notice-VOBIZ')).toHaveTextContent(/Auth ID/);
    fireEvent.press(screen.getByTestId('carrier-configure-VOBIZ'));
    expect(mockNav.navigate).toHaveBeenCalledWith('TwilioSetup', { provider: 'VOBIZ' });
  });

  it('names the one carrier that can call, turn by turn, with the Servam voices', async () => {
    open();
    expect(await screen.findByTestId('ai-call-provider')).toHaveTextContent(/Twilio/);
    expect(screen.queryByTestId('ai-call-provider-VOBIZ')).toBeNull();
    expect(screen.getByText('Twilio AI calls answer one turn at a time.')).toBeOnTheScreen();
    expect(screen.queryByTestId('ai-call-realtime')).toBeNull();
    // Without the right to read the models, the call runs on the default one.
    expect(screen.queryByTestId('ai-call-model')).toBeNull();
  });

  it('calls through Vobiz in real time, in the voices of the real-time model', async () => {
    serve(new Map<unknown, Handler>([[docs.CrmAppAiCallSetupDocument, () => BOTH]]));
    open();
    fireEvent.press(await screen.findByTestId('ai-call-prompt-p1'));
    fireEvent.press(screen.getByTestId('ai-call-voice-karun'));
    fireEvent.press(screen.getByTestId('ai-call-provider-VOBIZ'));
    expect(screen.getByTestId('ai-call-realtime')).toHaveTextContent('Real-time');
    expect(screen.getByText(/listens and answers as the lead speaks/)).toBeOnTheScreen();
    // The Servam list gives way to the real-time voices, and the voice picked before is cleared.
    expect(screen.queryByTestId('ai-call-voice-karun')).toBeNull();
    expect(screen.getByTestId('ai-call-voice-')).toHaveTextContent('Default (Anushka)');
    expect(screen.getByTestId('ai-call-voice-')).toBeChecked();
    fireEvent.press(screen.getByTestId('ai-call-voice-meera'));
    await start();
    expect(callsTo(docs.CrmAppStartAiCallDocument)[0]?.[1]).toMatchObject({
      provider: 'VOBIZ',
      voice: 'meera',
      ai_model: null,
    });
    const stage = within(screen.getByTestId('ai-call-stage'));
    expect(stage.getByText('+918071234567')).toBeOnTheScreen();
    expect(stage.getByText('Real-time')).toBeOnTheScreen();
  });

  it('leaves the carrier to a server that names none', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppAiCallSetupDocument,
          () => ({
            ...SETUP,
            crmCallSetup: { ...SETUP.crmCallSetup, provider: null, providers: [] },
          }),
        ],
      ]),
    );
    open();
    await pickAndStart();
    expect(screen.queryByTestId('ai-call-provider')).toBeNull();
    expect(callsTo(docs.CrmAppStartAiCallDocument)[0]?.[1]).toMatchObject({ provider: null });
    // The stage falls back to the number the server calls from.
    expect(within(screen.getByTestId('ai-call-stage')).getByText('+15550100')).toBeOnTheScreen();
  });

  it('lets an AI manager pick the model the agent thinks with', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppAiModelOptionsDocument,
          () => ({
            openAiModelOptions: {
              default_model: 'gpt-6-mini',
              options: [{ id: 'gpt-6-mini' }, { id: 'gpt-6-luna' }],
            },
          }),
        ],
      ]),
    );
    open();
    const luna = await screen.findByTestId('ai-call-model-gpt-6-luna');
    expect(screen.getByTestId('ai-call-model-none')).toHaveTextContent('Default (gpt-6-mini)');
    fireEvent.press(screen.getByTestId('ai-call-prompt-p1'));
    fireEvent.press(luna);
    await start();
    expect(callsTo(docs.CrmAppStartAiCallDocument)[0]?.[1]).toMatchObject({
      ai_model: 'gpt-6-luna',
    });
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

describe('AiCallSheet — Add Static Content and the Dynamic Content', () => {
  const NEW_PROMPT = { id: 'p9', name: 'Quick pitch', language: 'auto' };
  /** No active prompt until one is added here; then the server lists it. */
  const noPromptsYet = (create: Handler) => {
    let added = false;
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppAiCallSetupDocument,
          () => ({ ...SETUP, crmCallPrompts: added ? [NEW_PROMPT] : [] }),
        ],
        [
          CrmAppCreateCallPromptDocument,
          (vars) => {
            const answer = create(vars);
            added = true;
            return answer;
          },
        ],
      ]),
    );
  };

  it('adds Static Content when none is active, then calls with it picked', async () => {
    noPromptsYet(() => ({ createCrmCallPrompt: { id: 'p9' } }));
    open();
    fireEvent.press(await screen.findByTestId('ai-call-add-prompt'));
    expect(screen.getByTestId('ai-call-quick-prompt')).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('prompt-save')));
    expect(callsTo(CrmAppCreateCallPromptDocument)).toHaveLength(0);
    fireEvent.changeText(screen.getByTestId('prompt-name'), 'Quick pitch');
    fireEvent.changeText(
      screen.getByTestId('prompt-context'),
      'Introduce Duncit pods to the owner.',
    );
    await act(async () => fireEvent.press(screen.getByTestId('prompt-save')));
    expect(callsTo(CrmAppCreateCallPromptDocument)[0]?.[1]).toEqual({
      input: {
        name: 'Quick pitch',
        description: '',
        language: 'auto',
        context: 'Introduce Duncit pods to the owner.',
        is_active: true,
      },
    });
    expect(callsTo(docs.CrmAppAiCallSetupDocument)).toHaveLength(2);
    expect(screen.queryByTestId('ai-call-quick-prompt')).toBeNull();
    expect(screen.queryByTestId('ai-call-no-prompts')).toBeNull();
    await start();
    expect(callsTo(docs.CrmAppStartAiCallDocument)[0]?.[1]).toMatchObject({ prompt_id: 'p9' });
  });

  it('keeps the form with the reason when the Static Content cannot be saved, and cancels back to the call', async () => {
    noPromptsYet(() => Promise.reject(new Error('Name already used')));
    open();
    fireEvent.press(await screen.findByTestId('ai-call-add-prompt'));
    fireEvent.changeText(screen.getByTestId('prompt-name'), 'Quick pitch');
    fireEvent.changeText(
      screen.getByTestId('prompt-context'),
      'Introduce Duncit pods to the owner.',
    );
    await act(async () => fireEvent.press(screen.getByTestId('prompt-save')));
    expect(screen.getByTestId('ai-call-quick-prompt-error')).toHaveTextContent(/Name already used/);
    fireEvent.press(screen.getByTestId('ai-call-quick-prompt-cancel'));
    expect(screen.queryByTestId('ai-call-quick-prompt')).toBeNull();
    expect(screen.getByTestId('ai-call-no-prompts')).toBeOnTheScreen();
  });

  it('names the active Dynamic Content the AI may use, read only, until the call is placed', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          CrmAppCallWorkflowsDocument,
          () => ({
            crmCallWorkflows: [
              { id: 'w1', name: 'Venue follow-up', entry_conditions: 'x', is_active: true },
              { id: 'w2', name: 'Host intro', entry_conditions: 'y', is_active: true },
            ],
          }),
        ],
      ]),
    );
    open();
    expect(await screen.findByTestId('ai-call-workflows')).toHaveTextContent(
      'The AI can use these workflows: Venue follow-up, Host intro',
    );
    expect(callsTo(CrmAppCallWorkflowsDocument)[0]?.[1]).toEqual({ filter: { is_active: true } });
    await pickAndStart();
    expect(screen.queryByTestId('ai-call-workflows')).toBeNull();
  });

  it('shows no Dynamic Content line when none is active or they cannot be read, and logs the failure', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    serve(
      new Map<unknown, Handler>([
        [CrmAppCallWorkflowsDocument, () => Promise.reject(new Error('Forbidden'))],
      ]),
    );
    open();
    await screen.findByTestId('ai-call-prompt-p1');
    expect(screen.queryByTestId('ai-call-workflows')).toBeNull();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('crm-app/ActiveWorkflowsInfo/workflowsUnavailable'),
      expect.anything(),
    );
    warn.mockRestore();
  });
});
