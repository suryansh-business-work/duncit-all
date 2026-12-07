import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { QueryGuard } from '@duncit/ui';

import { useTranslation } from '../i18n';
import { groupLabel } from '../labels';
import { ONBOARDING_API_CATALOGUE } from '../queries';
import type { ApiCatalogue, ApiEndpoint } from '../types';
import EndpointCard from './EndpointCard';

/** Endpoints grouped in the order the server lists them, so the docs read top to bottom. */
export function groupEndpoints(endpoints: readonly ApiEndpoint[]): Array<[string, ApiEndpoint[]]> {
  const groups = new Map<string, ApiEndpoint[]>();
  for (const endpoint of endpoints) {
    const list = groups.get(endpoint.group) ?? [];
    list.push(endpoint);
    groups.set(endpoint.group, list);
  }
  return [...groups.entries()];
}

/**
 * The public onboarding API, read from the server's own catalogue: what the
 * partner key can call, with which scope, and Test API on each read endpoint.
 * Internal admin operations are never listed — the catalogue holds only the
 * partner surface.
 */
export default function ApiCataloguePanel() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ onboardingApiCatalogue: ApiCatalogue }>(ONBOARDING_API_CATALOGUE);
  const catalogue = data?.onboardingApiCatalogue;
  const groups = useMemo(() => groupEndpoints(catalogue?.endpoints ?? []), [catalogue]);

  return (
    <QueryGuard loading={loading && !catalogue} error={error} notFound={!loading && !error && !catalogue}>
      {catalogue && (
        <Stack spacing={2}>
          <Alert severity="info">
            <Typography variant="body2">
              {t('onboardingIntegrations.api.baseUrl')}: <code>{catalogue.base_url}</code>
            </Typography>
            <Typography variant="body2">{t('onboardingIntegrations.api.authHint', { vars: { header: catalogue.auth_header } })}</Typography>
          </Alert>
          {groups.map(([group, endpoints]) => (
            <Stack key={group} spacing={1} component="section" aria-label={groupLabel(t, group)}>
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
                {groupLabel(t, group)}
              </Typography>
              {endpoints.map((endpoint) => (
                <EndpointCard key={endpoint.id} endpoint={endpoint} />
              ))}
            </Stack>
          ))}
        </Stack>
      )}
    </QueryGuard>
  );
}
