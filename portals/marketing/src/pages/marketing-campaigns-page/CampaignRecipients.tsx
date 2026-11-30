import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Box, Typography } from '@mui/material';
import { DuncitTable, EM_DASH, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation, type Translator } from '@duncit/app-settings';
import { MARKETING_CAMPAIGN_RECIPIENTS_TABLE, type CampaignRecipientRow } from './queries';

interface Props {
  campaignId: string;
  formatDateTime: (value: Date | string) => string;
}

const getRowId = (row: CampaignRecipientRow) => row.id;

function columnsOf(t: Translator['t'], formatDate: (date: Date) => string): DuncitColumn<CampaignRecipientRow>[] {
  return [
    { field: 'name', headerName: t('marketing.campaignRecipients.columnName'), type: 'text', flex: 1, minWidth: 160, valueGetter: (row) => row.name || EM_DASH },
    { field: 'email', headerName: t('marketing.campaignRecipients.columnEmail'), type: 'text', sortable: false, filterable: false, minWidth: 170, valueGetter: (row) => row.email },
    { field: 'status', headerName: t('marketing.campaignRecipients.columnStatus'), type: 'text', width: 110, valueGetter: (row) => row.status },
    { field: 'reason', headerName: t('marketing.campaignRecipients.columnReason'), type: 'text', sortable: false, filterable: false, minWidth: 160, valueGetter: (row) => row.reason || EM_DASH },
    dateColumn<CampaignRecipientRow>({ field: 'opened_at', headerName: t('marketing.campaignRecipients.columnOpened'), hide: false, width: 160, formatDate }),
    dateColumn<CampaignRecipientRow>({ field: 'clicked_at', headerName: t('marketing.campaignRecipients.columnClicked'), hide: false, width: 160, formatDate }),
  ];
}

/** What happened to each lead a campaign to a CRM audience went to. */
export default function CampaignRecipients({ campaignId, formatDateTime }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<CampaignRecipientRow>(
    client,
    MARKETING_CAMPAIGN_RECIPIENTS_TABLE,
    'marketingCampaignRecipientsTable',
    { extraVariables: { campaign_id: campaignId } },
    [campaignId],
  );
  const columns = useMemo(() => columnsOf(t, formatDateTime), [t, formatDateTime]);
  return (
    <Box>
      <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
        {t('marketing.campaignRecipients.title')}
      </Typography>
      <DuncitTable<CampaignRecipientRow>
        ariaLabel={t('marketing.campaignRecipients.title')}
        tableId="marketing-campaign-recipients"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={t('marketing.campaignRecipients.empty')}
        searchPlaceholder={t('marketing.campaignRecipients.search')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
      />
    </Box>
  );
}
