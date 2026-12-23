import { Alert, AlertTitle, Link, List, ListItem, ListItemText, Stack } from '@mui/material';
import { useNavigate } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { appPath, SLUG_OF_APP } from '../apps';
import type { MobileApp } from '../queries';

const STEPS = ['techMobile.customGuideStep1', 'techMobile.customGuideStep2', 'techMobile.customGuideStep3', 'techMobile.customGuideStep4'] as const;

/** Whether the iOS side is a Custom App that still waits for a person to confirm it. */
export const needsCustomAppConfirmation = (app: MobileApp): boolean =>
  app.ios.distribution === 'APPLE_CUSTOM_APP' && app.ios.distribution_state === 'NEEDS_CONFIRMATION';

/**
 * What to confirm before a Custom App goes out: the one place Apple lets the organization be set is
 * its own console, so the portal lists the checks and links to where the answer is saved.
 */
export default function CustomAppGuide({ app }: Readonly<{ app: MobileApp }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (!needsCustomAppConfirmation(app)) return null;
  return (
    <Alert
      severity="warning"
      data-testid="custom-app-guide"
      action={
        <DuncitButton size="small" color="inherit" onClick={() => navigate(appPath(SLUG_OF_APP[app.app], 'settings', 'distribution'))}>
          {t('techMobile.customGuideOpen')}
        </DuncitButton>
      }
    >
      <AlertTitle>{t('techMobile.customGuideTitle', { vars: { app: app.name } })}</AlertTitle>
      <Stack spacing={1}>
        <List dense disablePadding component="ol" sx={{ pl: 2.5, listStyleType: 'decimal' }}>
          {STEPS.map((key) => (
            <ListItem key={key} disableGutters sx={{ display: 'list-item', py: 0.25 }}>
              <ListItemText primary={t(key)} />
            </ListItem>
          ))}
        </List>
        <Link href="https://business.apple.com" target="_blank" rel="noreferrer">
          {t('techMobile.linkAppleBusinessManager')}
        </Link>
      </Stack>
    </Alert>
  );
}
