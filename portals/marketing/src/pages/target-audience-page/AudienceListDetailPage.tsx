import { useQuery } from '@apollo/client/react';
import { useParams } from 'react-router';
import { Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import AudienceCampaigns from '../campaigns/list/AudienceCampaigns';
import CrmListDetail from '../crm-audience-page/CrmListDetail';
import InAppListDetail from './InAppListDetail';
import { AUDIENCE_LIST } from './queries';
import type { AudienceListRow } from './helpers';

/** One saved list, whichever kind it is: both live at /audience/:listId. */
export default function AudienceListDetailPage() {
  const { t } = useTranslation();
  const { listId = '' } = useParams<{ listId: string }>();
  const { data, loading, error } = useQuery<{ audienceList: AudienceListRow | null }>(AUDIENCE_LIST, {
    variables: { id: listId },
    fetchPolicy: 'cache-and-network',
    skip: !listId,
  });
  const list = data?.audienceList;

  return (
    <QueryGuard
      loading={loading && !data}
      error={error}
      errorText={error && parseApiError(error, t('marketing.audiences.loadFailed'))}
      notFound={!list}
      notFoundText={t('marketing.audiences.noLongerExists')}
      notFoundSeverity="warning"
      spinnerSx={{ p: 6 }}
    >
      {() =>
        list && (
          <Stack spacing={3}>
            {list.kind === 'CRM' ? <CrmListDetail list={list} /> : <InAppListDetail list={list} />}
            <AudienceCampaigns listId={list.id} />
          </Stack>
        )
      }
    </QueryGuard>
  );
}
