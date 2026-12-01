import { logs } from '@observability/log';

/**
 * Built-in sources kept in the SHARED index by another module (Marketing ›
 * Competitors). A module registers how it indexes itself when it is loaded, so
 * Intel never imports the module it indexes.
 */
type SharedIndex = () => Promise<number>;

const registered = new Set<SharedIndex>();

export function registerSharedIndex(rebuild: SharedIndex): void {
  registered.add(rebuild);
}

/** Start each built-in source indexing itself again; answers how many were started. */
export function rebuildSharedIndexes(): number {
  for (const rebuild of registered) {
    rebuild().catch((error: unknown) => logs.server.warn('intel', 'rebuild.shared', { error }));
  }
  return registered.size;
}

/** For tests: forget what was registered. */
export const forgetSharedIndexes = (): void => registered.clear();
