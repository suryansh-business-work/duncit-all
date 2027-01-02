import { Chip, Link, Stack } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useTranslation } from '@duncit/app-settings';
import { urlConfigs } from '../../config/url-configs';

type Environment = 'STAGING' | 'PRODUCTION';

const LABEL_KEY: Record<Environment, string> = { STAGING: 'techMobile.envStaging', PRODUCTION: 'techMobile.envProduction' };

/**
 * Which environment's values this page edits, and the way to the other one's.
 * Staging and production keep their values on their own servers, so the other
 * environment is another console, never another tab of this one.
 */
export default function EnvironmentSwitch({
  current = urlConfigs.environment,
  otherUrl = urlConfigs.otherTechUrl,
}: Readonly<{ current?: Environment; otherUrl?: string }>) {
  const { t } = useTranslation();
  const other: Environment = current === 'STAGING' ? 'PRODUCTION' : 'STAGING';
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { xs: 'flex-start', sm: 'center' } }} data-testid="environment-switch">
      <Chip size="small" color={current === 'PRODUCTION' ? 'error' : 'warning'} label={t('techMobile.envCurrent', { vars: { environment: t(LABEL_KEY[current]) } })} />
      <Link href={otherUrl} target="_blank" rel="noreferrer" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
        {t('techMobile.envOpenOther', { vars: { environment: t(LABEL_KEY[other]) } })}
        <OpenInNewIcon fontSize="inherit" />
      </Link>
    </Stack>
  );
}
