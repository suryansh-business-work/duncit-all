import { Link as RouterLink } from 'react-router';
import { Avatar, Card, Chip, Stack, Typography } from '@mui/material';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import { DuncitButton } from '@duncit/buttons';
import { formatCount } from '@duncit/utils';
import StatStrip from '../../components/club-admin/StatStrip';
import type { AdminClubRow } from './queries';
import { useTranslation } from '../../i18n/useTranslation';
import { radii } from '@duncit/auth-tokens';

/**
 * One club the admin runs, as its own card: cover, name, category and locality,
 * whether it is verified, its figures, and its doors — its pods, then its page
 * and its hosts.
 */
export default function AdminClubRowCard({ club }: Readonly<{ club: AdminClubRow }>) {
  const { t } = useTranslation();
  const category = [club.super_category, club.category].filter(Boolean).join(' › ');
  const where = [category, club.locality].filter(Boolean).join(' · ');
  const clubPath = `/clubs/${club.id}`;

  return (
    <Card data-testid={`admin-club-row-${club.id}`} sx={{ p: 2 }}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1.5}>
          <Avatar
            variant="rounded"
            src={club.cover_image_url ?? undefined}
            alt={club.club_name}
            sx={{ width: 72, height: 72, borderRadius: `${radii.xs}px`, bgcolor: 'action.hover', color: 'secondary.main' }}
          >
            <GroupsRoundedIcon />
          </Avatar>
          <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0, alignItems: 'flex-start' }}>
            <Typography noWrap sx={{ maxWidth: '100%', fontSize: '1rem', fontWeight: 600 }}>
              {club.club_name}
            </Typography>
            {where && (
              <Typography variant="caption" noWrap sx={{ maxWidth: '100%', color: 'text.secondary' }}>
                {where}
              </Typography>
            )}
            <Chip
              data-testid={`admin-club-row-${club.id}-verified`}
              size="small"
              label={club.is_verified ? t('clubAdmin.clubs.verified') : t('clubAdmin.clubs.unverified')}
              sx={{ bgcolor: 'action.hover', color: club.is_verified ? 'success.main' : 'accent.main', fontWeight: 600 }}
            />
          </Stack>
        </Stack>
        <StatStrip
          stats={[
            { testId: `admin-club-row-${club.id}-followers`, label: t('clubAdmin.clubs.followers'), value: formatCount(club.followers_count) },
            { testId: `admin-club-row-${club.id}-total`, label: t('clubAdmin.clubs.pods'), value: formatCount(club.total_pods) },
            { testId: `admin-club-row-${club.id}-upcoming`, label: t('clubAdmin.clubs.upcoming'), value: formatCount(club.upcoming_pods) },
            { testId: `admin-club-row-${club.id}-venues`, label: t('clubAdmin.clubs.venues'), value: formatCount(club.matched_venues_count) },
          ]}
        />
        <DuncitButton
          data-testid={`admin-club-row-${club.id}-pods`}
          component={RouterLink}
          to={`${clubPath}/pods`}
          variant="contained"
          size="large"
          fullWidth
          startIcon={<EventNoteRoundedIcon />}
        >
          {t('mweb.clubStudio.openPods')}
        </DuncitButton>
        <Stack direction="row" spacing={1}>
          <DuncitButton
            data-testid={`admin-club-row-${club.id}-edit`}
            component={RouterLink}
            to={`${clubPath}/edit`}
            variant="outlined"
            startIcon={<EditRoundedIcon />}
            sx={{ flex: 1 }}
          >
            {t('mweb.clubStudio.editClub')}
          </DuncitButton>
          <DuncitButton
            data-testid={`admin-club-row-${club.id}-hosts`}
            component={RouterLink}
            to={`${clubPath}/hosts`}
            variant="outlined"
            startIcon={<PeopleAltRoundedIcon />}
            sx={{ flex: 1 }}
          >
            {t('clubAdmin.hosts.hostsAction')}
          </DuncitButton>
        </Stack>
      </Stack>
    </Card>
  );
}
