import GroupsIcon from '@mui/icons-material/GroupsRounded';
import PlaceIcon from '@mui/icons-material/PlaceRounded';
import { Box, Stack, Typography } from '@mui/material';
import PodMetaRow from '../../components/pod-details/PodMetaRow';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import ClubPeople from './ClubPeople';

interface Props {
  locality?: string | null;
  venueCount: number;
  memberIds: string[];
  friendIds: string[];
}

const DIVIDER = <Box sx={{ borderTop: '1px dashed', borderColor: 'divider' }} />;

/** Where the club meets and who is in it, on one card. Native twin: ClubInfoCard. */
export default function ClubInfoCard({ locality, venueCount, memberIds, friendIds }: Readonly<Props>) {
  const { t } = useTranslation();
  const hasPlace = !!locality || venueCount > 0;
  if (!hasPlace && memberIds.length === 0) return null;
  return (
    <Stack data-testid="club-info-card" spacing={2} divider={DIVIDER} sx={{ ...SURFACE_SX, p: 2 }}>
      {hasPlace && (
        <PodMetaRow icon={<PlaceIcon />} testId="club-info-place">
          {locality && (
            <Typography data-testid="club-summary-header-locality" sx={{ fontWeight: 700 }}>
              {locality}
            </Typography>
          )}
          {venueCount > 0 && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('mweb.clubDetails.meetsAt', { count: venueCount })}
            </Typography>
          )}
        </PodMetaRow>
      )}
      {memberIds.length > 0 && (
        <PodMetaRow icon={<GroupsIcon />} testId="club-info-people">
          <ClubPeople memberIds={memberIds} friendIds={friendIds} />
        </PodMetaRow>
      )}
    </Stack>
  );
}
