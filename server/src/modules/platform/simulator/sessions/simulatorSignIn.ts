import type { SimulatorActor } from '../access/simulatorAccess.service';
import type { ISimulatorApplication } from '../registry/simulatorApplication.model';
import { simulatorApplicationService } from '../registry/simulatorApplication.service';
import { conflict } from '../simulator.errors';
import { noteSignIn, openAccountForSignIn, usableAccount } from '../vault/simulatorAccount.access';
import type { ISimulatorAccount } from '../vault/simulatorAccount.model';
import { workerJson } from '../worker/simulatorWorker.client';
import type { WorkerLogin } from '../worker/simulatorWorker.types';
import type { ISimulatorSession } from './simulatorSession.model';
import { logSession } from './simulatorSession.store';

/**
 * Signing a session in with a vault account.
 *
 * The details are opened here, handed to the worker over the private network
 * for one sign-in, and not kept: they are never on the session, in an event or
 * in an answer. Whoever the application then says is signed in — not what the
 * account is labelled — is what the session is.
 */

const ADAPTERS = { GUEST: 'HUMAN', EMAIL_PASSWORD: 'PASSWORD_FORM', PHONE_PASSWORD: 'PHONE_PASSWORD_FORM', HUMAN_ASSISTED: 'HUMAN' } as const;
const SIGN_IN_TIMEOUT_MS = 75_000;

const loginUrl = (application: ISimulatorApplication): string => new URL(application.login_path || '/', application.base_url).toString();

interface Outcome {
  status: WorkerLogin['status'];
  code: string;
  identity: WorkerLogin['identity'];
}

/** The roles the account must really have, against the ones the application reported. */
function roleCheck(account: ISimulatorAccount, outcome: Outcome): Outcome {
  if (outcome.status !== 'AUTHENTICATED' || !outcome.identity) return outcome;
  const { roles } = outcome.identity;
  const missing = account.expected_roles.filter((role) => !roles.includes(role));
  return missing.length === 0 ? outcome : { ...outcome, status: 'FAILED', code: 'ROLE_MISMATCH' };
}

async function settle(doc: ISimulatorSession, account: ISimulatorAccount, raw: Outcome, actor: SimulatorActor, started: number): Promise<void> {
  const outcome = roleCheck(account, raw);
  const signedIn = outcome.status === 'AUTHENTICATED';
  doc.set({
    account_id: String(account._id),
    account_label: account.label,
    auth_status: outcome.status,
    auth_code: outcome.code,
    status: outcome.status === 'AUTHENTICATION_REQUIRED' ? 'AUTHENTICATION_REQUIRED' : 'ACTIVE',
    verified_user_id: signedIn ? (outcome.identity?.user_id ?? '') : '',
    verified_roles: signedIn ? (outcome.identity?.roles ?? []) : [],
    authenticated_at: signedIn ? new Date() : null,
  });
  await doc.save();
  if (outcome.status !== 'AUTHENTICATION_REQUIRED') await noteSignIn(String(account._id), signedIn, outcome.code);
  await logSession(doc, {
    category: 'AUTHENTICATION',
    type: outcome.status === 'AUTHENTICATION_REQUIRED' ? 'PERSON_NEEDED' : 'SIGN_IN',
    result: outcome.status === 'FAILED' ? 'FAILED' : 'OK',
    actor,
    operation: 'signIn',
    error_code: outcome.code,
    duration_ms: Date.now() - started,
    data: { method: account.auth_type, verified_roles: doc.verified_roles.join(' '), verified_user: doc.verified_user_id },
  });
}

/** Signs the session in with one account. A refusal by the application is an outcome, not an error. */
export async function signIn(doc: ISimulatorSession, accountId: string, actor: SimulatorActor): Promise<void> {
  const application = await simulatorApplicationService.load(doc.application_id);
  if (doc.auth_status === 'AUTHENTICATED') throw conflict('This session is already signed in.', 'ALREADY_SIGNED_IN');
  if (doc.recording_id) throw conflict('Stop the recording before signing in.', 'RECORDING');
  const account = await usableAccount(accountId, actor, {
    application_key: doc.application_key,
    environment: doc.environment,
    operation: doc.mode === 'MANUAL' ? 'MANUAL' : 'AUTOMATION',
  });
  const started = Date.now();
  const opened = await openAccountForSignIn(account, actor, { id: String(doc._id), correlation_id: doc.correlation_id, application_key: doc.application_key });
  const outcome = await workerJson<WorkerLogin>('browser', `/sessions/${doc._id}/login`, {
    method: 'POST',
    timeoutMs: SIGN_IN_TIMEOUT_MS,
    body: {
      adapter: ADAPTERS[account.auth_type],
      login_url: loginUrl(application),
      identifier: opened.identifier,
      phone_extension: opened.phone_extension,
      secret: opened.password,
      storage_key: application.storage_key,
      graphql_url: application.graphql_url,
    },
  });
  await settle(doc, account, outcome, actor, started);
}

/** After a person finished a one-time code or a second factor: asks the application who is signed in now. */
export async function confirmSignIn(doc: ISimulatorSession, actor: SimulatorActor): Promise<void> {
  if (doc.status !== 'AUTHENTICATION_REQUIRED') throw conflict('This session is not waiting for a person to sign in.', 'NOT_WAITING');
  const application = await simulatorApplicationService.load(doc.application_id);
  const account = await usableAccount(doc.account_id, actor, {
    application_key: doc.application_key,
    environment: doc.environment,
    operation: doc.mode === 'MANUAL' ? 'MANUAL' : 'AUTOMATION',
  });
  const started = Date.now();
  const { identity } = await workerJson<{ identity: WorkerLogin['identity'] }>('browser', `/sessions/${doc._id}/identity`, {
    method: 'POST',
    body: { storage_key: application.storage_key, graphql_url: application.graphql_url },
  });
  const outcome: Outcome = identity
    ? { status: 'AUTHENTICATED', code: '', identity }
    : { status: 'AUTHENTICATION_REQUIRED', code: 'VERIFICATION_PENDING', identity: null };
  await settle(doc, account, outcome, actor, started);
}
