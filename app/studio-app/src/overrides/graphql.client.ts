import type { DocumentNode } from 'graphql';
import type { TypedDocumentNode } from '@graphql-typed-document-node/core';
import { VENUE_DEVICE_SESSION_ENDED } from '@duncit/utils';

import { errorCode } from '@/utils/errors';

/*
  What `@/services/graphql.client` means inside the studio apps (metro, jest
  and tsconfig point that one specifier here). The member client is imported
  by its real path: through the alias it would load this file again.
*/
import { graphqlRequest as memberRequest } from '../../../mobile-app/src/services/graphql.client';
import {
  currentDeviceSession,
  useDeviceSessionStore,
} from '../venueSmart/device/deviceSession.store';

export { clientHeaders } from '../../../mobile-app/src/services/graphql.client';

/** The argument every Venue Smart operation takes for a paired device's session. */
const DEVICE_SESSION = 'deviceSession';

/** Whether the operation declares a `$deviceSession` variable. */
export function declaresDeviceSession(document: DocumentNode): boolean {
  return document.definitions.some(
    (definition) =>
      definition.kind === 'OperationDefinition' &&
      (definition.variableDefinitions ?? []).some(
        (variable) => variable.variable.name.value === DEVICE_SESSION,
      ),
  );
}

/**
 * The variables to send: with the paired device's `session` filled in when
 * the operation declares `$deviceSession` and the caller left it out (missing
 * or undefined). Owner mode (no session), other operations and a session the
 * caller set itself pass through untouched — the very same object.
 */
export function withDeviceSession<TVars extends object>(
  document: DocumentNode,
  variables: TVars | undefined,
  session: string | null,
): TVars | undefined {
  if (!session || !declaresDeviceSession(document)) return variables;
  const given: Partial<Record<string, unknown>> = { ...variables };
  if (given[DEVICE_SESSION] !== undefined) return variables;
  return { ...variables, [DEVICE_SESSION]: session } as TVars;
}

/**
 * The member app's client, unchanged, except that a paired venue device's
 * session rides along on every Venue Smart call (see withDeviceSession). A
 * call it rode on that the server answers with VENUE_DEVICE_SESSION_ENDED
 * (revoked, expired) forgets that session, so the device goes back to the
 * start screen at once. The error still reaches the caller.
 */
export async function graphqlRequest<TResult, TVars extends object = Record<string, never>>(
  document: TypedDocumentNode<TResult, TVars> | DocumentNode,
  variables?: TVars,
  options: { auth?: boolean; retryOnNetworkError?: boolean } = {},
): Promise<TResult> {
  const session = currentDeviceSession();
  const sent = withDeviceSession(document, variables, session);
  try {
    return await memberRequest(document, sent, options);
  } catch (error: unknown) {
    const ended = sent !== variables && errorCode(error) === VENUE_DEVICE_SESSION_ENDED;
    // Only the session it carried: one paired again meanwhile stays.
    if (ended && currentDeviceSession() === session) {
      await useDeviceSessionStore.getState().forget(true);
    }
    throw error;
  }
}
