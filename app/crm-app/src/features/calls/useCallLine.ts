import { useEffect } from 'react';
import { fireAndForget, logs } from '@duncit/logs';
import type { CrmCallProvider, CrmTalkFrom } from '@duncit/utils';

import {
  IDLE_CALL,
  isLiveCall,
  isSameCall,
  type CallLead,
  type CallState,
  type ControlAction,
} from './callLine';
import { useCallStore } from './callStore';

const SCOPE = 'crm-app/useCallLine';

/** One call on the CRM call line, as the call screen draws it. */
export interface CallLine extends CallState {
  live: boolean;
  starting: boolean;
  busy: ControlAction | null;
  /**
   * Place the call through the picked carrier: it rings the agent's phone,
   * then joins the contact in; talked from the app, only the contact's phone
   * rings. Left out, the last call's carrier and choice are kept.
   */
  start: (provider?: CrmCallProvider | null, talkFrom?: CrmTalkFrom) => Promise<void>;
  /** Mute / hold / end. Resolves true when the carrier accepted it. */
  control: (action: ControlAction) => Promise<boolean>;
}

/** The call on screen, who it is really with, and whether another call is in the way of the one asked for. */
export interface CallLineOnScreen extends CallLine {
  lead: CallLead;
  anotherAsked: boolean;
}

/**
 * The agent's one call, for a screen opened to call `lead`: that call readied,
 * or the call they are already on. It lives in the call store, so leaving the
 * screen minimises a live call instead of losing it.
 */
export function useCallLine(lead: CallLead, fallbackError: string): CallLineOnScreen {
  const call = useCallStore();
  const { open, leave } = call;
  useEffect(() => fireAndForget(open(lead), logs.crmApp, SCOPE, 'open'), [open, lead]);
  useEffect(() => leave, [leave]);

  const live = isLiveCall(call);
  const busyElsewhere = live || call.starting;
  // Until the store has readied this call, the one before it is not shown.
  const ours = busyElsewhere || isSameCall(call.lead, lead);
  return {
    ...(ours ? call : IDLE_CALL),
    live,
    starting: call.starting,
    busy: call.busy,
    lead: (busyElsewhere ? call.lead : null) ?? lead,
    anotherAsked: busyElsewhere && call.anotherAsked,
    start: (provider, talkFrom) => call.start(fallbackError, provider, talkFrom),
    control: (action) => call.control(action, fallbackError),
  };
}
