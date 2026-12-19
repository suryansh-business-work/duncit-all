import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { QueryGuard } from '@duncit/ui';
import type { CrmEntityType } from '@duncit/gql-types';
import { useTranslation } from '../i18n';
import type { NearbyMap } from '../types';
import { NEARBY_FOR_LEAD } from './nearbyQueries';
import NearbyWorkspace, { type NearbyOptions } from './NearbyWorkspace';

interface Props extends NearbyOptions {
  leadType: CrmEntityType;
  leadId: string;
}

/** A CRM lead's Nearby tab: hosts, venues, creators and communities around it. Opening it looks for nothing new. */
export default function LeadNearby({ leadType, leadId, ...options }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ strategicNearbyForLead: NearbyMap }>(NEARBY_FOR_LEAD, { variables: { lead_type: leadType, lead_id: leadId }, fetchPolicy: 'cache-and-network' });
  const [found, setFound] = useState<NearbyMap | null>(null);
  const map = found ?? data?.strategicNearbyForLead;
  return (
    <Stack spacing={2} data-testid="nearby-lead">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('strategic.nearby.leadIntro')}
      </Typography>
      <QueryGuard loading={loading && !map} error={map ? undefined : error}>
        {map ? <NearbyWorkspace map={map} onMap={setFound} linkHome {...options} /> : null}
      </QueryGuard>
    </Stack>
  );
}
