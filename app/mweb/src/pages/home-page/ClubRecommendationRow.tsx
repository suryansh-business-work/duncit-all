import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Avatar, Box, ButtonBase, Stack, Typography } from '@mui/material';
import VerifiedIcon from '@mui/icons-material/Verified';
import { DuncitButton } from '@duncit/buttons';
import { preferMatching } from '@duncit/utils';
import { useFollowedClubs } from '../../hooks/useFollowedClubs';
import { useTranslation } from '../../i18n/useTranslation';
import { clubImageUrl, clubMetaText } from '../../utils/clubMeta';
import { clubUrl } from '../../utils/seoUrls';
import HomeSection from './HomeSection';

/**
 * Random club recommendation (mock: "The Smashers United · Join Club"). One
 * club is picked at random per visit — preferring clubs the viewer doesn't
 * follow yet, on their sign-up interests — and Join follows it in place. The
 * row itself opens the club.
 */
export default function ClubRecommendationRow({ clubs }: Readonly<{ clubs: any[] }>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { isFollowing, follow, loading } = useFollowedClubs();

  // Stable per mount: the id is rolled once and re-resolved on refetches, so a
  // background refresh never swaps the recommendation mid-view.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const club = useMemo(() => {
    const byId = pickedId ? clubs.find((c: any) => c.id === pickedId) : null;
    if (byId) return byId;
    if (clubs.length === 0) return null;
    const fresh = clubs.filter((c: any) => !isFollowing(c.id));
    const pool = fresh.length > 0 ? fresh : clubs;
    const picks = preferMatching<any>(pool);
    const next = picks[Math.floor(Math.random() * picks.length)];
    setPickedId(next.id);
    return next;
    // isFollowing is deliberately absent: a follow must not re-roll the pick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubs, pickedId]);

  if (!club) return null;

  const image = clubImageUrl(club);
  const meta = clubMetaText(club, t);
  const joined = isFollowing(club.id);

  return (
    <HomeSection testId="club-recommendation" title={t('mweb.home.clubYouMayLike')}>
      {/* The club link and Join sit side by side: a button nested in a
          clickable card is unreachable from the keyboard (2.1.1 / 4.1.2). */}
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <ButtonBase
          data-testid="club-recommendation-open"
          onClick={() => navigate(clubUrl(club.club_id ?? club.id))}
          sx={{ flex: 1, minWidth: 0, gap: 2, justifyContent: 'flex-start', textAlign: 'left', borderRadius: '12px' }}
        >
          <Avatar src={image} alt="" sx={{ width: 56, height: 56, bgcolor: 'action.hover', color: 'text.primary' }}>
            {club.club_name?.[0]?.toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }}>
              <Typography noWrap sx={{ fontSize: 16, fontWeight: 600, lineHeight: '24px' }}>
                {club.club_name}
              </Typography>
              {club.is_verified && (
                <VerifiedIcon titleAccess={t('mweb.explore.verifiedClub')} sx={{ fontSize: 16, color: 'secondary.main', flex: '0 0 auto' }} />
              )}
            </Stack>
            {meta && (
              <Typography noWrap sx={{ fontSize: 13, lineHeight: '20px', color: 'text.secondary' }}>
                {meta}
              </Typography>
            )}
          </Box>
        </ButtonBase>
        <DuncitButton
          data-testid="club-recommendation-join"
          variant="text"
          disabled={joined || loading}
          onClick={(event) => {
            event.stopPropagation();
            follow(club.id).catch(() => undefined);
          }}
          sx={{ flex: '0 0 auto', height: 40, px: 2, bgcolor: 'action.hover', color: 'accent.main' }}
        >
          {joined ? t('mweb.home.joinedClub') : t('mweb.home.joinClub')}
        </DuncitButton>
      </Stack>
    </HomeSection>
  );
}
