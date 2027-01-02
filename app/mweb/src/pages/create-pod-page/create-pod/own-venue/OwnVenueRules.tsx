import { Alert, AlertTitle, Box } from '@mui/material';
import { ownVenueRuleKeys } from '@duncit/utils';
import { useTranslation } from '../../../../i18n/useTranslation';

/** What using an own venue means, said before the host types it: who runs it,
 * what is not sent, Duncit's review and where the money goes. Native twin. */
export default function OwnVenueRules({ pct }: Readonly<{ pct: number | null | undefined }>) {
  const { t } = useTranslation();
  return (
    <Alert severity="warning" data-testid="own-venue-warning">
      <AlertTitle>{t('mweb.createPod.ownVenue.rules.title')}</AlertTitle>
      <Box component="ul" sx={{ m: 0, pl: 2 }}>
        {ownVenueRuleKeys(pct).map((key) => (
          <li key={key}>{t(key, { vars: { pct: pct ?? 0 } })}</li>
        ))}
      </Box>
    </Alert>
  );
}
