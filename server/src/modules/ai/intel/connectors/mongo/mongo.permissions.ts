import { isBuiltinEntry } from '../intel.builtin';
import type { IIntelConnector } from '../intelConnector.model';
import { protectedReason, protectedText } from './mongo.protected';
import { UnsafeQueryError } from './mongo.safety';

/**
 * Which collections one database connector may use.
 *
 * - AUTO: every collection that is not protected, minus the ones an admin took
 *   out, and new ones as they appear. Reading only.
 * - CUSTOM: exactly the collections an admin chose.
 *
 * Duncit's own databases are AUTO unless an admin chose collections; a database
 * added from the Tech portal is CUSTOM, since nothing is known about it.
 * Protected collections are refused in both.
 */

export const COLLECTION_MODES = ['AUTO', 'CUSTOM'] as const;
export type CollectionMode = (typeof COLLECTION_MODES)[number];

type Scoped = Pick<IIntelConnector, 'config' | 'env_entry_id'>;
type Named = Scoped & Pick<IIntelConnector, 'name'>;

function namesIn(config: Record<string, unknown> | undefined, key: string): string[] {
  const value = config?.[key];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

export const chosenCollections = (c: Pick<IIntelConnector, 'config'>): string[] => namesIn(c.config, 'collections');
export const excludedCollections = (c: Pick<IIntelConnector, 'config'>): string[] => namesIn(c.config, 'excluded_collections');

/** The mode a config means, for one saved (or sent by a console) before modes existed too. */
export function modeOf(config: Record<string, unknown> | undefined, entryId: string): CollectionMode {
  const saved = config?.collection_mode;
  if (saved === 'AUTO' || saved === 'CUSTOM') return saved;
  return isBuiltinEntry('MONGODB', entryId) && namesIn(config, 'collections').length === 0 ? 'AUTO' : 'CUSTOM';
}

export const collectionMode = (c: Scoped): CollectionMode => modeOf(c.config, c.env_entry_id);

/** May Intel read this collection on this connector? */
export function isPermitted(c: Scoped, collection: string): boolean {
  if (!collection || protectedReason(collection)) return false;
  return collectionMode(c) === 'AUTO' ? !excludedCollections(c).includes(collection) : chosenCollections(c).includes(collection);
}

/** Says why a collection may not be read, so the answer names the rule instead of "no access". */
export function assertReadable(c: Named, collection: string): void {
  const reason = protectedReason(collection);
  if (reason) throw new UnsafeQueryError(`Collection "${collection}" cannot be read: ${protectedText(reason)}.`);
  if (!isPermitted(c, collection)) throw new UnsafeQueryError(`Collection "${collection}" is not permitted on ${c.name}.`);
}

/** Changes are only ever proposed on collections an admin chose by name. */
export function assertWritable(c: Named, collection: string): void {
  assertReadable(c, collection);
  if (collectionMode(c) === 'AUTO') throw new UnsafeQueryError(`${c.name} allows reading only. An Intel admin can choose the collections that may be changed in Settings › Database Connectors.`);
}

/** Nothing can be read until an admin chooses: the connection works and still answers no question. */
export const noCollections = (c: Scoped): boolean => collectionMode(c) === 'CUSTOM' && !chosenCollections(c).some((name) => !protectedReason(name));

export const NO_COLLECTIONS = 'No collection is allowed on this connection yet, so nothing can be read from it. An Intel admin can allow them in Settings › Database Connectors › Edit.';
