import type { ReactNode } from 'react';
import { ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import FlagIcon from '@mui/icons-material/OutlinedFlag';
import InsightsIcon from '@mui/icons-material/Insights';
import ThumbDownIcon from '@mui/icons-material/ThumbDown';
import ThumbDownOffIcon from '@mui/icons-material/ThumbDownOffAlt';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import ThumbUpOffIcon from '@mui/icons-material/ThumbUpOffAlt';
import { tutorialMenu, type TutorialMenuAction, type TutorialMenuItem, type TutorialOptionFlags } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { LearningCard } from './queries';

interface Props {
  card: LearningCard;
  options: TutorialOptionFlags;
  anchor: HTMLElement | null;
  onClose: () => void;
  onAction: (action: TutorialMenuAction, card: LearningCard) => void;
}

function iconOf({ action, active }: TutorialMenuItem): ReactNode {
  const icons: Record<TutorialMenuAction, ReactNode> = {
    save: active ? <BookmarkIcon fontSize="small" /> : <BookmarkBorderIcon fontSize="small" />,
    watched: <CheckCircleIcon fontSize="small" />,
    helpful: active ? <ThumbUpIcon fontSize="small" /> : <ThumbUpOffIcon fontSize="small" />,
    notHelpful: active ? <ThumbDownIcon fontSize="small" /> : <ThumbDownOffIcon fontSize="small" />,
    insights: <InsightsIcon fontSize="small" />,
    download: <DownloadIcon fontSize="small" />,
    report: <FlagIcon fontSize="small" />,
  };
  return icons[action];
}

/** The answers that stay chosen are checkboxes to a screen reader; the rest are plain commands. */
const TOGGLES = new Set<TutorialMenuAction>(['save', 'helpful', 'notHelpful']);

/** The three-dot menu on a video. Native twin: TutorialMenuSheet. */
export default function LearningMenu({ card, options, anchor, onClose, onAction }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Menu
      anchorEl={anchor}
      open={Boolean(anchor)}
      onClose={onClose}
      anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
      transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      slotProps={{ list: { 'aria-label': t('mweb.tutorials.menuLabel') } }}
      data-testid={`learning-menu-${card.id}`}
    >
      {tutorialMenu(card, options).map((item) => {
        const toggle = TOGGLES.has(item.action);
        return (
          <MenuItem
            key={item.action}
            role={toggle ? 'menuitemcheckbox' : 'menuitem'}
            aria-checked={toggle ? item.active : undefined}
            disabled={item.disabled}
            selected={item.active}
            data-testid={`learning-menu-${item.action}`}
            onClick={() => {
              onClose();
              onAction(item.action, card);
            }}
          >
            <ListItemIcon>{iconOf(item)}</ListItemIcon>
            <ListItemText>{t(item.labelKey)}</ListItemText>
          </MenuItem>
        );
      })}
    </Menu>
  );
}
