import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import type { WebsiteExperiencePermission } from '@duncit/gql-types';
import { EXPERIENCE_COMPONENTS, EXPERIENCE_PERMISSIONS, EXPERIENCE_SITES, type PermissionsData, type RegistryData, type SitesData } from './queries';
import type { Kind, Registry, SiteDef } from './types';

const NO_SITES: readonly SiteDef[] = [];

export interface Permissions {
  /** False until the server has said what the person may do: until then they may do nothing. */
  known: boolean;
  error: unknown;
  can: (permission: WebsiteExperiencePermission) => boolean;
}

/** What the signed-in person may do here. The server refuses the rest anyway. */
export function usePermissions(): Permissions {
  const { data, error } = useQuery<PermissionsData>(EXPERIENCE_PERMISSIONS);
  return useMemo(() => {
    const held = new Set<WebsiteExperiencePermission>(data?.websiteExperiencePermissions);
    return { known: Boolean(data), error, can: (permission) => held.has(permission) };
  }, [data, error]);
}

/** The websites, with their pages and places. */
export function useSites() {
  const { data, loading, error } = useQuery<SitesData>(EXPERIENCE_SITES);
  return { sites: data?.websiteExperienceSites ?? NO_SITES, loading: loading && !data, error };
}

/** One system's components, by type, and the websites they go on: what its editor is built from. */
export function useRegistry(kind: Kind) {
  const components = useQuery<RegistryData>(EXPERIENCE_COMPONENTS, { variables: { kind } });
  const websites = useSites();
  const list = components.data?.websiteExperienceComponents;
  const registry = useMemo<Registry>(() => new Map((list ?? []).map((def) => [def.type, def])), [list]);
  return { registry, sites: websites.sites, loading: (components.loading && !list) || websites.loading, error: components.error ?? websites.error };
}
