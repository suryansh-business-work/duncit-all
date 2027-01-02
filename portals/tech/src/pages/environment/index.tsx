import { Stack } from '@mui/material';
import TuneIcon from '@mui/icons-material/Tune';
import { useTranslation } from '@duncit/app-settings';
import { PageHeader } from '@duncit/ui';
import EnvAccessGate from './access-gate';
import EnvironmentSwitch from './EnvironmentSwitch';
import EnvWorkspace from './workspace';

/**
 * Tech → Environment Variables. Behind an emailed code to the root admin, then
 * a 250px sidebar of every section — overview, the grouped categories, portal
 * mapping and settings — in place of the old tab strips.
 */
export default function EnvironmentPage() {
  const { t } = useTranslation();

  return (
    <Stack spacing={2.5}>
      <PageHeader
        icon={<TuneIcon color="primary" />}
        title={t('shell.nav.environmentVariables')}
        titleWeight={800}
        subtitle={t('tech.environment.pageSubtitle')}
        actions={<EnvironmentSwitch />}
      />

      <EnvAccessGate>
        <EnvWorkspace />
      </EnvAccessGate>
    </Stack>
  );
}
