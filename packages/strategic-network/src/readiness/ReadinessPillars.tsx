import { LinearProgress, Stack, Typography } from '@mui/material';
import GroupIcon from '@mui/icons-material/Group';
import { DuncitButton } from '@duncit/buttons';
import { NEARBY_PILLAR_KEY, nearbyPillars, type NearbyPillar } from '@duncit/utils';
import { useTranslation, type Translate } from '../i18n';
import type { NearbyArea } from '../types';

/** What stands behind each count: the leads still to onboard, or how the users were found. */
function detailOf(t: Translate, area: NearbyArea, pillar: NearbyPillar): string {
  if (pillar === 'hosts') return t('strategic.nearby.readiness.toOnboard', { count: area.host_leads });
  if (pillar === 'venues') return t('strategic.nearby.readiness.toOnboard', { count: area.venue_leads });
  return [t('strategic.nearby.readiness.booked', { count: area.booked_users }), t('strategic.nearby.readiness.selected', { count: area.selected_users })].join(', ');
}

interface Props {
  area: NearbyArea;
  /** Absent for somebody who may only read the counts. */
  onUsers?: () => void;
}

/** Hosts, venues and users, each against what a ready zone needs. */
export default function ReadinessPillars({ area, onUsers }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
      {nearbyPillars(area).map(({ pillar, count, target }) => {
        const label = t(NEARBY_PILLAR_KEY[pillar]);
        return (
          <Stack key={pillar} spacing={0.5} sx={{ flex: 1, minWidth: 0 }} data-testid={`nearby-pillar-${pillar}`}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {label}
            </Typography>
            <Typography variant="h6" component="p">
              {t('strategic.nearby.readiness.ofTarget', { vars: { count, target } })}
            </Typography>
            <LinearProgress variant="determinate" value={Math.min((count / target) * 100, 100)} aria-label={label} color={count >= target ? 'success' : 'warning'} />
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {detailOf(t, area, pillar)}
            </Typography>
            {pillar === 'users' && onUsers ? (
              <DuncitButton size="small" startIcon={<GroupIcon />} onClick={onUsers} data-testid="nearby-view-users" sx={{ alignSelf: 'flex-start' }}>
                {t('strategic.nearby.readiness.viewUsers')}
              </DuncitButton>
            ) : null}
          </Stack>
        );
      })}
    </Stack>
  );
}
