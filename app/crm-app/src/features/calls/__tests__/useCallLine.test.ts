import { act, renderHook } from '@testing-library/react-native';

import * as docs from '@/graphql/call';
import { gqlRequest } from '@/services/graphql.client';
import type { CallLead } from '../callLine';
import { CALL_POLL_MAX_MS, CALL_POLL_MS, useCallStore } from '../callStore';
import { useCallLine } from '../useCallLine';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** Placing and driving a call on the CRM call line: what each failure leaves on screen, and what outlives the screen. */

const request = gqlRequest as jest.Mock;
const LEAD: CallLead = { to: '9811000001', kind: 'HOST_LEAD', leadId: 'h1', leadName: 'Run Club' };
const OTHER: CallLead = { to: '9822000002', kind: 'VENUE_LEAD', leadId: 'v9', leadName: 'Cafe' };
const FALLBACK = 'Could not place the call.';
const ACTIVE = {
  id: 'log9',
  entity_type: 'VENUE_LEAD',
  entity_id: 'v9',
  contact_name: 'Meera',
  contact_value: '9822000002',
  status: 'IN_PROGRESS',
  answered_at: null,
  muted: false,
  on_hold: false,
  transcript_segments: [],
};

type Handler = (vars: Record<string, unknown>) => unknown;
const serve = (handlers: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown>) => {
    const handler = handlers.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppActiveCallDocument) return { myActiveCrmCall: null };
    if (doc === docs.CrmAppStartCallDocument)
      return { startCrmPortalCall: { ok: true, message: '', code: null, log_id: 'log1' } };
    if (doc === docs.CrmAppReconcileCallDocument)
      return { reconcileCrmCall: { ok: true, status: 'RINGING' } };
    if (doc === docs.CrmAppControlCallDocument)
      return {
        controlCrmCall: {
          ok: true,
          message: '',
          status: 'IN_PROGRESS',
          muted: vars.action === 'MUTE',
          on_hold: false,
        },
      };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const mount = (lead: CallLead = LEAD) => renderHook(() => useCallLine(lead, FALLBACK));

const placed = async (handlers: Map<unknown, Handler> = new Map()) => {
  serve(handlers);
  const hook = mount();
  await act(async () => hook.result.current.start());
  return hook;
};
/** Let the poll's timer and the request behind it run. */
const tick = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  serve();
  act(() => useCallStore.getState().stop());
});
afterEach(() => {
  jest.useRealTimers();
});

describe('useCallLine', () => {
  it('controls nothing before a call is placed', async () => {
    const { result } = mount();
    await tick(0);
    let accepted = true;
    await act(async () => {
      accepted = await result.current.control('MUTE');
    });
    expect(accepted).toBe(false);
    expect(callsTo(docs.CrmAppControlCallDocument)).toHaveLength(0);
  });

  it('places the call without a contact name when the contact has none', async () => {
    const { result } = await placed();
    expect(result.current.logId).toBe('log1');
    expect(result.current.status).toBe('INITIATED');
    expect(result.current.lead).toEqual(LEAD);
    expect(callsTo(docs.CrmAppStartCallDocument)[0]?.[1]).toMatchObject({
      entity_type: 'HOST_LEAD',
      id: 'h1',
      contact_name: null,
    });
  });

  it('shows the portal’s words when a refusal carries no message or code', async () => {
    const { result } = await placed(
      new Map<unknown, Handler>([
        [
          docs.CrmAppStartCallDocument,
          () => ({ startCrmPortalCall: { ok: false, message: '', code: null, log_id: null } }),
        ],
      ]),
    );
    expect(result.current.error).toBe(FALLBACK);
    expect(result.current.errorCode).toBe('UNKNOWN');
    expect(result.current.logId).toBeNull();
    expect(result.current.live).toBe(false);
  });

  it('keeps the call as it was when Twilio refuses a control, with its reason', async () => {
    const { result } = await placed(
      new Map<unknown, Handler>([
        [
          docs.CrmAppControlCallDocument,
          () => ({
            controlCrmCall: {
              ok: false,
              message: 'The call has ended',
              status: 'COMPLETED',
              muted: false,
              on_hold: false,
            },
          }),
        ],
      ]),
    );
    let accepted = true;
    await act(async () => {
      accepted = await result.current.control('HOLD');
    });
    expect(accepted).toBe(false);
    expect(result.current.error).toBe('The call has ended');
    expect(result.current.onHold).toBe(false);
    expect(result.current.busy).toBeNull();
  });

  it('falls back to the portal’s words when a control fails outright', async () => {
    const { result } = await placed(
      new Map<unknown, Handler>([
        [docs.CrmAppControlCallDocument, () => Promise.reject(new Error(''))],
      ]),
    );
    await act(async () => {
      await result.current.control('END');
    });
    expect(result.current.error).toBe(FALLBACK);
    expect(result.current.busy).toBeNull();
  });

  it('sends one control at a time', async () => {
    const { result } = await placed(
      new Map<unknown, Handler>([
        [docs.CrmAppControlCallDocument, () => new Promise(() => undefined)],
      ]),
    );
    act(() => {
      void result.current.control('MUTE');
    });
    let second = true;
    await act(async () => {
      second = await result.current.control('END');
    });
    expect(second).toBe(false);
    expect(callsTo(docs.CrmAppControlCallDocument)).toHaveLength(1);
  });

  it('asks Twilio at once after End, so the call is over without waiting for the next check', async () => {
    const { result } = await placed(
      new Map<unknown, Handler>([
        [
          docs.CrmAppReconcileCallDocument,
          () => ({ reconcileCrmCall: { ok: true, status: 'COMPLETED' } }),
        ],
      ]),
    );
    await act(async () => {
      await result.current.control('END');
    });
    await tick(0);
    expect(result.current.status).toBe('COMPLETED');
    expect(result.current.live).toBe(false);
    // A call that is over is not asked about any more.
    const asked = callsTo(docs.CrmAppReconcileCallDocument).length;
    await tick(CALL_POLL_MAX_MS * 2);
    expect(callsTo(docs.CrmAppReconcileCallDocument)).toHaveLength(asked);
  });
});

describe('the carrier a call goes through', () => {
  it('places the call through the picked carrier, and Call again keeps it', async () => {
    serve();
    const hook = mount();
    await act(async () => hook.result.current.start('VOBIZ'));
    expect(callsTo(docs.CrmAppStartCallDocument)[0]?.[1]).toMatchObject({ provider: 'VOBIZ' });
    expect(hook.result.current.provider).toBe('VOBIZ');
    act(() => useCallStore.setState({ status: 'COMPLETED' }));
    await act(async () => hook.result.current.start());
    expect(callsTo(docs.CrmAppStartCallDocument)[1]?.[1]).toMatchObject({ provider: 'VOBIZ' });
  });

  it('leaves the carrier to the server when none is picked, and forgets it for a fresh call', async () => {
    serve();
    const hook = mount();
    await act(async () => hook.result.current.start(null));
    expect(callsTo(docs.CrmAppStartCallDocument)[0]?.[1]).toMatchObject({ provider: null });
    act(() => useCallStore.getState().dismiss());
    expect(useCallStore.getState().provider).toBeNull();
  });
});

describe('a call that outlives its screen', () => {
  it('keeps going, and is still followed, after the screen is left', async () => {
    const hook = await placed();
    hook.unmount();
    const before = callsTo(docs.CrmAppReconcileCallDocument).length;
    await tick(CALL_POLL_MS);
    expect(callsTo(docs.CrmAppReconcileCallDocument)).toHaveLength(before + 1);
    expect(useCallStore.getState()).toMatchObject({ logId: 'log1', status: 'RINGING', lead: LEAD });
  });

  it('is forgotten on leaving when nothing was placed', async () => {
    const hook = mount();
    await tick(0);
    expect(useCallStore.getState().lead).toEqual(LEAD);
    hook.unmount();
    expect(useCallStore.getState().lead).toBeNull();
  });

  it('is brought forward for another lead, which is told to wait; not for its own lead', async () => {
    const first = await placed();
    first.unmount();
    const other = mount(OTHER);
    await tick(0);
    expect(other.result.current).toMatchObject({ logId: 'log1', lead: LEAD, anotherAsked: true });
    await act(async () => other.result.current.start());
    expect(callsTo(docs.CrmAppStartCallDocument)).toHaveLength(1);
    other.unmount();
    expect(useCallStore.getState().anotherAsked).toBe(false);
    const own = mount(LEAD);
    await tick(0);
    expect(own.result.current).toMatchObject({ logId: 'log1', anotherAsked: false });
  });

  it('shows a call that ended while minimised, and readies a fresh one for anybody else', async () => {
    const hook = await placed(
      new Map<unknown, Handler>([
        [
          docs.CrmAppReconcileCallDocument,
          () => ({ reconcileCrmCall: { ok: true, status: 'NO_ANSWER' } }),
        ],
      ]),
    );
    hook.unmount();
    await tick(CALL_POLL_MS);
    expect(useCallStore.getState().status).toBe('NO_ANSWER');
    const again = mount(LEAD);
    await tick(0);
    expect(again.result.current).toMatchObject({ logId: 'log1', status: 'NO_ANSWER' });
    const other = mount(OTHER);
    await tick(0);
    expect(other.result.current).toMatchObject({ logId: null, status: null, lead: OTHER });
  });

  it('picks up a call that is live on the server, known by its contact', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppActiveCallDocument, () => ({ myActiveCrmCall: ACTIVE })],
      ]),
    );
    const { result } = mount(LEAD);
    await tick(0);
    expect(result.current).toMatchObject({
      logId: 'log9',
      live: true,
      anotherAsked: true,
      lead: { leadId: 'v9', leadName: 'Meera', to: '9822000002' },
    });
  });

  it('does not pick up a call with a lead of a kind it does not know', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppActiveCallDocument,
          () => ({ myActiveCrmCall: { ...ACTIVE, entity_type: 'PARTNER_LEAD' } }),
        ],
      ]),
    );
    const { result } = mount(LEAD);
    await tick(0);
    expect(result.current).toMatchObject({ logId: null, live: false, lead: LEAD });
  });
});

describe('following a live call', () => {
  it('keeps checking however often it fails, waiting longer each time, and is quick again once it works', async () => {
    let down = true;
    await placed(
      new Map<unknown, Handler>([
        [
          docs.CrmAppReconcileCallDocument,
          () => {
            if (down) throw new Error('offline');
            return { reconcileCrmCall: { ok: true, status: 'RINGING' } };
          },
        ],
      ]),
    );
    const checks = () => callsTo(docs.CrmAppReconcileCallDocument).length;
    await tick(CALL_POLL_MS);
    expect(checks()).toBe(1);
    expect(useCallStore.getState().connectionLost).toBe(true);
    // Twice as long after one failure.
    await tick(CALL_POLL_MS);
    expect(checks()).toBe(1);
    await tick(CALL_POLL_MS);
    expect(checks()).toBe(2);
    // Never given up: a failure every half minute at most.
    await tick(CALL_POLL_MAX_MS * 8);
    expect(checks()).toBeGreaterThanOrEqual(7);
    down = false;
    await tick(CALL_POLL_MAX_MS);
    expect(useCallStore.getState().connectionLost).toBe(false);
    const working = checks();
    await tick(CALL_POLL_MS);
    expect(checks()).toBe(working + 1);
  });

  it('forgets the call when the person signs out, and drops the answer still on its way', async () => {
    let answer: (value: unknown) => void = () => undefined;
    await placed(
      new Map<unknown, Handler>([
        [docs.CrmAppReconcileCallDocument, () => new Promise((resolve) => (answer = resolve))],
      ]),
    );
    await tick(CALL_POLL_MS);
    act(() => useCallStore.getState().stop());
    await act(async () => answer({ reconcileCrmCall: { ok: true, status: 'IN_PROGRESS' } }));
    expect(useCallStore.getState()).toMatchObject({ logId: null, status: null, lead: null });
    const asked = callsTo(docs.CrmAppReconcileCallDocument).length;
    await tick(CALL_POLL_MAX_MS);
    expect(callsTo(docs.CrmAppReconcileCallDocument)).toHaveLength(asked);
  });
});
