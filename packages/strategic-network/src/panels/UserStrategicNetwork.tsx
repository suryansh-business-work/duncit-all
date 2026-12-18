import { useState } from 'react';
import { MenuItem, Stack, TextField } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { EmptyState, QueryGuard } from '@duncit/ui';
import { STRATEGIC_TYPE_KEY } from '@duncit/utils';
import { useTranslation } from '../i18n';
import { STRATEGIC_USER_NETWORK } from '../queries';
import type { Entity } from '../types';
import type { NetworkOptions } from './NetworkWorkspace';
import StrategicNetwork from './StrategicNetwork';

/** An account's Strategic Network: pick which of its host, venue or community profiles is the centre. */
export default function UserStrategicNetwork({ userId, ...options }: Readonly<NetworkOptions & { userId: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ strategicUserNetwork: Entity[] }>(STRATEGIC_USER_NETWORK, { variables: { user_id: userId }, fetchPolicy: 'cache-and-network' });
  const [picked, setPicked] = useState<string | null>(null);
  const profiles = data?.strategicUserNetwork ?? [];
  const active = profiles.find((profile) => profile.id === picked) ?? profiles[0];
  return (
    <QueryGuard loading={loading && !data} error={data ? undefined : error}>
      {active ? (
        <Stack spacing={2} data-testid="strategic-user-network">
          <TextField select size="small" label={t('strategic.user.profile')} value={active.id} onChange={(event) => setPicked(event.target.value)} sx={{ maxWidth: (theme) => theme.spacing(60) }}>
            {profiles.map((profile) => (
              <MenuItem key={profile.id} value={profile.id}>
                {`${profile.name} (${t(STRATEGIC_TYPE_KEY[profile.entity_type])})`}
              </MenuItem>
            ))}
          </TextField>
          <StrategicNetwork anchorId={active.id} {...options} />
        </Stack>
      ) : (
        <EmptyState compact title={t('strategic.user.empty')} />
      )}
    </QueryGuard>
  );
}
