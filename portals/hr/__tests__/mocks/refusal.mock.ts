/**
 * A write the HR server refuses, as it answers one: a GraphQL error whose
 * message names the rule and whose code says what kind of refusal it is
 * (server/src/modules/hr/employee/employee.store.ts `fail`).
 */
export const refusal = (message: string, code: 'BAD_REQUEST' | 'BAD_USER_INPUT' | 'CONFLICT' | 'FORBIDDEN' | 'NOT_FOUND') => () => ({
  errors: [{ message, extensions: { code } }],
});

/**
 * Collects the console's toasts (`notify` events) so a spec can read what the person was told.
 * Keeps only what the person reads (message and severity); `notify` also sends a display duration.
 */
export function collectToasts() {
  const toasts: { message: string; severity: string }[] = [];
  const listen = (event: Event) => {
    const { message, severity } = (event as CustomEvent<{ message: string; severity: string }>).detail;
    toasts.push({ message, severity });
  };
  return {
    toasts,
    start: () => globalThis.window.addEventListener('duncit:notify', listen),
    stop: () => globalThis.window.removeEventListener('duncit:notify', listen),
  };
}
