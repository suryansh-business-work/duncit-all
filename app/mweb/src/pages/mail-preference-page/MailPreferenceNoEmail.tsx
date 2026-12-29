import { Box } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import AddContactPrompt from '../../components/AddContactPrompt';

/** A number-only account: there is nothing to prefer until it has an address. */
export default function MailPreferenceNoEmail({ onAdded }: Readonly<{ onAdded: () => void }>) {
  const { t } = useTranslation();
  return (
    <Box data-testid="mail-preference-page-no-email" sx={{ maxWidth: 640, mx: 'auto', p: 2 }}>
      <AddContactPrompt
        channel="EMAIL"
        testId="mail-preference-add-email"
        hint={t('mweb.profile.addEmailHint')}
        label={t('mweb.profile.addEmail')}
        onAdded={onAdded}
      />
    </Box>
  );
}
