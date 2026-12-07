import { useNavigate } from 'react-router';
import { Alert, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import AudienceBadges, { AppGlyph } from './AppIdentity';
import { APP_OF_SLUG, SLUG_OF_APP, switchAppPath, type AppSlug } from './apps';
import type { MobileApp } from './queries';

const SLUGS = Object.keys(APP_OF_SLUG) as AppSlug[];

const NAME_KEY: Record<AppSlug, string> = {
  duncit: 'techMobile.appDuncit',
  'duncit-crm': 'techMobile.appDuncitCrm',
  'venue-studio': 'techMobile.appVenueStudio',
};

interface Props {
  app: MobileApp;
  pathname: string;
}

/** Which application this is, who it is for, and the switch to the same page of the other one. */
export default function WorkspaceHeader({ app, pathname }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Stack spacing={1.5}>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        <AppGlyph audience={app.audience} />
        <Typography variant="h5" component="h1" data-testid="mobile-app-name">
          {app.name}
        </Typography>
        <AudienceBadges audience={app.audience} />
        <ToggleButtonGroup
          size="small"
          exclusive
          value={SLUG_OF_APP[app.app]}
          onChange={(_event, next: AppSlug | null) => next && navigate(switchAppPath(pathname, next))}
          aria-label={t('techMobile.switchApp')}
          sx={{ ml: 'auto' }}
        >
          {SLUGS.map((slug) => (
            <ToggleButton key={slug} value={slug} data-testid={`mobile-app-switch-${slug}`}>
              {t(NAME_KEY[slug])}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>
      {app.audience === 'ORGANIZATION' && (
        <Alert severity="warning" data-testid="mobile-app-private-notice">
          {t('techMobile.privateNotice')}
        </Alert>
      )}
    </Stack>
  );
}
