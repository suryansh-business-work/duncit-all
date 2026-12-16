import { create } from 'zustand';
import { fireAndForget, logs } from '@duncit/logs';
import type { CrmCallProvider, CrmTalkFrom } from '@duncit/utils';

import {
  CrmAppActiveCallDocument,
  CrmAppControlCallDocument,
  CrmAppReconcileCallDocument,
  CrmAppStartCallDocument,
} from '@/graphql/call';
import { CrmAppStartInAppCallDocument } from '@/graphql/voip';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import {
  applyStatusCheck,
  IDLE_CALL,
  isLiveCall,
  isSameCall,
  leadOfCall,
  restoredCall,
  type CallLead,
  type CallState,
  type ControlAction,
} from './callLine';
import { ensureMicrophone } from './voip/microphone';
import { useVoipStore } from './voip/voipStore';

const SCOPE = 'crm-app/callStore';
/** How often a live call's status and transcript are read. */
export const CALL_POLL_MS = 3000;
/** The longest wait between status checks while they keep failing (no signal, the API restarting). */
export const CALL_POLL_MAX_MS = 30_000;
/** How often an open app on no call looks for a call coming in to the agent. */
export const CALL_IDLE_POLL_MS = 15_000;

interface CallData extends CallState {
  /** Who the call is (or would be) with; null when no call screen asked for one. */
  lead: CallLead | null;
  starting: boolean;
  busy: ControlAction | null;
  /** The call screen on show, so the minimised bar stays out of its way. */
  screen: symbol | null;
  /** A call to someone else was asked for while this one is live. */
  anotherAsked: boolean;
}

export interface CallStore extends CallData {
  /** The call screen opened for this contact: a live call stays, otherwise a fresh one is readied. */
  open: (lead: CallLead) => Promise<void>;
  /** The call screen is gone: a live call is minimised, anything else is forgotten. */
  leave: () => void;
  setScreen: (screen: symbol) => void;
  clearScreen: (screen: symbol) => void;
  /** Pick a call that is still live on the server back up. */
  restore: () => Promise<void>;
  /**
   * Place the call through `provider` (Twilio or Vobiz). Left out, Call again
   * keeps the carrier the last call went through; null is the server's default.
   */
  start: (
    fallbackError: string,
    provider?: CrmCallProvider | null,
    /** Talk from this app or the agent's own phone; left out, the last call's choice is kept. */
    talkFrom?: CrmTalkFrom,
  ) => Promise<void>;
  /** Mute / hold / end. Resolves true when the carrier accepted it. */
  control: (action: ControlAction, fallbackError: string) => Promise<boolean>;
  dismiss: () => void;
  /** The app could not dial the call it just logged: the log is closed so the line is free again. */
  cancelUnplaced: (fallbackError: string) => void;
  /** Forget the call and stop asking about it (signed out). */
  stop: () => void;
}

const INITIAL: CallData = {
  ...IDLE_CALL,
  lead: null,
  starting: false,
  busy: null,
  screen: null,
  anotherAsked: false,
};

/** What a fresh call resets; the screen on show is not part of the call. */
const FRESH = { ...IDLE_CALL, starting: false, busy: null, anotherAsked: false };

let timer: ReturnType<typeof setTimeout> | undefined;
let failures = 0;
// Bumped by stop(): an answer to a request sent before it is dropped.
let generation = 0;

type Placed = {
  ok: boolean;
  message?: string | null;
  code?: string | null;
  log_id?: string | null;
};

/** The call placed with the agent talking from the app: the microphone first, then the server logs it. */
async function placeInApp(
  lead: CallLead,
  provider: CrmCallProvider | null,
): Promise<Placed | null> {
  if (!(await ensureMicrophone())) {
    useVoipStore.setState({ error: 'MIC_DENIED' });
    return null;
  }
  const { startCrmPortalCall } = await gqlRequest(CrmAppStartInAppCallDocument, {
    entity_type: lead.kind,
    id: lead.leadId,
    contact_number: lead.to,
    contact_name: lead.contactName || null,
    provider,
    talk_from: 'IN_APP',
  });
  return startCrmPortalCall;
}

/** The phone bridge: the agent's phone rings first, then the contact's. */
async function placeOnPhone(lead: CallLead, provider: CrmCallProvider | null): Promise<Placed> {
  const { startCrmPortalCall } = await gqlRequest(CrmAppStartCallDocument, {
    entity_type: lead.kind,
    id: lead.leadId,
    contact_number: lead.to,
    contact_name: lead.contactName || null,
    provider,
  });
  return startCrmPortalCall;
}

const clearPoll = () => {
  clearTimeout(timer);
  timer = undefined;
};

/**
 * The one call the agent is on over the CRM call line, app-wide (the portal's
 * CallSessionProvider): placing it, its live status and transcript, mute, hold
 * and end. It lives above the screens, so leaving the call screen never drops
 * the call. The portal hears status over its socket; the app reads the same
 * server state every few seconds, with Twilio's re-synced status as the source
 * of truth, waiting longer between checks while they fail.
 */
export const useCallStore = create<CallStore>((set, get) => {
  const schedule = () => {
    clearPoll();
    if (!isLiveCall(get())) return;
    const wait = Math.min(CALL_POLL_MS * 2 ** failures, CALL_POLL_MAX_MS);
    timer = setTimeout(() => fireAndForget(check(), logs.crmApp, SCOPE, 'check'), wait);
  };

  async function check() {
    const { logId } = get();
    if (!logId) return;
    const sent = generation;
    const isOurs = () => sent === generation && get().logId === logId;
    try {
      const [reconciled, active] = await Promise.all([
        gqlRequest(CrmAppReconcileCallDocument, { log_id: logId }),
        gqlRequest(CrmAppActiveCallDocument, {}),
      ]);
      if (!isOurs()) return;
      failures = 0;
      set((s) => applyStatusCheck(s, reconciled.reconcileCrmCall.status, active.myActiveCrmCall));
    } catch (error) {
      if (!isOurs()) return;
      failures += 1;
      logs.crmApp.warn(SCOPE, 'statusCheck', { error, failures });
      set({ connectionLost: true });
    }
    schedule();
  }

  return {
    ...INITIAL,
    open: async (lead) => {
      const state = get();
      if (isLiveCall(state) || state.starting) {
        // One call at a time: the live one comes forward instead of being replaced.
        set({ anotherAsked: state.lead?.leadId !== lead.leadId });
        return;
      }
      // A call that ended while it was minimised is still there to look at.
      if (!(state.logId && isSameCall(state.lead, lead))) set({ ...FRESH, lead });
      await get().restore();
      const { lead: shown } = get();
      if (isLiveCall(get())) set({ anotherAsked: shown?.leadId !== lead.leadId });
    },
    leave: () => {
      if (!isLiveCall(get()) && !get().starting) get().dismiss();
      else set({ anotherAsked: false });
    },
    setScreen: (screen) => set({ screen }),
    clearScreen: (screen) => set((s) => (s.screen === screen ? { screen: null } : {})),
    restore: async () => {
      const sent = generation;
      const { myActiveCrmCall: active } = await gqlRequest(CrmAppActiveCallDocument, {});
      const state = get();
      if (sent !== generation || !active || state.starting || isLiveCall(state)) return;
      const known = state.lead?.leadId === active.entity_id ? state.lead : leadOfCall(active);
      if (!known) return;
      failures = 0;
      set({ ...FRESH, ...restoredCall(active), lead: known });
      schedule();
    },
    start: async (fallbackError, asked, talk) => {
      const { lead } = get();
      if (!lead || get().starting || isLiveCall(get())) return;
      const provider = asked === undefined ? get().provider : asked;
      const inApp = (talk ?? (get().inApp ? 'IN_APP' : 'PHONE')) === 'IN_APP';
      const sent = generation;
      clearPoll();
      set({ ...FRESH, provider, inApp, starting: true });
      let next: Partial<CallData> = {};
      try {
        const placed = inApp
          ? await placeInApp(lead, provider)
          : await placeOnPhone(lead, provider);
        if (placed?.ok && placed.log_id) next = { logId: placed.log_id, status: 'INITIATED' };
        else if (placed)
          next = { error: placed.message || fallbackError, errorCode: placed.code ?? 'UNKNOWN' };
      } catch (error) {
        next = { error: errorMessage(error, fallbackError), errorCode: 'UNKNOWN' };
      }
      if (sent !== generation) return;
      failures = 0;
      set({ ...next, starting: false });
      // Logged: now the app dials it. A refusal there cancels the log (VoipBridge).
      if (inApp && next.logId) useVoipStore.getState().call(next.logId, lead.to);
      schedule();
    },
    control: async (action, fallbackError) => {
      const { logId, busy } = get();
      if (!logId || busy) return false;
      const sent = generation;
      set({ busy: action });
      // Talking from the app: its own microphone is muted and its own line hung up; the server keeps the log.
      if (get().inApp) {
        const voip = useVoipStore.getState();
        if (action === 'END') voip.hangup();
        else if (action === 'MUTE' || action === 'UNMUTE') voip.mute(action === 'MUTE');
      }
      let accepted = false;
      try {
        const { controlCrmCall: result } = await gqlRequest(CrmAppControlCallDocument, {
          log_id: logId,
          action,
        });
        if (sent !== generation) return result.ok;
        accepted = result.ok;
        set(
          result.ok
            ? { muted: result.muted, onHold: result.on_hold, error: null }
            : { error: result.message || fallbackError },
        );
      } catch (error) {
        if (sent !== generation) return false;
        set({ error: errorMessage(error, fallbackError) });
      }
      set({ busy: null });
      // The call is over as soon as Twilio says so, not at the next check.
      if (accepted && action === 'END') fireAndForget(check(), logs.crmApp, SCOPE, 'check');
      return accepted;
    },
    dismiss: () => {
      clearPoll();
      set({ ...FRESH, lead: null });
    },
    cancelUnplaced: (fallbackError) => {
      const { inApp, status, logId } = get();
      if (!inApp || status !== 'INITIATED' || !logId) return;
      fireAndForget(get().control('END', fallbackError), logs.crmApp, SCOPE, 'cancelUnplaced');
    },
    stop: () => {
      generation += 1;
      failures = 0;
      clearPoll();
      set(INITIAL);
    },
  };
});
