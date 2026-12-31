import { useState } from 'react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { ScrollRail } from '@duncit/ui';
import { coverImageUrl } from '@duncit/utils';
import { useNavigate } from 'react-router';
import MomentTile from '../moments/MomentTile';
import MomentLightbox from '../moments/MomentLightbox';
import { AIRY } from '../ui-standard';
import CategoryBreadcrumb from '../CategoryBreadcrumb';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  club: any;
  /** The club's Super › Category › Sub category names (root-first). */
  categoryCrumbs?: readonly string[];
}

/** The club on the pod page: its cover with its name over it, which opens the
 * club, its category, what it is about and its moments. Native twin:
 * PodClubCard. */
export default function PodClubSection({ club, categoryCrumbs = [] }: Readonly<Props>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [lightbox, setLightbox] = useState<number | null>(null);
  if (!club) {
    return (
      <Typography data-testid="pod-club-unavailable" variant="body2" sx={{
        color: "text.secondary"
      }}>
        {t('mweb.podDetails.clubUnavailable')}
      </Typography>
    );
  }

  const cover = coverImageUrl(club.club_feature_images_and_videos);
  const moments: any[] = club.club_moments ?? [];

  return (
    <Stack data-testid="pod-club-section" spacing={1.5}>
      <ButtonBase
        data-testid="pod-view-club"
        onClick={() => club.club_id && navigate(`/club/${club.club_id}`)}
        sx={{
          position: 'relative',
          width: '100%',
          height: 144,
          p: 2,
          alignItems: 'flex-end',
          justifyContent: 'flex-start',
          textAlign: 'left',
          borderRadius: AIRY.radius,
          overflow: 'hidden',
          color: 'common.white',
          bgcolor: 'primary.main',
        }}
      >
        {cover && (
          <Box
            component="img"
            src={cover}
            alt=""
            loading="lazy"
            sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
        <Box
          aria-hidden
          sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, transparent, rgba(0,0,0,.8))' }}
        />
        <Box component="span" sx={{ position: 'relative', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <Typography component="span" noWrap data-testid="pod-club-name" sx={{ fontSize: 16, fontWeight: 600, lineHeight: '24px' }}>
            {club.club_name}
          </Typography>
          <Typography component="span" sx={{ fontSize: 13, lineHeight: '16px' }}>
            {t('mweb.podDetails.viewClub')}
          </Typography>
        </Box>
      </ButtonBase>
      <CategoryBreadcrumb crumbs={categoryCrumbs} />
      {club.club_description && (
        <Typography
          sx={{
            fontSize: 14,
            lineHeight: '20px',
            color: 'text.secondary',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {club.club_description}
        </Typography>
      )}
      {moments.length > 0 && (
        <ScrollRail testId="pod-club-moments" gap={1}>
          {moments.slice(0, 12).map((m: any, i: number) => (
            <Box key={m.url} data-testid={`pod-club-moment-${m.url}`} sx={{ width: 96, height: 96, flex: '0 0 auto' }}>
              <MomentTile
                url={m.url}
                type={m.type}
                size={96}
                index={i}
                total={moments.length}
                onClick={() => setLightbox(i)}
              />
            </Box>
          ))}
        </ScrollRail>
      )}
      <MomentLightbox
        moments={moments}
        index={lightbox}
        onClose={() => setLightbox(null)}
        onIndexChange={setLightbox}
      />
    </Stack>
  );
}
