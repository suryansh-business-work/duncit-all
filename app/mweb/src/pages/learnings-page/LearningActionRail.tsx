import { useRef, useState, type ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutlined';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import ShareIcon from '@mui/icons-material/Share';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import type { TutorialMenuAction, TutorialOptionFlags } from '@duncit/utils';
import ExploreActionButton from '../explore-page/ExploreActionButton';
import { useTranslation } from '../../i18n/useTranslation';
import { glass } from './glass';
import LearningMenu from './LearningMenu';
import type { LearningCard } from './queries';

interface Props {
  card: LearningCard;
  options: TutorialOptionFlags;
  soundOn: boolean;
  onToggleSound: () => void;
  onLike: (card: LearningCard) => void;
  onComments: (card: LearningCard) => void;
  onShare: (card: LearningCard) => void;
  onMenuAction: (action: TutorialMenuAction, card: LearningCard) => void;
}

interface RailAction {
  key: string;
  icon: ReactNode;
  label: string;
  ariaLabel: string;
  count?: number;
  active?: boolean;
  onClick: () => void;
}

/** A count under its icon, inside the disc, so it reads over a light video too. */
function Counted({ icon, count }: Readonly<{ icon: ReactNode; count: number }>) {
  return (
    <Stack component="span" sx={{ alignItems: 'center', '& svg': { fontSize: 20 } }}>
      {icon}
      <Typography component="span" sx={{ fontSize: '0.6875rem', fontWeight: 700, lineHeight: 1.1 }}>
        {count}
      </Typography>
    </Stack>
  );
}

/** The disc as dark as the panels beside it; a liked video keeps its own colour. */
const DISC_SX = (theme: Theme) => ({ '& .MuiIconButton-root': glass(theme) });

/** The right-hand column on a video: like, comments, share, sound and the three-dot menu. Native twin: TutorialActionRail. */
export default function LearningActionRail({ card, options, soundOn, onToggleSound, onLike, onComments, onShare, onMenuAction }: Readonly<Props>) {
  const { t } = useTranslation();
  const more = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const likeLabel = card.liked_by_me ? t('mweb.tutorials.unlike') : t('mweb.tutorials.like');
  const soundLabel = soundOn ? t('mweb.tutorials.mute') : t('mweb.tutorials.unmute');
  const actions: RailAction[] = [
    {
      key: 'like',
      icon: card.liked_by_me ? <FavoriteIcon /> : <FavoriteBorderIcon />,
      label: likeLabel,
      ariaLabel: `${likeLabel}, ${t('mweb.tutorials.likesA11y', { vars: { count: card.like_count } })}`,
      count: card.like_count,
      active: card.liked_by_me,
      onClick: () => onLike(card),
    },
  ];
  if (options.allow_comments) {
    actions.push({
      key: 'comments',
      icon: <ChatBubbleOutlineIcon />,
      label: t('mweb.tutorials.comment'),
      ariaLabel: t('mweb.tutorials.commentsA11y', { vars: { count: card.comment_count } }),
      count: card.comment_count,
      onClick: () => onComments(card),
    });
  }
  if (options.allow_share) {
    actions.push({
      key: 'share',
      icon: <ShareIcon />,
      label: t('mweb.tutorials.share'),
      ariaLabel: t('mweb.tutorials.share'),
      onClick: () => onShare(card),
    });
  }
  actions.push({
    key: 'sound',
    icon: soundOn ? <VolumeUpIcon /> : <VolumeOffIcon />,
    label: soundLabel,
    ariaLabel: soundLabel,
    onClick: onToggleSound,
  });

  return (
    <Stack spacing={1.25} data-testid={`learning-rail-${card.id}`} sx={{ alignItems: 'center', flexShrink: 0 }}>
      {actions.map((action) => (
        <Box key={action.key} sx={action.active ? undefined : DISC_SX}>
          <ExploreActionButton
            testId={`learning-${action.key}-${card.id}`}
            icon={action.count === undefined ? action.icon : <Counted icon={action.icon} count={action.count} />}
            label={action.label}
            ariaLabel={action.ariaLabel}
            active={action.active}
            onClick={action.onClick}
          />
        </Box>
      ))}
      <Box ref={more} sx={DISC_SX}>
        <ExploreActionButton
          testId={`learning-more-${card.id}`}
          icon={<MoreVertIcon />}
          label={t('mweb.tutorials.menuLabel')}
          ariaLabel={t('mweb.tutorials.menuLabel')}
          onClick={() => setAnchor(more.current)}
        />
      </Box>
      <LearningMenu card={card} options={options} anchor={anchor} onClose={() => setAnchor(null)} onAction={onMenuAction} />
    </Stack>
  );
}
