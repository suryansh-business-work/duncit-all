import { useCallback } from 'react';
import type { TypedDocumentNode } from '@graphql-typed-document-node/core';

import { graphqlRequest } from '@/services/graphql.client';

/** Sends one POS read or write and answers its typed result. */
export type PosRequest = <TResult, TVars extends object>(
  document: TypedDocumentNode<TResult, TVars>,
  variables: TVars,
) => Promise<TResult>;

/**
 * THE one door every Venue Smart POS call goes through. Today they are the
 * owner's calls (no deviceSession). When a paired register runs this screen,
 * its stored session is added to the variables here, in this one place.
 */
export function usePosRequest(): PosRequest {
  return useCallback<PosRequest>(
    (document, variables) => graphqlRequest(document, variables, { auth: true }),
    [],
  );
}
