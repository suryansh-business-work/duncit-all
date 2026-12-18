import { Stack, Typography } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { QueryGuard } from '@duncit/ui';
import type { StrategicType } from '@duncit/gql-types';
import { useTranslation } from '../i18n';
import { STRATEGIC_LEAD_NETWORK } from '../queries';
import type { Entity } from '../types';
import type { NetworkOptions } from './NetworkWorkspace';
import StrategicNetwork from './StrategicNetwork';

interface Props extends NetworkOptions {
  type: StrategicType;
  leadId: string;
}

/** A CRM lead's Strategic Network tab. It shows what is stored; opening it starts no research. */
export default function LeadStrategicNetwork({ type, leadId, ...options }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ strategicLeadNetwork: Entity }>(STRATEGIC_LEAD_NETWORK, { variables: { type, lead_id: leadId }, fetchPolicy: 'cache-and-network' });
  const entity = data?.strategicLeadNetwork;
  return (
    <Stack spacing={2} data-testid="strategic-lead-network">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('strategic.lead.intro')}
      </Typography>
      <QueryGuard loading={loading && !entity} error={entity ? undefined : error}>
        {entity ? <StrategicNetwork anchorId={entity.id} {...options} /> : null}
      </QueryGuard>
    </Stack>
  );
}
