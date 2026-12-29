import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { nearbyShortText } from '@duncit/utils';
import { useTranslation } from '../i18n';
import type { NearbyMap } from '../types';
import ReadinessChip from './ReadinessChip';
import ReadinessPillars from './ReadinessPillars';
import ReadinessScale from './ReadinessScale';

interface Props {
  map: NearbyMap;
  onUsers: () => void;
}

/** Whether this zone has the hosts, venues and users to run in. A list not made yet has nothing to say. */
export default function ReadinessCard({ map, onUsers }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { area } = map;
  if (map.status !== 'READY') return null;
  return (
    <Card variant="outlined" data-testid="nearby-readiness">
      <CardContent>
        <Stack spacing={2}>
          <Typography variant="h6" component="h2">
            {t('strategic.nearby.readiness.title')}
          </Typography>
          {area ? (
            <>
              <Stack spacing={0.5} role="status">
                <ReadinessChip level={area.level} />
                <Typography variant="body2">{nearbyShortText(t, area)}</Typography>
              </Stack>
              <ReadinessPillars area={area} onUsers={map.can_manage ? onUsers : undefined} />
              {area.city_only_users > 0 ? (
                <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="nearby-city-only">
                  {t('strategic.nearby.readiness.cityOnly', { count: area.city_only_users, vars: { city: area.city_only_city } })}
                </Typography>
              ) : null}
              <ReadinessScale level={area.level} />
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t('strategic.nearby.readiness.asOn', { vars: { date: formatDateTime(area.counted_at) } })}
              </Typography>
            </>
          ) : (
            <Typography variant="body2">{t('strategic.nearby.readiness.notCounted')}</Typography>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
