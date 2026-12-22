import { asc, AscError } from './appStoreConnect.gateway';

/**
 * Where an App Store app is sold. India only, or every country the app can be
 * sold in. Reads are plain GETs; the write sets availability the way Apple's
 * app-availability resources describe it, one territory at a time for an app
 * that already has a record and in one document for an app that has none.
 */

export type AvailabilityTarget = 'INDIA' | 'GLOBAL';

/** Apple's id for India among its territories. */
export const INDIA_TERRITORY = 'IND';

export interface TerritoryAvailability {
  id: string;
  territory: string;
  available: boolean;
}

export interface AppAvailability {
  /** Empty while the app has no availability record yet. */
  id: string;
  territories: TerritoryAvailability[];
}

interface AscRecord {
  id?: string;
  attributes?: { available?: boolean };
  relationships?: { territory?: { data?: { id?: string } } };
}

const recordsOf = (data: unknown): AscRecord[] => (Array.isArray(data) ? (data as AscRecord[]) : []);

/** Apple answers 404 for an app that has no availability yet. */
async function availabilityRecord(token: string, appId: string): Promise<string> {
  try {
    const res = await asc.get(token, `/apps/${appId}/appAvailabilityV2`);
    return res.data?.id ? String(res.data.id) : '';
  } catch (err) {
    if (err instanceof AscError && err.status === 404) return '';
    throw err;
  }
}

/** The app's availability record and, for each territory, whether it is on sale there. */
export async function readAppAvailability(token: string, appId: string): Promise<AppAvailability> {
  const id = await availabilityRecord(token, appId);
  if (!id) return { id: '', territories: [] };
  const query = new URLSearchParams({ include: 'territory', limit: '200' });
  const res = await asc.get(token, `/v2/appAvailabilities/${id}/territoryAvailabilities?${query}`);
  return {
    id,
    territories: recordsOf(res.data).map((record) => ({
      id: String(record.id ?? ''),
      territory: String(record.relationships?.territory?.data?.id ?? ''),
      available: record.attributes?.available === true,
    })),
  };
}

/** Whether what Apple has is what was asked for. An app with no record matches nothing. */
export function matchesTarget(current: AppAvailability, target: AvailabilityTarget): boolean {
  if (current.territories.length === 0) return false;
  const open = current.territories.filter((t) => t.available).map((t) => t.territory);
  return target === 'INDIA' ? open.length === 1 && open[0] === INDIA_TERRITORY : open.length === current.territories.length;
}

async function allTerritories(token: string): Promise<string[]> {
  const res = await asc.get(token, `/territories?${new URLSearchParams({ limit: '200' })}`);
  return recordsOf(res.data).map((record) => String(record.id ?? '')).filter(Boolean);
}

const wanted = (target: AvailabilityTarget, territory: string): boolean => target === 'GLOBAL' || territory === INDIA_TERRITORY;

/** A new app has no record: create it with every territory it is to be sold in. */
async function createAvailability(token: string, appId: string, target: AvailabilityTarget): Promise<number> {
  const territories = target === 'GLOBAL' ? await allTerritories(token) : [INDIA_TERRITORY];
  const local = (territory: string) => `\${${territory.toLowerCase()}}`;
  await asc.document(token, '/v2/appAvailabilities', {
    data: {
      type: 'appAvailabilities',
      attributes: { availableInNewTerritories: target === 'GLOBAL' },
      relationships: {
        app: { data: { type: 'apps', id: appId } },
        territoryAvailabilities: { data: territories.map((territory) => ({ type: 'territoryAvailabilities', id: local(territory) })) },
      },
    },
    included: territories.map((territory) => ({
      type: 'territoryAvailabilities',
      id: local(territory),
      attributes: { available: true },
      relationships: { territory: { data: { type: 'territories', id: territory } } },
    })),
  });
  return territories.length;
}

const BATCH = 10;

/** An app that has a record: flip only the territories that differ from what was asked. */
async function changeAvailability(token: string, current: AppAvailability, target: AvailabilityTarget): Promise<number> {
  const differing = current.territories.filter((t) => t.available !== wanted(target, t.territory));
  for (let i = 0; i < differing.length; i += BATCH) {
    await Promise.all(
      differing.slice(i, i + BATCH).map((t) =>
        asc.patch(token, `/territoryAvailabilities/${t.id}`, {
          type: 'territoryAvailabilities',
          id: t.id,
          attributes: { available: wanted(target, t.territory) },
        })
      )
    );
  }
  return differing.length;
}

/** What was changed: how many territories were written, or nothing when Apple already had it right. */
export interface AvailabilityResult {
  changed: number;
  already: boolean;
}

/** Make the app's availability what was asked. Writes nothing when it already is. */
export async function applyAppAvailability(token: string, appId: string, target: AvailabilityTarget): Promise<AvailabilityResult> {
  const current = await readAppAvailability(token, appId);
  if (matchesTarget(current, target)) return { changed: 0, already: true };
  const changed = current.id ? await changeAvailability(token, current, target) : await createAvailability(token, appId, target);
  return { changed, already: false };
}
