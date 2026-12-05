import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { formatValue } from '../entity-analytics/format';
import { DOWNLOAD_CONVERSION, type DownloadPlatform } from './queries';

interface Props {
  from: string;
  to: string;
  platform: DownloadPlatform | null;
}

/** Keys literal for the localization gate: each estimate, its explanation and its parts. */
const ESTIMATES = [
  {
    field: 'download_to_registration_pct',
    title: 'analytics.appDownloads.conversion.downloadToRegistration',
    hint: 'analytics.appDownloads.conversion.downloadToRegistrationHint',
  },
  {
    field: 'first_open_to_sign_in_pct',
    title: 'analytics.appDownloads.conversion.firstOpenToSignIn',
    hint: 'analytics.appDownloads.conversion.firstOpenToSignInHint',
  },
  {
    field: 'registration_to_phone_verified_pct',
    title: 'analytics.appDownloads.conversion.registrationToVerified',
    hint: 'analytics.appDownloads.conversion.registrationToVerifiedHint',
  },
] as const;

/**
 * Conversion ESTIMATES over the range. Download → registration needs every
 * store reported for the whole range; until then it says so instead of a
 * number made from half the downloads.
 */
export default function ConversionPanel({ from, to, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, error } = useQuery(DOWNLOAD_CONVERSION, { variables: { from, to, platform }, fetchPolicy: 'cache-and-network' });
  const conversion = data?.getDownloadConversion;
  return (
    <Stack spacing={1} data-testid="app-downloads-conversion">
      <Typography variant="h6" component="h2">
        {t('analytics.appDownloads.conversion.title')}
      </Typography>
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {conversion && (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          {ESTIMATES.map((estimate) => {
            const value = conversion[estimate.field];
            return (
              <Card key={estimate.field} variant="outlined" sx={{ flex: 1, minWidth: 0 }} data-testid={`app-downloads-conversion-${estimate.field}`}>
                <CardContent>
                  <Stack spacing={0.5}>
                    <Typography variant="subtitle2" component="h3">
                      {t(estimate.title)}
                    </Typography>
                    <Typography variant="h5" component="p">
                      {value === null || value === undefined ? t('analytics.appDownloads.conversion.unavailable') : formatValue(value, 'PERCENT')}
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {t(estimate.hint, {
                        vars: {
                          downloads: formatValue(conversion.store_first_time, 'COUNT'),
                          registrations: formatValue(conversion.registrations, 'COUNT'),
                          appRegistrations: formatValue(conversion.app_registrations, 'COUNT'),
                          firstOpens: formatValue(conversion.first_opens, 'COUNT'),
                          signedIn: formatValue(conversion.signed_in_installs, 'COUNT'),
                          verified: formatValue(conversion.phone_verified, 'COUNT'),
                        },
                      })}
                    </Typography>
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}
    </Stack>
  );
}
