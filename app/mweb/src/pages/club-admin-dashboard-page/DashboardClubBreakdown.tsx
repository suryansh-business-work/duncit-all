import { Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import { clubAdminBreakdownFacts, type ClubAdminClubRow } from '@duncit/utils';
import GroupLabel from '../../components/GroupLabel';
import QuickActionList from '../../components/club-admin/QuickActionList';
import { useTranslation } from '../../i18n/useTranslation';

const SKELETON_KEYS = ['a', 'b', 'c'];

interface Props {
  clubs: ClubAdminClubRow[];
  currencySymbol: string;
  loading: boolean;
}

/** The per-club breakdown — every club the admin runs, one row each, in one
 * card; a row opens its pods. Native twin: ClubBreakdown. */
export default function DashboardClubBreakdown({ clubs, currencySymbol, loading }: Readonly<Props>) {
  const { t } = useTranslation();

  let body = (
    <Card>
      <CardContent>
        <Typography data-testid="dashboard-club-breakdown-empty" variant="body2" sx={{ color: 'text.secondary' }}>
          {t('clubAdmin.dashboard.noClubs')}
        </Typography>
      </CardContent>
    </Card>
  );
  if (loading) {
    body = (
      <Stack data-testid="dashboard-club-breakdown-loading" spacing={1}>
        {SKELETON_KEYS.map((key) => (
          <Skeleton key={key} variant="rounded" height={56} />
        ))}
      </Stack>
    );
  } else if (clubs.length > 0) {
    body = (
      <QuickActionList
        testId="dashboard-club-breakdown-list"
        actions={clubs.map((club) => ({
          key: club.club_id,
          testId: `dashboard-club-breakdown-row-${club.club_id}`,
          icon: <GroupsRoundedIcon fontSize="small" />,
          label: club.club_name,
          caption: clubAdminBreakdownFacts(club, currencySymbol, t),
          to: `/clubs/${club.club_id}/pods`,
        }))}
      />
    );
  }

  return (
    <Stack data-testid="dashboard-club-breakdown" spacing={1.5}>
      <GroupLabel testId="dashboard-club-breakdown-header" title={t('clubAdmin.dashboard.perClubBreakdown')} />
      {body}
    </Stack>
  );
}
