import { Alert, AlertTitle, Box, Stack, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { Link as RouterLink } from 'react-router';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { GoogleAnalyticsConnection } from '@duncit/gql-types';
import { TAGS_PATH } from '../paths';

/** A website that loads no tag sends Google nothing, so there is nothing to show until it has one. */
export function NoTagNotice({ website }: Readonly<{ website: string }>) {
  const { t } = useTranslation();
  return (
    <Alert
      severity="info"
      data-testid="google-analytics-no-tag"
      action={
        <DuncitButton size="small" variant="outlined" color="inherit" component={RouterLink} to={TAGS_PATH}>
          {t('analytics.googleAnalytics.openTags')}
        </DuncitButton>
      }
    >
      <AlertTitle>{t('analytics.googleAnalytics.noTagTitle', { vars: { website } })}</AlertTitle>
      {t('analytics.googleAnalytics.noTagBody')}
    </Alert>
  );
}

/**
 * What is left to set up before Google can be read — never numbers. A dashboard
 * of zeros would say nobody visited, which is a claim nobody measured.
 */
export function ConnectionNotice({ connection }: Readonly<{ connection: GoogleAnalyticsConnection }>) {
  const { t } = useTranslation();
  const steps = [
    t('analytics.googleAnalytics.setup.stepProject'),
    t('analytics.googleAnalytics.setup.stepKey'),
    t('analytics.googleAnalytics.setup.stepViewer'),
  ];
  return (
    <Alert
      severity="warning"
      data-testid="google-analytics-setup"
      action={
        connection.setup_url ? (
          <DuncitButton
            size="small"
            variant="outlined"
            color="inherit"
            href={connection.setup_url}
            target="_blank"
            rel="noopener noreferrer"
            endIcon={<OpenInNewIcon fontSize="small" />}
          >
            {t('analytics.appInsights.config.open')}
          </DuncitButton>
        ) : undefined
      }
    >
      <AlertTitle>{t('analytics.googleAnalytics.setup.title')}</AlertTitle>
      <Stack spacing={1}>
        {connection.problem && <Typography variant="body2">{connection.problem}</Typography>}
        <Typography variant="body2">{t('analytics.googleAnalytics.setup.body')}</Typography>
        <Box component="ol" sx={{ m: 0, pl: 2.5 }}>
          {steps.map((step) => (
            <li key={step}>
              <Typography variant="body2">{step}</Typography>
            </li>
          ))}
        </Box>
      </Stack>
    </Alert>
  );
}
