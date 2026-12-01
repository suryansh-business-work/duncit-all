import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { useNavigate, useSearchParams } from 'react-router';
import { FormControlLabel, Stack, Switch } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { dmPath } from '../../../../lib/routes';
import { PLATFORMS } from '../../../social-accounts-page/copy';
import type { SocialPlatform } from '../../../social-accounts-page/queries';
import { BulkDialog } from '../bulk-form';
import { MessageDialog } from '../message-form';
import { SET_SOCIAL_FOLLOWERS_DO_NOT_MESSAGE, SOCIAL_FOLLOWERS_TABLE, type SocialFollower, type SocialFollowerAccount, type SocialFollowerSettings } from '../queries';
import FollowerBulkBar from './FollowerBulkBar';
import NetworkFilter from './NetworkFilter';
import { followerActions } from './follower-actions';
import { getFollowerColumns } from './follower-columns';

interface Props {
  accounts: readonly SocialFollowerAccount[];
  settings: SocialFollowerSettings;
  canManage: boolean;
  /** Changes when a list was updated, so the table reads again. */
  version: string;
  onChanged: () => void;
}

const getRowId = (row: SocialFollower) => row.id;
const NETWORK_PARAM = 'network';

/** The followers of the network the URL names, or of all; a row or several are messaged from here. */
export default function FollowersTab({ accounts, settings, canManage, version, onChanged }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [reachable, setReachable] = useState(false);
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [messaging, setMessaging] = useState<SocialFollower | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const refetchRef = useRef<(() => void) | null>(null);
  const clearRef = useRef<(() => void) | null>(null);
  const [markMut] = useMutation<{ setSocialFollowersDoNotMessage: number }>(SET_SOCIAL_FOLLOWERS_DO_NOT_MESSAGE);

  const network = PLATFORMS.find((platform) => platform.toLowerCase() === params.get(NETWORK_PARAM)) ?? null;

  const reload = useCallback(() => {
    refetchRef.current?.();
    onChanged();
  }, [onChanged]);
  const clear = useCallback(() => {
    clearRef.current?.();
    setChosen([]);
  }, []);

  // Another slice is another table: what was ticked in this one is not on it.
  const pickNetwork = (next: SocialPlatform | null) => {
    clear();
    setParams((before) => {
      const after = new URLSearchParams(before);
      if (next) after.set(NETWORK_PARAM, next.toLowerCase());
      else after.delete(NETWORK_PARAM);
      return after;
    });
  };
  const pickReachable = (on: boolean) => {
    clear();
    setReachable(on);
  };

  const mark = useCallback(
    async ({ ids, value }: { ids: readonly string[]; value: boolean }) => {
      try {
        await markMut({ variables: { ids, value } });
        notify(t(value ? 'marketing.followers.marked' : 'marketing.followers.unmarked'), 'success');
        clear();
        reload();
      } catch (error_) {
        notify(parseApiError(error_), 'error');
      }
    },
    [clear, markMut, reload, t]
  );

  const columns = useMemo(() => {
    const actions = followerActions(
      {
        onMessage: setMessaging,
        onOpenChat: (platform, chatId) => navigate(dmPath(platform, chatId)),
        onMark: (row) => mark({ ids: [row.id], value: !row.do_not_message }),
      },
      t
    );
    return getFollowerColumns({ accounts, actions, formatNumber: (value) => value.toLocaleString(locale) }, t);
  }, [accounts, locale, mark, navigate, t]);

  const variables = { platform: network, reachable };
  const fetchRows = useApolloTableFetch<SocialFollower>(client, SOCIAL_FOLLOWERS_TABLE, 'socialFollowersTable', { extraVariables: variables }, [network, reachable, version]);
  const selection = useMemo(() => ({ onChange: (rows: SocialFollower[]) => setChosen(rows.map(getRowId)), clearRef }), []);

  return (
    <Stack spacing={2} data-tour="follower-list">
      <NetworkFilter accounts={accounts} value={network} onChange={pickNetwork} />
      <FollowerBulkBar
        count={chosen.length}
        settings={settings}
        canManage={canManage}
        onMessage={() => setBulkOpen(true)}
        onDoNotMessage={() => mark({ ids: chosen, value: true })}
        onClear={clear}
      />
      <DuncitTable<SocialFollower>
        key={`${network ?? 'ALL'}-${reachable}`}
        tableId="marketing-followers"
        ariaLabel={t('marketing.followers.tableLabel')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        selection={selection}
        refetchRef={refetchRef}
        emptyText={t('marketing.followers.empty')}
        searchPlaceholder={t('marketing.followers.search')}
        defaultSort={{ field: 'first_seen_at', dir: 'desc' }}
        toolbarActions={
          <FormControlLabel
            control={<Switch checked={reachable} onChange={(_event, on) => pickReachable(on)} />}
            label={t('marketing.followers.reachableOnly')}
            data-testid="follower-reachable"
          />
        }
      />
      {messaging && <MessageDialog follower={messaging} onClose={() => setMessaging(null)} onSent={reload} />}
      {bulkOpen && (
        <BulkDialog
          ids={chosen}
          onClose={() => setBulkOpen(false)}
          onQueued={() => {
            clear();
            reload();
          }}
        />
      )}
    </Stack>
  );
}
