import { useQuery } from '@apollo/client/react';
import { Alert, Box, Card, CardContent, CircularProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { USER_APP_TIME } from './queries';
import AppTimeTiles from './AppTimeTiles';
import AppTimeChart from './AppTimeChart';

/**
 * Admin › User › Activity: how long the member spends in the Duncit app —
 * today, the last 7 and 30 days, this month, the averages and lifetime, with
 * daily and monthly bars. The time is foreground time on iOS, Android, web and
 * mWeb (never the CRM app), on calendar days of the admin's zone.
 */
export default function UserAppTimeSection({ userId }: Readonly<{ userId: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(USER_APP_TIME, {
    variables: { user_id: userId },
    skip: !userId,
    fetchPolicy: 'cache-and-network',
  });
  const time = data?.userAppTime;
  const hasTime = Boolean(time && time.lifetime_sessions > 0);
  return (
    <Card data-testid="admin-user-app-time">
      <CardContent>
        <Stack spacing={2}>
          <Box>
            <Typography variant="subtitle1" component="h2">
              {t('admin.timeInApp.title')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('admin.timeInApp.subtitle')}
            </Typography>
          </Box>
          {loading && !time && <CircularProgress size={22} aria-label={t('admin.timeInApp.loading')} />}
          {error && (
            <Alert severity="error" data-testid="admin-user-app-time-error">
              {parseApiError(error)}
            </Alert>
          )}
          {time && !hasTime && (
            <Alert severity="info" data-testid="admin-user-app-time-empty">
              {t('admin.timeInApp.empty')}
            </Alert>
          )}
          {time && hasTime && (
            <>
              <AppTimeTiles time={time} />
              <AppTimeChart time={time} />
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
