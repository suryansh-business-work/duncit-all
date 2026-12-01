import { can, type SimulatorActor } from '../access/simulatorAccess.service';
import { recordSimulatorEvent } from '../events/simulatorEvent.recorder';
import { conflict, forbidden, idOrNotFound, notFound } from '../simulator.errors';
import { SimulatorAccountModel, type AccountOperation, type ISimulatorAccount } from './simulatorAccount.model';
import { accountFits, type AccountPlace } from './simulatorAccount.place';
import { isExpired } from './simulatorAccount.pub';
import { openVaultValue } from './simulatorVault.crypto';

/**
 * Who may use an account, and the one place its sign-in details are opened.
 * Nothing outside this file and the vault's own writes ever reads `secret.*`.
 */

/** Runs the vault: sees every account and may use any of them. An AI never does. */
const runsVault = (actor: SimulatorActor): boolean => can(actor, 'simulator.credentials.manage_access');

export function isAssigned(doc: Pick<ISimulatorAccount, 'owner_id' | 'authorized_user_ids' | 'authorized_roles'>, actor: SimulatorActor): boolean {
  if (runsVault(actor) || doc.owner_id === actor.id) return true;
  return doc.authorized_user_ids.includes(actor.id) || doc.authorized_roles.some((role) => actor.roles.includes(role));
}

/** The accounts this actor may see, as a query. */
export function visibleTo(actor: SimulatorActor): Record<string, unknown> {
  if (runsVault(actor)) return {};
  const mine = { $or: [{ owner_id: actor.id }, { authorized_user_ids: actor.id }, { authorized_roles: { $in: [...actor.roles] } }] };
  return actor.kind === 'AI' ? { ...mine, ai_allowed: true } : mine;
}

async function refuse(doc: ISimulatorAccount, actor: SimulatorActor, reason: string, message: string, refusal = forbidden): Promise<never> {
  await recordSimulatorEvent({
    category: 'CREDENTIAL_USAGE',
    type: 'USE_REFUSED',
    result: 'DENIED',
    actor,
    operation: 'useSimulatorAccount',
    account_id: String(doc._id),
    application_key: doc.application_key,
    environment: doc.environment,
    error_code: reason,
  });
  throw refusal(message, reason);
}

export interface AccountUse extends AccountPlace {
  operation: AccountOperation;
}

/** The account, when this actor may use it for this, now. An account nobody assigned them does not exist to them. */
export async function usableAccount(id: string, actor: SimulatorActor, use: AccountUse): Promise<ISimulatorAccount> {
  const doc = await SimulatorAccountModel.findById(idOrNotFound(id, 'account'));
  if (!doc) throw notFound('account');
  if (!can(actor, 'simulator.credentials.use') || !isAssigned(doc, actor)) {
    await recordSimulatorEvent({ category: 'CREDENTIAL_USAGE', type: 'USE_REFUSED', result: 'DENIED', actor, operation: 'useSimulatorAccount', account_id: id, error_code: 'NOT_ASSIGNED' });
    throw notFound('account');
  }
  if (doc.status !== 'ACTIVE') await refuse(doc, actor, 'ACCOUNT_REVOKED', 'This account has been revoked.');
  if (isExpired(doc)) await refuse(doc, actor, 'ACCOUNT_EXPIRED', 'This account has expired.');
  if (actor.kind === 'AI' && !doc.ai_allowed) await refuse(doc, actor, 'AI_NOT_ALLOWED', 'AI may not use this account.');
  if (!doc.allowed_operations.includes(use.operation)) await refuse(doc, actor, 'OPERATION_NOT_ALLOWED', 'This account may not be used for that.');
  if (!(await accountFits(doc, use))) {
    await refuse(doc, actor, 'ACCOUNT_MISMATCH', 'This account does not sign in to this application.', conflict);
  }
  return doc;
}

/** The session being signed in, and the application its details are typed into. */
export interface SignInTarget {
  id: string;
  correlation_id: string;
  application_key: string;
}

export interface OpenedAccount {
  identifier: string;
  phone_extension: string;
  password: string;
}

/**
 * Opens the sign-in details for one sign-in. The use is written down first and
 * must be: if the log refuses the line, the details stay sealed.
 */
export async function openAccountForSignIn(doc: ISimulatorAccount, actor: SimulatorActor, session: SignInTarget): Promise<OpenedAccount> {
  const id = String(doc._id);
  await recordSimulatorEvent({
    category: 'CREDENTIAL_USAGE',
    type: 'USED_FOR_SIGN_IN',
    result: 'OK',
    actor,
    operation: 'signIn',
    account_id: id,
    session_id: session.id,
    correlation_id: session.correlation_id,
    application_key: session.application_key,
    environment: doc.environment,
  });
  const sealed = await SimulatorAccountModel.findById(doc._id).select('+secret.identifier +secret.password').lean();
  if (!sealed) throw notFound('account');
  await SimulatorAccountModel.updateOne({ _id: doc._id }, { $set: { last_used_at: new Date() } });
  return {
    identifier: openVaultValue(sealed.secret.identifier, id, 'identifier'),
    phone_extension: doc.phone_extension,
    password: openVaultValue(sealed.secret.password, id, 'password'),
  };
}

/** How the sign-in went, on the account's own record. */
export async function noteSignIn(accountId: string, ok: boolean, code: string): Promise<void> {
  const now = new Date();
  const update = ok
    ? { $set: { last_success_at: now, failures_in_a_row: 0, last_failure_code: '' } }
    : { $set: { last_failure_at: now, last_failure_code: code }, $inc: { failures_in_a_row: 1 } };
  await SimulatorAccountModel.updateOne({ _id: accountId }, update);
}
