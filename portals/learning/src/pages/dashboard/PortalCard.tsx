import { Link as RouterLink } from 'react-router';
import { Card, CardActionArea, CardContent, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { portalName, portalPath } from '../../lib/learning';
import type { StaffLearningPortal } from '../../lib/queries';

/** One console's training on the dashboard: its name and how many videos it has; opens its playlists. */
export default function PortalCard({ entry }: Readonly<{ entry: StaffLearningPortal }>) {
  const { t } = useTranslation();
  const name = portalName(t, entry);
  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardActionArea
        component={RouterLink}
        to={portalPath(entry.portal)}
        sx={{ height: 1 }}
      >
        <CardContent>
          <Typography variant="h6" component="h2">
            {name}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('learning.dashboard.videoCount', { vars: { count: entry.count } })}
          </Typography>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}
