import { Link as RouterLink } from 'react-router';
import { Alert, AlertTitle, Stack, Typography } from '@mui/material';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { waNoneConnected } from '@duncit/utils';
import type { WaAccount } from './waAccounts.gql';

/** While no WhatsApp number is connected: what that means, the steps to connect one, and the way there. */
export default function WaConnectHelp({ accounts }: Readonly<{ accounts: readonly WaAccount[] }>) {
  const { t } = useTranslation();
  if (!waNoneConnected(accounts)) return null;
  return (
    <Alert severity="warning" data-testid="wa-connect-help">
      <AlertTitle>{t('crmWaGen.connectHelp.title')}</AlertTitle>
      <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
        <Typography variant="body2">{t('crmWaGen.connectHelp.body')}</Typography>
        <Stack component="ol" spacing={0.5} sx={{ m: 0, pl: 2.5, typography: 'body2' }}>
          <li>{t('crmWaGen.connectHelp.step1')}</li>
          <li>{t('crmWaGen.connectHelp.step2')}</li>
          <li>{t('crmWaGen.connectHelp.step3')}</li>
          <li>{t('crmWaGen.connectHelp.step4')}</li>
        </Stack>
        <DuncitButton component={RouterLink} to="/tools/whatsapp" size="small" variant="contained" startIcon={<WhatsAppIcon />}>
          {t('crmWaGen.connectHelp.open')}
        </DuncitButton>
      </Stack>
    </Alert>
  );
}
