import { Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { proofSourceText, triggerText } from './copy';
import type { AddressConsent, AddressConsentEntry } from './queries';

function Entry({ entry }: Readonly<{ entry: AddressConsentEntry }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const answer = entry.agreed ? t('marketing.campaigns.consent.yes') : t('marketing.campaigns.consent.no');
  const proof = [
    entry.proof_source ? proofSourceText(t, entry.proof_source) : '',
    entry.proof || entry.wording,
    entry.recorded_by_name ? t('marketing.campaigns.consent.recordedBy', { vars: { name: entry.recorded_by_name } }) : '',
  ];
  return (
    <ListItem disableGutters divider>
      <ListItemText
        primary={[answer, triggerText(t, entry.trigger), formatDateTime(entry.created_at)].join(' · ')}
        secondary={proof.filter(Boolean).join(' · ')}
      />
    </ListItem>
  );
}

/** Where one address stands, and every answer on record for it. */
export default function ConsentStatus({ consent }: Readonly<{ consent: AddressConsent }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5} data-testid="consent-status">
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography variant="subtitle1" component="p">
          {consent.address}
        </Typography>
        <Chip
          color={consent.agreed ? 'success' : 'default'}
          label={consent.agreed ? t('marketing.campaigns.consent.agreed') : t('marketing.campaigns.consent.notAnswered')}
        />
        {consent.opted_out && <Chip color="error" label={t('marketing.campaigns.consent.optedOut')} />}
        {consent.do_not_campaign && <Chip color="error" label={t('marketing.campaigns.consent.doNotCampaign')} />}
      </Stack>
      <Typography variant="subtitle2" component="h3">
        {t('marketing.campaigns.consent.history')}
      </Typography>
      {consent.history.length === 0 ? (
        <Typography color="text.secondary">{t('marketing.campaigns.consent.historyEmpty')}</Typography>
      ) : (
        <List dense disablePadding aria-label={t('marketing.campaigns.consent.history')}>
          {consent.history.map((entry) => (
            <Entry key={`${entry.created_at}-${entry.trigger}-${String(entry.agreed)}`} entry={entry} />
          ))}
        </List>
      )}
    </Stack>
  );
}
