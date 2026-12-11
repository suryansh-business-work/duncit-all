import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { ClientError, GraphQLClient, type Variables } from 'graphql-request';
import type { DocumentNode } from 'graphql';
import type { TypedDocumentNode } from '@graphql-typed-document-node/core';

import {
  APP_HEADER,
  SURFACE_HEADER,
  nativeBuildHeaders,
  nativeBuildIdentity,
  nativePlatformHeaders,
} from '@duncit/user-core';
import { CONSENT_HEADER, aiLimitInError, consentHeaderValue } from '@duncit/utils';

import { config } from '@/constants/config';
import { ApiError } from '@/utils/errors';
import { getAuthToken } from '@/services/auth-token';
import { getDuid } from '@/services/device';
import { raiseAiLimit } from '@/stores/ai-limit.store';
import { useConsentStore } from '@/stores/consent.store';
import { startOperationTiming } from '@/services/clickstream/apiTiming';

/**
 * Up to 2 retries (3 attempts) for transient transport failures on read-only
 * queries — the RN twin of mWeb's Apollo RetryLink, so the brief 5xx window
 * while the API container restarts during a deploy never surfaces a hard error.
 * Mutations are NEVER retried: they may not be idempotent, so a retry after a
 * blip (when the write may already have succeeded) could duplicate a charge.
 */
const MAX_ATTEMPTS = 3;
const BASE_RETRY_DELAY_MS = 400;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Only `query` operations are safe to retry (no server-side side effects). */
function isQuery(document: DocumentNode): boolean {
  return document.definitions.some(
    (def) => def.kind === 'OperationDefinition' && def.operation === 'query',
  );
}

/** Transient = transport/offline error or a 5xx server response. A timeout
 * (AbortError) and GraphQL / 4xx errors are surfaced at once, never retried. */
function isTransient(error: unknown): boolean {
  if (error instanceof ClientError) return error.response.status >= 500;
  if (error instanceof Error && error.name === 'AbortError') return false;
  return true;
}

/** The request never got an answer: no connection, DNS, TLS. Not a timeout, not
 * an HTTP status — those reached (or left) the server and are reported as such. */
function isConnectionError(error: unknown): boolean {
  if (error instanceof ClientError) return false;
  return !(error instanceof Error && error.name === 'AbortError');
}

/** Normalise any failure into an {@link ApiError} with a user-facing message. */
function toApiError(error: unknown): ApiError {
  // NB: check `Error` + name, NOT `instanceof DOMException` — React Native
  // (Hermes) has no `DOMException` global, so referencing it crashes.
  if (error instanceof Error && error.name === 'AbortError') {
    return new ApiError('The request timed out. Please try again.');
  }
  if (error instanceof ClientError) {
    // An AI usage limit stopped this call: the app root explains it and takes a request for more.
    raiseAiLimit(aiLimitInError(error));
    const first = error.response.errors?.[0];
    const message = first?.message ?? 'Request failed.';
    // Extensions travel with the error: callers branch on `extensions.code`,
    // which the message alone cannot carry reliably.
    return new ApiError(message, error.response.status, first?.extensions);
  }
  return new ApiError('Network error. Check your connection and try again.');
}

/** One attempt with its own abort controller + timeout, so each retry gets a
 * fresh deadline rather than sharing one that may already have fired. */
async function attempt<TResult>(
  document: TypedDocumentNode<TResult, Variables> | DocumentNode,
  variables: Variables | undefined,
  headers: Record<string, string>,
): Promise<TResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.requestTimeoutMs);
  try {
    const client = new GraphQLClient(`${config.apiUrl}/graphql`, {
      headers,
      signal: controller.signal,
    });
    return await client.request<TResult, Variables>(
      document as TypedDocumentNode<TResult, Variables>,
      variables,
    );
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Typed GraphQL client built on `graphql-request`. Posts codegen-produced
 * TypedDocumentNodes to the same server mWeb uses, attaches the bearer token
 * when `auth` is set, enforces a per-attempt timeout, retries transient query
 * failures, and normalises every failure into an {@link ApiError}.
 *
 * A mutation is never retried by default — repeating one whose answer was lost
 * could book or pay twice. `retryOnNetworkError` opts a mutation that is safe to
 * repeat (a sign-in) into ONE retry after a connection failure: a dropped
 * connection or a brief TLS gap during a deploy then recovers on its own instead
 * of showing "Network error" on the first screen a store reviewer sees.
 */
export async function graphqlRequest<TResult, TVars extends object = Record<string, never>>(
  document: TypedDocumentNode<TResult, TVars> | DocumentNode,
  variables?: TVars,
  options: { auth?: boolean; retryOnNetworkError?: boolean } = {},
): Promise<TResult> {
  // How long the call took, for the clickstream's performance events (its name and timing only).
  const done = startOperationTiming(document as DocumentNode);
  try {
    const result = await sendRequest<TResult, TVars>(document, variables, options);
    done(false, false);
    return result;
  } catch (error) {
    // No HTTP status: the request never got an answer (offline, DNS, timeout).
    done(true, error instanceof ApiError && error.status === undefined);
    throw error;
  }
}

/**
 * The headers every call carries: identity, device, surface, platform and
 * consent. Exported for the clickstream's REST uploads, which must arrive with
 * exactly what a GraphQL call would.
 */
export async function clientHeaders(
  options: { auth?: boolean } = {},
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (options.auth) {
    const token = await getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  // The anonymous device id, on EVERY request including the signed-out ones —
  // this is what web has always sent and native never did, so no app session
  // counted toward unique devices or carried attribution.
  const duid = await getDuid();
  if (duid) headers['x-duid'] = duid;
  // A store build sends no Origin, so the server cannot tell this app from
  // mWeb without being told. Declaring it is what lets the admin user change
  // log name Native as the source of a profile edit.
  headers[SURFACE_HEADER] = 'NATIVE';
  // Which app inside that surface, for the platform rate limiter.
  headers[APP_HEADER] = 'native';
  // Android or iOS, for Admin > Users "Platforms Used". Store builds only: the
  // web build sends nothing, so no browser preflight ever meets the header.
  Object.assign(headers, nativePlatformHeaders(Platform.OS));
  // Which app (the member app or Venue Studio, which share this client) and
  // which version of it, for Tech > Installed versions. Store builds only.
  Object.assign(
    headers,
    nativeBuildHeaders(Platform.OS, nativeBuildIdentity(Platform.OS, Constants.expoConfig)),
  );
  // The device's tracking choice, on every request — the server refuses to
  // store analytics or attribution unless the category is named here, so a
  // call that forgot to check consent still cannot write it (twin of mWeb's
  // apollo.ts).
  headers[CONSENT_HEADER] = consentHeaderValue(useConsentStore.getState().choice);
  return headers;
}

async function sendRequest<TResult, TVars extends object>(
  document: TypedDocumentNode<TResult, TVars> | DocumentNode,
  variables: TVars | undefined,
  options: { auth?: boolean; retryOnNetworkError?: boolean },
): Promise<TResult> {
  const headers = await clientHeaders(options);
  const canRetry = isQuery(document as DocumentNode);
  let lastError: unknown;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    try {
      return await attempt<TResult>(document, variables as Variables | undefined, headers);
    } catch (error) {
      lastError = error;
      const hasNextAttempt = i < MAX_ATTEMPTS - 1;
      const retryable = canRetry
        ? isTransient(error)
        : options.retryOnNetworkError === true && i === 0 && isConnectionError(error);
      if (!retryable || !hasNextAttempt) break;
      await sleep(BASE_RETRY_DELAY_MS * 3 ** i); // 400ms, then 1200ms
    }
  }
  throw toApiError(lastError);
}
