import { Alert, AlertTitle, Box } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';

/** A booking link whose role this page does not know: say so and offer the way to every role, instead of a broken form. */
export function InvalidRole({ homeUrl }: Readonly<{ homeUrl: string }>) {
  const { t } = useTranslation();
  return (
    <Box>
      <Alert severity="warning">
        <AlertTitle component="h2">{t('earnRoles.booking.external.invalidTitle')}</AlertTitle>
        {t('earnRoles.booking.external.invalidText')}
      </Alert>
      <DuncitButton variant="outlined" href={homeUrl} sx={{ mt: 3 }}>
        {t('earnRoles.booking.doneHome')}
      </DuncitButton>
    </Box>
  );
}
