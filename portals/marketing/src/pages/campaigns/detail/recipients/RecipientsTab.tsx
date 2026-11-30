import { useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Chip, Stack } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import GroupAddIcon from '@mui/icons-material/GroupAdd';
import { DuncitButton } from '@duncit/buttons';
import { notifyError } from '@duncit/dialogs';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { downloadTextFile, parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { recipientFilterLabel } from '../../labels';
import { CAMPAIGN_RECIPIENTS_CSV, CAMPAIGN_RECIPIENTS_TABLE, type CampaignRecipient, type CampaignRecipientFilter, type CampaignRow } from '../../queries';
import { useCampaignNumbers } from '../../rates';
import RecipientDrawer from './RecipientDrawer';
import SaveAudienceDialog from './SaveAudienceDialog';
import { recipientColumns } from './recipient-columns';
import { countOf, recipientFilters } from './which';

const getRowId = (row: CampaignRecipient) => row.id;

/** Everybody a campaign was for: whom it reached, who was left out and why, and what each of them did. */
export default function RecipientsTab({ campaign }: Readonly<{ campaign: CampaignRow }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const numbers = useCampaignNumbers();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [which, setWhich] = useState<CampaignRecipientFilter>('ALL');
  const [opened, setOpened] = useState<CampaignRecipient | null>(null);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const { id, channel, name, stats } = campaign;
  const { currency } = stats;

  const fetchRows = useApolloTableFetch<CampaignRecipient>(
    client,
    CAMPAIGN_RECIPIENTS_TABLE,
    'campaignRecipientsTable',
    { extraVariables: { channel, id, which } },
    [channel, id, which],
  );
  const columns = useMemo(() => recipientColumns({ t, channel, numbers, currency, formatDateTime }), [channel, currency, formatDateTime, numbers, t]);

  const download = async () => {
    setDownloading(true);
    try {
      const { data } = await client.query<{ campaignRecipientsCsv: string }>({
        query: CAMPAIGN_RECIPIENTS_CSV,
        variables: { channel, id, which },
        fetchPolicy: 'no-cache',
      });
      if (!data) throw new Error(t('marketing.campaigns.recipient.csvFailed'));
      downloadTextFile(data.campaignRecipientsCsv, `${name}-${which.toLowerCase()}.csv`, 'text/csv;charset=utf-8');
    } catch (error) {
      notifyError(parseApiError(error, t('marketing.campaigns.recipient.csvFailed')));
    } finally {
      setDownloading(false);
    }
  };
  const chipLabel = (one: CampaignRecipientFilter) => {
    const count = countOf(one, stats);
    const label = recipientFilterLabel(t, one);
    return count === null ? label : t('marketing.campaigns.which.withCount', { vars: { label, n: numbers.count(count) } });
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }} role="group" aria-label={t('marketing.campaigns.which.label')}>
        {recipientFilters(channel).map((one) => (
          <Chip key={one} label={chipLabel(one)} color={one === which ? 'primary' : 'default'} variant={one === which ? 'filled' : 'outlined'} aria-pressed={one === which} onClick={() => setWhich(one)} />
        ))}
      </Stack>
      <DuncitTable<CampaignRecipient>
        key={which}
        ariaLabel={t('marketing.campaigns.tab.recipients')}
        tableId="marketing-campaign-recipients"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setOpened}
        emptyText={t('marketing.campaigns.recipient.empty')}
        searchPlaceholder={t('marketing.campaigns.recipient.search')}
        defaultSort={{ field: 'sent_at', dir: 'desc' }}
        toolbarActions={
          <>
            <DuncitButton size="small" variant="outlined" startIcon={<GroupAddIcon />} onClick={() => setSaving(true)}>
              {t('marketing.campaigns.saveAudience.action')}
            </DuncitButton>
            <DuncitButton size="small" variant="outlined" startIcon={<DownloadIcon />} loading={downloading} onClick={download}>
              {t('marketing.campaigns.recipient.csv')}
            </DuncitButton>
          </>
        }
      />
      {opened && <RecipientDrawer channel={channel} campaignId={id} currency={currency} recipient={opened} onClose={() => setOpened(null)} />}
      {saving && <SaveAudienceDialog campaign={campaign} which={which} onClose={() => setSaving(false)} />}
    </Stack>
  );
}
