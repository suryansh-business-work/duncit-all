import type { AuthUser } from '@context';
import { inSequence } from '@utils/in-sequence';
import { RUNNABLE, type Capability } from './capabilities/registry';
import { sessionFilterOf } from './openwa.input';
import { OpenWaLiveCheckModel } from './openwa.model';
import { runCapability } from './openwa.runner';
import type { OpenWaSettings } from './openwa.settings';

/**
 * Live checks: run every read the gateway can answer without naming a chat or a record, on one linked
 * account, and keep each result as the operation's last real test. Reads only — never a send, a group
 * change or anything a person would see — so it is safe to run on a production account. Writes are
 * proved by their tests against a fake gateway and, for a person, on the dedicated test account.
 */

/** The probe must leave no trace: a GET, no record to name, nothing required beyond paging. */
export function isProbe(capability: Capability): boolean {
  const input = capability.input;
  if (capability.access !== 'READ' || capability.method !== 'GET' || !input) return false;
  if (input.path.some((name) => name !== 'sessionId')) return false;
  return (input.query?.required ?? []).length === 0;
}

export const PROBES: readonly Capability[] = RUNNABLE.filter(isProbe);

const probeInput = (capability: Capability, accountId: string | null): Record<string, unknown> => {
  const input: Record<string, unknown> = {};
  if (capability.input?.query?.properties?.limit) input.limit = 1;
  // Only a probe that takes a session takes an account; its strict schema refuses one otherwise.
  if (accountId && sessionFilterOf(capability)) input.account_id = accountId;
  return input;
};

export interface LiveCheckResult {
  op: string;
  tool: string | null;
  verification: string;
  http_status: number | null;
  message: string;
}

export interface LiveCheckRequest {
  user: AuthUser;
  userName: string;
  via: 'PORTAL' | 'MCP';
  accountId: string | null;
  settings: OpenWaSettings;
}

export function runLiveChecks({ user, userName, via, accountId, settings }: LiveCheckRequest): Promise<LiveCheckResult[]> {
  const checkedAt = new Date();
  return inSequence([...PROBES], async (capability) => {
    const evidence = await runCapability({
      capability: capability.op,
      input: probeInput(capability, accountId),
      mode: 'READ',
      user,
      userName,
      via,
      reason: 'Live check (Tech › OpenWA › Coverage)',
      settings,
    });
    const result: LiveCheckResult = {
      op: capability.op,
      tool: capability.tool,
      verification: evidence.verification,
      http_status: evidence.error?.http_status ?? null,
      message: evidence.error?.message ?? evidence.reasons[0] ?? '',
    };
    await OpenWaLiveCheckModel.updateOne(
      { op: capability.op },
      {
        $set: {
          account_id: evidence.scope.account_id,
          checked_at: checkedAt,
          verification: result.verification,
          http_status: result.http_status,
          message: result.message.slice(0, 500),
          checked_by: user.id,
        },
      },
      { upsert: true }
    );
    return result;
  });
}
