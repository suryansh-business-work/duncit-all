import { Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
// The Tech console's Environment Variables editor, pinned to one category — one
// editor for the keys, whichever console opens it (rules 34/40). The Dockerfile
// copies that console's src for the build, and the deploy filter rebuilds this
// console when it changes.
import EnvVariablesTab from '../../../../../tech/src/pages/environment/EnvVariablesTab';
import EnvAccessGate from '../../../../../tech/src/pages/environment/access-gate';

/**
 * MSG91 OTP Logs → MSG91 Settings: the MSG91 category of Environment Variables
 * on a page of its own — the widget ID and auth key behind every phone code,
 * with the same add / edit / test drawer. The Logs console mounts this page
 * too; what each console may do with the keys is decided by the server.
 */
export default function Msg91SettingsPage() {
  const { t } = useTranslation();
  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('tech.msg91.settingsTitle')} subtitle={t('tech.msg91.settingsSubtitle')} />
      {/* The keys sit behind the same emailed root-admin code as Environment Variables. */}
      <EnvAccessGate>
        <EnvVariablesTab category="MSG91" />
      </EnvAccessGate>
    </Stack>
  );
}
