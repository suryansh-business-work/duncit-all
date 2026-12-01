import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Stack } from '@mui/material';
import { DetailsDrawer, QueryGuard } from '@duncit/ui';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/shell';
import { ASK_DUNCIT_USER } from '../shared/accessQueries';
import type { UserDetail } from '../shared/accessTypes';
import UserAccessPanel from './UserAccessPanel';
import UserSummary from './UserSummary';
import UserToolsTable from './UserToolsTable';

interface Props {
  userId: string | null;
  onClose: () => void;
  onChanged: () => void;
}

type Tab = 'access' | 'tools';
const ID_PREFIX = 'ask-duncit-user';

/** One person: what applies to them now, their settings, and every tool with what decides it. */
export default function UserDrawer({ userId, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ askDuncitUser: UserDetail | null }>(ASK_DUNCIT_USER, {
    variables: { userId },
    skip: !userId,
    fetchPolicy: 'cache-and-network',
  });
  const detail = data?.askDuncitUser;
  const items = useMemo<DuncitTabItem<Tab>[]>(
    () => [
      { value: 'access', label: t('ai.askDuncit.users.tabAccess') },
      { value: 'tools', label: t('ai.askDuncit.users.tabTools') },
    ],
    [t]
  );
  const tabs = useTabParam<Tab>({ items, fallback: 'access' });
  const changed = () => {
    refetch().catch(() => undefined);
    onChanged();
  };

  return (
    <DetailsDrawer
      open={Boolean(userId)}
      title={detail?.user.user_name || t('ai.askDuncit.users.person')}
      subtitle={detail?.username ? `@${detail.username}` : undefined}
      closeLabel={t('ai.askDuncit.cancel')}
      size="lg"
      onClose={onClose}
    >
      <QueryGuard loading={loading && !detail} error={error} errorText={t('ai.askDuncit.loadFailed')} spinnerSx={{ py: 6 }}>
        {() =>
          detail ? (
            <Stack sx={{ gap: 2 }}>
              <UserSummary detail={detail} />
              <DuncitTabs {...tabs} idPrefix={ID_PREFIX} aria-label={t('ai.askDuncit.users.title')} searchable={false} />
              <Box {...tabPanelProps(ID_PREFIX, tabs.value)}>
                {tabs.value === 'access' ? <UserAccessPanel user={detail.user} onChanged={changed} /> : <UserToolsTable userId={detail.user.user_id} onChanged={changed} />}
              </Box>
            </Stack>
          ) : null
        }
      </QueryGuard>
    </DetailsDrawer>
  );
}
