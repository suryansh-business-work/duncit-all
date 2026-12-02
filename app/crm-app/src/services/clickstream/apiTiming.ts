import type { DocumentNode } from 'graphql';

/**
 * How long each GraphQL call took, for the clickstream's performance events:
 * measured around `gqlRequest` and handed to whoever listens
 * (product-analytics registers the listener; this file imports nothing of the
 * tracker, so the GraphQL client can use it without a cycle). Only the
 * operation's name and timing leave here, never its variables or its answer.
 * The CRM app's twin of mWeb's app/clickstream/apiTiming.ts (and the member app's).
 */

export interface OperationTiming {
  operation: string;
  duration_ms: number;
  failed: boolean;
  /** The request never got an answer (offline, DNS, timeout). */
  network: boolean;
}

type Listener = (timing: OperationTiming) => void;

let listener: Listener | null = null;

/** The clickstream's own calls are never timed: reporting them would report the reports. */
const UNTIMED = new Set(['CrmAppRecordAppEvents', 'CrmAppClickstreamClientConfig']);

export function onOperationTiming(next: Listener | null): void {
  listener = next;
}

/** The operation's name as the document declares it; `anonymous` when it has none. */
export function operationName(document: DocumentNode): string {
  for (const definition of document.definitions) {
    if (definition.kind === 'OperationDefinition') return definition.name?.value ?? 'anonymous';
  }
  return 'anonymous';
}

/** Starts the clock for one call; the returned function reports how it ended. */
export function startOperationTiming(
  document: DocumentNode,
  now: () => number = Date.now,
): (failed: boolean, network: boolean) => void {
  const operation = operationName(document);
  if (!listener || UNTIMED.has(operation)) return () => undefined;
  const started = now();
  return (failed, network) =>
    listener?.({ operation, duration_ms: Math.max(0, now() - started), failed, network });
}
