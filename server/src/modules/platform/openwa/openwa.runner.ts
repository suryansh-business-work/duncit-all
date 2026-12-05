import type { AuthUser } from '@context';
import { gatewayClient } from '@modules/crm/whatsapp/whatsapp.gateway';
import { errorMessage } from '@modules/crm/whatsapp/whatsapp.service';
import { issuesText } from '@utils/zod-issues';
import { engineRefuses, runnableCapability, type Capability, type CapabilityAccess } from './capabilities/registry';
import { evidenceFromAnswer } from './openwa.answer';
import { accountsThatCanRun, resolveAccount, type ResolvedAccount } from './openwa.accounts';
import { recordAudit } from './openwa.audit';
import { currentEngine } from './openwa.engine';
import { capabilityRef, failure, type EvidenceScope, type OpenWaEvidence } from './openwa.envelope';
import { cachedInputSchema, fillPath, sessionFilterOf, splitInput, type SplitInput } from './openwa.input';
import { auditSummary } from './openwa.redact';
import { chatRefusal, consentRefusal, isSend, paceRefusal, type Refusal } from './openwa.guard';
import type { OpenWaSettings } from './openwa.settings';

/**
 * Runs one registry capability for a person: the same path whether the Tech portal or an AI client
 * (an openwa_* MCP tool) asked. Only capabilities in the registry run, with the gateway's own input
 * schema and Duncit's rules on top; the account, chats, consent and pace are checked first; the
 * answer comes back as evidence and every run is in the audit log. Never an arbitrary gateway call.
 */

export interface RunRequest {
  /** operationId or tool name. */
  capability: string;
  input: Record<string, unknown>;
  /** READ for a Query, WRITE for a Mutation: a read never changes anything, a write never hides in a read. */
  mode: 'READ' | 'WRITE';
  user: AuthUser;
  userName: string;
  via: 'PORTAL' | 'MCP' | 'SYSTEM';
  reason: string;
  settings: OpenWaSettings;
}

interface Prepared {
  capability: Capability;
  split: SplitInput;
  account: ResolvedAccount | null;
  scope: EvidenceScope;
}

type Step<T> = { ok: true; value: T } | { ok: false; evidence: OpenWaEvidence };

const matchesMode = (access: CapabilityAccess, mode: RunRequest['mode']): boolean => (mode === 'READ' ? access === 'READ' : access !== 'READ');

function scopeOf(account: ResolvedAccount | null, split: SplitInput | null): EvidenceScope {
  const chat = split?.chats[0];
  return { account_id: account?.id ?? null, account_phone: account?.phone ?? null, chat_id: chat?.jid ?? null, chat_kind: chat?.kind ?? null };
}

function lookUp(request: RunRequest): Step<Capability> {
  const capability = runnableCapability(request.capability);
  if (!capability) {
    return { ok: false, evidence: failure('UNKNOWN_CAPABILITY', `${request.capability} is not an OpenWA capability Duncit runs. openwa_capabilities lists them.`, { source: 'DUNCIT_REGISTRY' }) };
  }
  if (!matchesMode(capability.access, request.mode)) {
    const where = request.mode === 'READ' ? 'openwaWrite' : 'openwaRead';
    return { ok: false, evidence: failure('INVALID_INPUT', `${capability.op} is a ${capability.access} capability; run it with ${where}.`, { source: 'DUNCIT_REGISTRY' }) };
  }
  return { ok: true, value: capability };
}

async function prepare(request: RunRequest, capability: Capability): Promise<Step<Prepared>> {
  const ref = capabilityRef(capability, null, null);
  if (request.settings.disabled_capabilities.includes(capability.op)) {
    const message = `${capability.op} is switched off in Tech › OpenWA › Settings.`;
    return { ok: false, evidence: failure('CAPABILITY_DISABLED', message, { capability: ref, source: 'DUNCIT_REGISTRY' }) };
  }
  const parsed = cachedInputSchema(capability).safeParse(request.input);
  if (!parsed.success) return { ok: false, evidence: failure('INVALID_INPUT', issuesText(parsed.error), { capability: ref, source: 'DUNCIT_REGISTRY' }) };
  const split = splitInput(capability, parsed.data);
  const filter = sessionFilterOf(capability);
  let account: ResolvedAccount | null = null;
  if (filter === 'path' || (filter && split.accountId)) {
    const found = await resolveAccount(split.accountId, request.settings, capability);
    if (!found.ok) return { ok: false, evidence: failure(found.code, found.message, { capability: ref, source: 'DUNCIT_REGISTRY' }) };
    account = found.account;
    if (capability.access !== 'READ' && filter === 'path' && account.status !== 'CONNECTED') {
      const message = `Account ${account.id} is ${account.status}; connect it in CRM › WhatsApp first.`;
      return { ok: false, evidence: failure('NOT_CONNECTED', message, { capability: ref, scope: scopeOf(account, split), source: 'DUNCIT_REGISTRY' }) };
    }
  }
  const scope = scopeOf(account, split);
  return { ok: true, value: { capability, split, account, scope } };
}

async function refusalFor(request: RunRequest, prepared: Prepared): Promise<Refusal | null> {
  const { capability, split, account } = prepared;
  return (
    chatRefusal(capability, split, request.settings) ??
    (await consentRefusal(capability, split)) ??
    (await paceRefusal(capability, request.user.id, account?.id ?? null, request.settings))
  );
}

/** Put the session the account names where this capability takes it. */
function withSession(prepared: Prepared): { path: string; query: SplitInput['query']; body: SplitInput['body'] } {
  const { capability, split, account } = prepared;
  const filter = sessionFilterOf(capability);
  const sessionId = account?.sessionId ?? null;
  const query = filter === 'query' && sessionId ? { ...split.query, sessionId } : split.query;
  const body = filter === 'body' && sessionId ? { ...split.body, sessionId } : split.body;
  return { path: fillPath(capability, sessionId, split.path), query, body };
}

/**
 * Why this capability cannot run on the engine it would run on, with what to do instead: the
 * connected accounts whose engine can, or how to link one. Never worked around by itself.
 */
async function engineRefusal(capability: Capability, account: ResolvedAccount, engine: string, settings: OpenWaSettings): Promise<string> {
  const only = capability.engines === 'wwjs' ? 'whatsapp-web.js' : 'Baileys';
  // Off Baileys, the engine refused is the first gateway's own, which every account not on Baileys shares.
  const able = await accountsThatCanRun(capability, settings, { except: account.id, firstEngine: account.engine === 'baileys' ? null : engine });
  const next = able.length
    ? `Run it with account_id of ${able.join(' or ')}.`
    : `No connected account runs ${only}: link one in CRM › WhatsApp › Accounts › Add account (the same number can be linked on both engines).`;
  return `Only the ${only} engine can do this; account ${account.id} runs ${engine}. ${next}`;
}

async function callGateway(prepared: Prepared, settings: OpenWaSettings): Promise<OpenWaEvidence> {
  const { capability, split, scope, account } = prepared;
  let client;
  try {
    // An account's calls go to the gateway of the engine it is linked on; calls about no account to the first.
    client = await gatewayClient(account?.engine);
  } catch (error) {
    return failure('GATEWAY_UNREACHABLE', errorMessage(error) || 'The WhatsApp gateway is not set up.', { capability: capabilityRef(capability, null, null), scope });
  }
  // A Baileys account is on the Baileys gateway; any other is on the first, which says which engine it runs.
  const engine = account?.engine === 'baileys' ? account.engine : await currentEngine(client);
  const supported = engine ? !engineRefuses(capability, engine) : null;
  const ref = capabilityRef(capability, engine, supported);
  // Every engine-limited operation is about a session, so a refusal always names its account.
  if (account && engine && supported === false) {
    return failure('ENGINE_UNSUPPORTED', await engineRefusal(capability, account, engine, settings), { capability: ref, scope, source: 'DUNCIT_REGISTRY' });
  }
  const call = withSession(prepared);
  try {
    const answer = await client.call({ method: capability.method, path: call.path, query: call.query, body: call.body ?? undefined });
    return evidenceFromAnswer(answer, split.query, { scope, capability: ref });
  } catch (error) {
    return failure('GATEWAY_UNREACHABLE', errorMessage(error) || 'The WhatsApp gateway could not be reached.', { capability: ref, scope });
  }
}

function outcomeOf(evidence: OpenWaEvidence, refused: boolean): 'OK' | 'REFUSED' | 'FAILED' {
  if (evidence.status === 'OK') return 'OK';
  return refused ? 'REFUSED' : 'FAILED';
}

async function audited(request: RunRequest, capability: Capability | null, evidence: OpenWaEvidence, refused: boolean, started: number): Promise<OpenWaEvidence> {
  const id = await recordAudit({
    user_id: request.user.id,
    user_name: request.userName,
    via: request.via,
    op: capability?.op ?? request.capability.slice(0, 120),
    tool: capability?.tool ?? null,
    access: capability?.access ?? (request.mode === 'READ' ? 'READ' : 'WRITE'),
    account_id: evidence.scope.account_id,
    chat_id: evidence.scope.chat_id,
    outcome: outcomeOf(evidence, refused),
    code: evidence.error?.code ?? null,
    http_status: evidence.error?.http_status ?? null,
    verification: evidence.verification,
    reason: request.reason.slice(0, 500),
    input_summary: auditSummary(request.input),
    duration_ms: Date.now() - started,
    is_send: !!capability && isSend(capability),
  });
  return { ...evidence, evidence_ids: [...evidence.evidence_ids, `audit:${id}`] };
}

export async function runCapability(request: RunRequest): Promise<OpenWaEvidence> {
  const started = Date.now();
  const found = lookUp(request);
  if (!found.ok) return audited(request, null, found.evidence, true, started);
  const ready = await prepare(request, found.value);
  if (!ready.ok) return audited(request, found.value, ready.evidence, true, started);
  const refusal = await refusalFor(request, ready.value);
  if (refusal) {
    const evidence = failure(refusal.code, refusal.message, {
      capability: capabilityRef(found.value, null, null),
      scope: ready.value.scope,
      source: 'DUNCIT_REGISTRY',
    });
    return audited(request, found.value, evidence, true, started);
  }
  return audited(request, found.value, await callGateway(ready.value, request.settings), false, started);
}

