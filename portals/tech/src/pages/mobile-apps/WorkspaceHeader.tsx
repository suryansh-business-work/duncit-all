import { useNavigate } from 'react-router';
import { Alert, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import AudienceBadges, { AppGlyph } from './AppIdentity';
import { MOBILE_APP_LIST, SLUG_OF_APP, switchAppPath, type AppSlug } from './apps';
import type { MobileApp } from './queries';

interface Props {
  app: MobileApp;
  pathname: string;
}

/** Which application this is, who it is for, and the one dropdown that opens the same page of any other. */
export default function WorkspaceHeader({ app, pathname }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const current = SLUG_OF_APP[app.app];
  return (
    <Stack spacing={1.5}>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        <AppGlyph audience={app.audience} />
        <Typography variant="h5" component="h1" data-testid="mobile-app-name">
          {app.name}
        </Typography>
        <AudienceBadges audience={app.audience} />
        <TextField
          select
          size="small"
          label={t('techMobile.switchApp')}
          value={current}
          // MUI calls this only for a different application: the page it opens is the same one of that app.
          onChange={(event) => navigate(switchAppPath(pathname, event.target.value as AppSlug))}
          sx={{ ml: 'auto', minWidth: 220 }}
        >
          {MOBILE_APP_LIST.map((entry) => (
            <MenuItem key={entry.slug} value={entry.slug} data-testid={`mobile-app-switch-${entry.slug}`}>
              {t(entry.labelKey)}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      {app.audience === 'ORGANIZATION' && (
        <Alert severity="warning" data-testid="mobile-app-private-notice">
          {t('techMobile.privateNotice')}
        </Alert>
      )}
    </Stack>
  );
}
