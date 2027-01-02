import { Box, Card, CardActionArea, CardMedia, Stack, Typography } from '@mui/material';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import VerifiedIcon from '@mui/icons-material/Verified';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { isVideoMedia, POD_COVER_RATIO, videoSourceUrl } from '@duncit/utils';
import CategoryPill from '../../components/CategoryPill';
import { useTranslation } from '../../i18n/useTranslation';
import type { CardPod } from '../../utils/cardTypes';
import { clubMetaText } from '../../utils/clubMeta';
import ClubPodRow from '../home-page/ClubPodRow';

interface ClubListCardProps {
  club: any;
  /** The club's live pods. */
  podCount: number;
  /** Its soonest pod still to come, named at the foot of the card. */
  nextPod?: CardPod;
  category?: { name: string; icon?: string | null };
  onOpen: () => void;
  onOpenPod: (pod: CardPod) => void;
}

const COVER_SX = { width: '100%', aspectRatio: String(POD_COVER_RATIO) } as const;

/** A club on the Clubs list: its cover edge to edge with the category on it,
 * the name, where and how many, and its next pod. Native twin: home/ClubCard. */
export default function ClubListCard({
  club,
  podCount,
  nextPod,
  category,
  onOpen,
  onOpenPod,
}: Readonly<ClubListCardProps>) {
  const { t } = useTranslation();
  const cover = club.club_feature_images_and_videos?.[0];
  const coverIsVideo = isVideoMedia(cover);
  const coverMediaProps = coverIsVideo
    ? { autoPlay: true, muted: true, loop: true, playsInline: true }
    : { alt: '' };
  const meta = clubMetaText(club, t);
  const count = t('mweb.clubsPage.podCount', { count: podCount });
  const verified = club.is_verified ? t('mweb.explore.verifiedClub') : '';

  return (
    <Card data-testid={`club-card-${club.id}`} sx={{ p: 0, border: 0, overflow: 'hidden', borderRadius: `${radii.xs}px` }}>
      <CardActionArea
        data-testid={`club-card-${club.id}-open`}
        aria-label={[club.club_name, verified, meta].filter(Boolean).join(', ')}
        onClick={onOpen}
      >
        <Box sx={{ position: 'relative' }}>
          {cover?.url ? (
            <CardMedia
              component={coverIsVideo ? 'video' : 'img'}
              src={coverIsVideo ? videoSourceUrl(cover.url) : cover.url}
              sx={{ ...COVER_SX, objectFit: 'cover' }}
              {...coverMediaProps}
            />
          ) : (
            <Box sx={{ ...COVER_SX, bgcolor: 'action.hover', color: 'secondary.main', display: 'grid', placeItems: 'center' }}>
              <GroupsRoundedIcon sx={{ fontSize: 40 }} />
            </Box>
          )}
          {category && <CategoryPill label={category.name} icon={category.icon} />}
        </Box>
        <Stack spacing={0.5} sx={{ p: 2 }}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Typography noWrap sx={{ fontSize: '1.125rem', fontWeight: 700, lineHeight: '26px' }}>
              {club.club_name}
            </Typography>
            {club.is_verified && (
              <VerifiedIcon titleAccess={verified} sx={{ fontSize: 16, color: 'accent.main', flex: '0 0 auto' }} />
            )}
          </Stack>
          {meta && (
            <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>
              {meta}
            </Typography>
          )}
          {club.club_description && (
            <Typography
              variant="body2"
              sx={{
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
          {!nextPod && (
            <Typography sx={{ fontSize: 13, fontWeight: 600, color: 'accent.main' }}>{count}</Typography>
          )}
        </Stack>
      </CardActionArea>
      {nextPod && (
        <Stack direction="row" sx={{ borderTop: 1, borderColor: 'divider', py: 0.5 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <ClubPodRow pod={nextPod} hideThumb onOpen={() => onOpenPod(nextPod)} />
          </Box>
          <DuncitButton
            data-testid={`club-card-${club.id}-pods`}
            variant="text"
            aria-label={`${club.club_name}, ${count}`}
            onClick={onOpen}
            sx={{ px: 2, flex: '0 0 auto', color: 'accent.main', fontSize: 13 }}
          >
            {count}
          </DuncitButton>
        </Stack>
      )}
    </Card>
  );
}
