import type { AuthUser } from '@context';
import { effectiveRoleKeys } from '@modules/access/user/effective-roles';
import { hasPortalAccess } from '@modules/portals/portal.gate';
import { environmentUrl } from '@modules/platform/portalMode/portalMode.links';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
import { logs } from '@observability/log';
import type { UserCaller } from '@utils/execute-as-user';
import { SEARCH_CONCURRENCY } from './globalSearch.constants';
import { mapPool } from './globalSearch.pool';
import { SEARCH_PROVIDERS } from './globalSearch.registry';
import { runProvider, type ProviderOutcome } from './globalSearch.run';
import type { SearchHit, SearchProvider } from './globalSearch.types';

export interface SearchRequest {
  caller: UserCaller;
  user: AuthUser;
  /** Already cleaned (cleanSearchText). */
  text: string;
  perGroup: number;
  /** Only these consoles (`PORTAL_REGISTRY` keys); every console the person can open when absent. */
  portals?: readonly string[] | null;
  /** Only these providers (the AI plan names them); all of them when absent. */
  providers?: readonly string[] | null;
}

export interface SearchGroup {
  provider: string;
  portal: string;
  portal_name: string;
  entity_key: string;
  entity_label: string;
  total: number;
  hits: Array<SearchHit & { url: string }>;
}

export interface SearchPayload {
  text: string;
  groups: SearchGroup[];
  /** Kinds of record this person's roles open, and so were read. */
  searched: number;
  /** Kinds a resolver refused them: counted, never shown. */
  skipped: number;
  /** Kinds that failed or timed out — the box tells the person some sources did not answer. */
  failed: number;
}

const portalOf = (key: string) => PORTAL_REGISTRY.find((portal) => portal.key === key);
const trimSlash = (url: string) => url.replace(/\/+$/, '');

/** The providers this person's roles can open, narrowed by the request. */
export function providersFor(roleKeys: readonly string[], request: Pick<SearchRequest, 'portals' | 'providers'>): SearchProvider[] {
  const portals = request.portals?.length ? new Set(request.portals) : null;
  const wanted = request.providers?.length ? new Set(request.providers) : null;
  const allowed = SEARCH_PROVIDERS.filter(
    (provider) =>
      hasPortalAccess(provider.portal, roleKeys) && (!portals || portals.has(provider.portal)) && (!wanted || wanted.has(provider.key))
  );
  // Two consoles that list the same table (Hosts and Onboarding both open hosts) would read it twice and show one record twice:
  // the first, in registry order, answers for it.
  const tables = new Set<string>();
  return allowed.filter((provider) => !tables.has(provider.table) && tables.add(provider.table));
}

function toGroup(outcome: Extract<ProviderOutcome, { kind: 'ok' }>): SearchGroup {
  const { provider, hits, total } = outcome;
  const portal = portalOf(provider.portal);
  const base = portal ? trimSlash(environmentUrl(portal.url)) : '';
  return {
    provider: provider.key,
    portal: provider.portal,
    portal_name: portal?.name ?? provider.portal,
    entity_key: provider.entityKey,
    entity_label: provider.entityLabel,
    total,
    hits: hits.map((hit) => ({ ...hit, url: `${base}${hit.path}` })),
  };
}

/**
 * The deep search: every kind of record the person's roles open, read in
 * parallel as them, each answering only with what its own console would show.
 */
export async function searchEverywhere(request: SearchRequest): Promise<SearchPayload> {
  // Roles come from the database, never from the token snapshot: a role granted or taken away since sign-in counts at once.
  const roleKeys = await effectiveRoleKeys(request.user.id);
  const providers = providersFor(roleKeys, request);
  const outcomes = await mapPool(providers, SEARCH_CONCURRENCY, (provider) =>
    runProvider(request.caller, provider, request.text, request.perGroup)
  );
  const groups = outcomes.flatMap((outcome) => (outcome.kind === 'ok' && outcome.hits.length > 0 ? [toGroup(outcome)] : []));
  const skipped = outcomes.filter((outcome) => outcome.kind === 'skipped').length;
  const failed = outcomes.filter((outcome) => outcome.kind === 'failed').length;
  // Counts only: what was typed can be a phone number or an email, so it is never logged.
  logs.server.info('globalSearch', 'search', {
    userId: request.user.id,
    chars: request.text.length,
    searched: providers.length,
    groups: groups.length,
    skipped,
    failed,
  });
  return { text: request.text, groups, searched: providers.length, skipped, failed };
}
