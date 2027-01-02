import { useState } from 'react';
import { MEDIA_SCRIM } from '@duncit/utils';
import { useNavigate } from 'react-router';
import { Box, Chip, Stack, Typography } from '@mui/material';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import VerifiedIcon from '@mui/icons-material/Verified';
import { usePricing } from '../../hooks/usePricing';
import { podPriceLabel } from '../../utils/podPrice';
import { formatDateTime } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import { mediaScrimSx } from '../../theme/mediaScrim';
import { AIRY } from '../../components/ui-standard/layout';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface Props {
  pod: any;
  club: any;
  location: any;
}

const CAPTION_COLLAPSE_AT = 90;

const CHIP_SX = {
  height: 28,
  bgcolor: MEDIA_SCRIM.chip,
  color: 'common.white',
  fontWeight: 600,
  backdropFilter: 'blur(8px)',
  '& .MuiChip-icon': { color: 'common.white', fontSize: 15 },
};

const CAPTION_CLAMPED_SX = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as const;

/** The reel caption. A long one is a disclosure: keyboard-operable and says whether it is open. */
function ExploreCaption({ description }: Readonly<{ description: string }>) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const collapsible = description.length > CAPTION_COLLAPSE_AT;
  const text = (
    <Typography data-testid="explore-caption" variant="body2" sx={collapsible && !expanded ? CAPTION_CLAMPED_SX : undefined}>
      {description}
    </Typography>
  );
  if (!collapsible) {
    return <Box data-testid="explore-caption-wrap" sx={{ cursor: 'default' }}>{text}</Box>;
  }
  const toggle = () => setExpanded((v) => !v);
  return (
    <Box
      data-testid="explore-caption-wrap"
      role="button"
      tabIndex={0}
      aria-expanded={expanded}
      onClick={toggle}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          toggle();
        }
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      sx={{ cursor: 'pointer' }}
    >
      {text}
      <Typography data-testid="explore-caption-toggle" component="span" variant="caption" sx={{ fontWeight: 600 }}>
        {expanded ? t('mweb.explore.showLess') : t('mweb.explore.more')}
      </Typography>
    </Box>
  );
}

export default function ExplorePodOverlay({ pod, club, location }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { format } = usePricing();
  const description: string = pod.pod_description ?? '';

  return (
    <Stack
      sx={[{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        pl: AIRY.gutter,
        pr: 10,
        // Down to the screen's foot, so the scrim also grounds the join bar.
        pb: 'calc(var(--duncit-bottom-nav-overlay-offset, 88px) + 106px)',
        ...mediaScrimSx('bottom'),
        // A tap beside the words is still the reel's.
        pointerEvents: 'none',
        '& > *': { pointerEvents: 'auto' },
      }, RISE_CHILDREN_SX]}
      spacing={1}
    >
      {club && (
        <Stack
          data-testid="explore-club-link"
          direction="row"
          spacing={1}
          role="button"
          tabIndex={0}
          aria-label={`Open ${club.club_name} club`}
          onClick={() => club.club_id && navigate(`/club/${club.club_id}`)}
          onDoubleClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && club.club_id) navigate(`/club/${club.club_id}`);
          }}
          sx={{
            alignItems: "center",
            cursor: 'pointer'
          }}>
          <Box sx={{ width: 26, height: 26, borderRadius: '50%', bgcolor: MEDIA_SCRIM.chip, display: 'grid', placeItems: 'center' }}>
            <GroupsRoundedIcon sx={{ fontSize: 15 }} />
          </Box>
          <Typography variant="subtitle2" noWrap sx={{
            fontWeight: 600
          }}>
            {club.club_name}
          </Typography>
          {club.is_verified && (
            <VerifiedIcon data-testid="explore-club-verified" sx={{ fontSize: 16, flex: '0 0 auto' }} titleAccess={t('mweb.explore.verifiedClub')} />
          )}
        </Stack>
      )}
      <Typography
        data-testid="explore-pod-title"
        sx={{ fontSize: '1.375rem', fontWeight: 600, lineHeight: 1.15 }}>
        {pod.pod_title}
      </Typography>
      {description && <ExploreCaption description={description} />}
      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{
          alignItems: "center",
          flexWrap: "wrap"
        }}>
        <Chip data-testid="explore-price-chip" label={podPriceLabel(pod, format, t)} sx={CHIP_SX} />
        {pod.pod_date_time && (
          <Chip data-testid="explore-date-chip" icon={<EventRoundedIcon />} label={formatDateTime(pod.pod_date_time)} sx={CHIP_SX} />
        )}
      </Stack>
    </Stack>
  );
}
