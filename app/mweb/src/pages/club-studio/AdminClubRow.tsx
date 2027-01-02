import { Link as RouterLink } from 'react-router';
import { Avatar, Box, Stack, Typography } from '@mui/material';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import VerifiedRoundedIcon from '@mui/icons-material/VerifiedRounded';
import { DuncitButton } from '@duncit/buttons';
import { formatCount } from '@duncit/utils';
import FactLine from '../../components/club-admin/FactLine';
import type { AdminClubRow } from './queries';
import { useTranslation } from '../../i18n/useTranslation';
import { radii } from '@duncit/auth-tokens';

/**
 * One club the admin runs: cover, name (with the verified mark), category and
 * locality, its figures, and its doors — its pods, its hosts and its page.
 */
export default function AdminClubRowCard({ club }: Readonly<{ club: AdminClubRow }>) {
  const { t } = useTranslation();
  const where = [club.category, club.locality].filter(Boolean).join(' · ');
  const clubPath = `/clubs/${club.id}`;

  return (
    <Box data-testid={`admin-club-row-${club.id}`} sx={{ p: 2 }}>
      <Stack direction="row" spacing={1.5}>
        <Avatar
          variant="rounded"
          src={club.cover_image_url ?? undefined}
          alt={club.club_name}
          sx={{ width: 56, height: 56, borderRadius: `${radii.xs}px`, bgcolor: 'action.hover', color: 'secondary.main' }}
        >
          <GroupsRoundedIcon />
        </Avatar>
        <Stack spacing={0.35} sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <Typography noWrap sx={{ fontSize: '1rem', fontWeight: 600 }}>
              {club.club_name}
            </Typography>
            {club.is_verified && (
              <VerifiedRoundedIcon
                color="primary"
                sx={{ fontSize: 16 }}
                titleAccess={t('clubAdmin.clubs.verified')}
              />
            )}
          </Stack>
          {where && (
            <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
              {where}
            </Typography>
          )}
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1.25 }}>
            <FactLine value={formatCount(club.followers_count)} label={t('clubAdmin.clubs.followers')} />
            <FactLine value={formatCount(club.total_pods)} label={t('clubAdmin.clubs.pods')} />
            <FactLine value={formatCount(club.upcoming_pods)} label={t('clubAdmin.clubs.upcoming')} />
            <FactLine value={formatCount(club.matched_venues_count)} label={t('clubAdmin.clubs.venues')} />
          </Stack>
        </Stack>
      </Stack>
      <Stack direction="row" useFlexGap sx={{ mt: 1.5, gap: 1, flexWrap: 'wrap' }}>
        <DuncitButton
          data-testid={`admin-club-row-${club.id}-pods`}
          component={RouterLink}
          to={`${clubPath}/pods`}
          variant="contained"
          size="small"
          startIcon={<EventNoteRoundedIcon />}
          sx={{ flex: 1 }}
        >
          {t('mweb.clubStudio.openPods')}
        </DuncitButton>
        <DuncitButton
          data-testid={`admin-club-row-${club.id}-hosts`}
          component={RouterLink}
          to={`${clubPath}/hosts`}
          variant="outlined"
          size="small"
          startIcon={<PeopleAltRoundedIcon />}
          sx={{ flex: 1 }}
        >
          {t('clubAdmin.hosts.hostsAction')}
        </DuncitButton>
        <DuncitButton
          data-testid={`admin-club-row-${club.id}-edit`}
          component={RouterLink}
          to={`${clubPath}/edit`}
          variant="outlined"
          size="small"
          startIcon={<EditRoundedIcon />}
          sx={{ flex: 1 }}
        >
          {t('mweb.clubStudio.editClub')}
        </DuncitButton>
      </Stack>
    </Box>
  );
}
