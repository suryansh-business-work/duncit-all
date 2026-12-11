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
import { startOperationTiming } from '@/services/clickstream/apiTiming';
import { getDuid } from '@/services/device-id';
import { getToken } from '@/services/session';
import { useAiLimitStore } from '@/stores/aiLimit.store';
import { analyticsOn, useAnalyticsConsentStore } from '@/stores/analyticsConsent.store';
import { activeApiUrl } from '@/stores/workspace.store';

/**
 * Typed GraphQL over graphql-request, the member app's pattern: codegen
 * documents, the bearer token, a per-attempt timeout, retries for read-only
 * queries on transport failures, and every failure as an ApiError. Mutations
 * are never retried — a call log or a reminder must not be written twice
 * because an answer was lost.
 */
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 400;

/** Headers that tell the server which system this is: the native CRM app. */
export const CLIENT_HEADERS: Record<string, string> = {
  [SURFACE_HEADER]: 'NATIVE',
  [APP_HEADER]: 'crm-app',
  ...nativePlatformHeaders(Platform.OS),
  // This build's store identifier and version, for Tech > Installed versions.
  ...nativeBuildHeaders(Platform.OS, nativeBuildIdentity(Platform.OS, Constants.expoConfig)),
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const isQuery = (document: DocumentNode): boolean =>
  document.definitions.some((d) => d.kind === 'OperationDefinition' && d.operation === 'query');

/** Transport failures and 5xx are worth another try; GraphQL errors, 4xx and timeouts are not. */
export function isTransient(error: unknown): boolean {
  if (error instanceof ClientError) return error.response.status >= 500;
  return !(error instanceof Error && error.name === 'AbortError');
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof Error && error.name === 'AbortError')
    return new ApiError('The request timed out. Please try again.');
  if (error instanceof ClientError) {
    // An AI usage limit stopped this call: the app root explains it and takes a request for more.
    useAiLimitStore.getState().raise(aiLimitInError(error));
    const first = error.response.errors?.[0];
    // No GraphQL error in the answer: a gateway page (502/503 while the server
    // restarts after a deploy) — say what that means instead of "Request failed".
    const fallback =
      error.response.status >= 500
        ? 'Duncit is busy for a moment. Please try again.'
        : 'Request failed.';
    return new ApiError(first?.message ?? fallback, error.response.status, first?.extensions);
  }
  return new ApiError('Network error. Check your connection and try again.');
}

async function attempt<T>(
  apiUrl: string,
  document: DocumentNode,
  variables: Variables | undefined,
  headers: Record<string, string>,
  timeoutMs: number,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const client = new GraphQLClient(`${apiUrl}/graphql`, {
      headers,
      signal: controller.signal,
    });
    return await client.request<T, Variables>(
      document as TypedDocumentNode<T, Variables>,
      variables,
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Run one typed operation as the signed-in user (or anonymously with `auth: false`).
 * `timeoutMs` is for a call that works for longer than a request usually may.
 */
export async function gqlRequest<TResult, TVars extends object = Record<string, never>>(
  document: TypedDocumentNode<TResult, TVars>,
  variables?: TVars,
  options: { auth?: boolean; token?: string; timeoutMs?: number } = {},
): Promise<TResult> {
  // How long the call took, for the clickstream's performance events (its name and timing only).
  const done = startOperationTiming(document);
  try {
    const result = await send(document, variables, options);
    done(false, false);
    return result;
  } catch (error) {
    // No HTTP status: the request never got an answer (offline, DNS, timeout).
    done(true, error instanceof ApiError && error.status === undefined);
    throw error;
  }
}

/** Usage analytics on this phone, as the `x-consent` header (the CRM app asks for no marketing consent). */
function consentHeader(): string {
  const on = analyticsOn(useAnalyticsConsentStore.getState());
  return consentHeaderValue(on ? { analytics: true, marketing: false, decided_at: '' } : null);
}

/**
 * What every call carries: the client, the token, the device id and the
 * analytics consent the server checks again before storing any usage data.
 * Exported for the clickstream's REST uploads, which must arrive the same way.
 */
export async function clientHeaders(
  options: { auth?: boolean; token?: string } = {},
): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...CLIENT_HEADERS };
  const token = options.token ?? (options.auth === false ? null : await getToken());
  if (token) headers.Authorization = `Bearer ${token}`;
  const duid = await getDuid();
  if (duid) headers['x-duid'] = duid;
  headers[CONSENT_HEADER] = consentHeader();
  return headers;
}

async function send<TResult, TVars extends object>(
  document: TypedDocumentNode<TResult, TVars>,
  variables: TVars | undefined,
  options: { auth?: boolean; token?: string; timeoutMs?: number },
): Promise<TResult> {
  // Read once, before the token: a retry must not carry this session to another server.
  const apiUrl = await activeApiUrl();
  const headers = await clientHeaders(options);
  const tries = isQuery(document) ? MAX_ATTEMPTS : 1;
  return withRetries(
    () =>
      attempt<TResult>(
        apiUrl,
        document,
        variables as Variables | undefined,
        headers,
        options.timeoutMs ?? config.requestTimeoutMs,
      ),
    tries,
  );
}

/**
 * Run `once`, and again after a growing pause while it fails with a transient
 * error and tries remain; the last error comes back as an ApiError. Each try
 * waits for the one before it, one call at a time.
 */
async function withRetries<T>(once: () => Promise<T>, tries: number, done = 0): Promise<T> {
  try {
    return await once();
  } catch (error) {
    if (!isTransient(error) || done + 1 >= tries) throw toApiError(error);
    await sleep(RETRY_DELAY_MS * (done + 1));
    return withRetries(once, tries, done + 1);
  }
}
