import { ApolloLink, Observable } from '@apollo/client';

/**
 * How long each GraphQL operation took, for the clickstream's performance
 * events — measured in the Apollo chain, reported to whoever listens
 * (useClickstreamTracking registers the listener; this file imports no tracker,
 * so apollo.ts can use it without a cycle). Only the operation's name and
 * timing leave here, never its variables or its answer.
 */

export interface OperationTiming {
  operation: string;
  duration_ms: number;
  failed: boolean;
  /** The request never got an answer (offline, timeout). */
  network: boolean;
}

type Listener = (timing: OperationTiming) => void;

let listener: Listener | null = null;

/** The clickstream's own calls are never timed: reporting them would report the reports. */
const UNTIMED = new Set(['RecordAppEvents', 'ClickstreamClientConfig', 'RecordActivePing']);

export function onOperationTiming(next: Listener | null): void {
  listener = next;
}

export const apiTimingLink = new ApolloLink((operation, forward) => {
  const name = operation.operationName || 'anonymous';
  if (!listener || UNTIMED.has(name)) return forward(operation);
  const started = performance.now();
  const report = (failed: boolean, network: boolean) => listener?.({ operation: name, duration_ms: Math.round(performance.now() - started), failed, network });
  return new Observable((observer) => {
    const subscription = forward(operation).subscribe({
      next: (result) => {
        report(Boolean(result.errors?.length), false);
        observer.next(result);
      },
      error: (error: unknown) => {
        report(true, true);
        observer.error(error);
      },
      complete: () => observer.complete(),
    });
    return () => subscription.unsubscribe();
  });
});
