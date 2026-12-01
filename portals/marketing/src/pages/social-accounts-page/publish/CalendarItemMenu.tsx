import { useId, useState, type ReactNode } from 'react';
import { ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import DraftsOutlinedIcon from '@mui/icons-material/DraftsOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import LabelOutlinedIcon from '@mui/icons-material/LabelOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SocialCalendarItem } from '../publish.queries';
import { isBusy, isMovable, isPlanned, isWaiting, type Planner } from '../planner/planner';
import { canEditPost } from './post-status';

interface Props {
  item: SocialCalendarItem;
  /** The entry's own accessible name, so the menu says which post it acts on. */
  entryLabel: string;
  planner: Planner;
}

interface Choice {
  key: string;
  label: string;
  icon: ReactNode;
  run: () => unknown;
  offered: boolean;
  danger?: boolean;
}

/**
 * What can be done with a post, as a menu beside its calendar entry, never
 * inside it, so the entry and the menu stay two buttons. Each choice is offered
 * only while the post can take it, and nothing at all while it is going out.
 * The menu closes first, so focus is back on its button before the composer or
 * a dialog takes it, and returns there afterwards.
 */
export default function CalendarItemMenu({ item, entryLabel, planner }: Readonly<Props>) {
  const { t } = useTranslation();
  const menuId = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  if (isBusy(item)) return null;

  const planned = isPlanned(item);
  const choices: Choice[] = [
    { key: 'edit', label: t('shell.common.edit'), icon: <EditOutlinedIcon fontSize="small" />, run: () => planner.edit(item), offered: planned && canEditPost(item.status) },
    { key: 'duplicate', label: t('marketing.planner.duplicate'), icon: <ContentCopyIcon fontSize="small" />, run: () => planner.duplicate(item), offered: planned },
    { key: 'time', label: t('marketing.planner.reschedule'), icon: <EventRepeatIcon fontSize="small" />, run: () => planner.reschedule([item]), offered: isMovable(item) },
    { key: 'drafts', label: t('marketing.planner.toDrafts'), icon: <DraftsOutlinedIcon fontSize="small" />, run: () => planner.toDrafts([item]), offered: isWaiting(item) },
    { key: 'labels', label: t('marketing.planner.labels'), icon: <LabelOutlinedIcon fontSize="small" />, run: () => planner.label([item]), offered: planned },
    { key: 'quality', label: t('marketing.planner.quality'), icon: <AutoAwesomeIcon fontSize="small" />, run: () => planner.showQuality(item), offered: true },
    {
      key: 'delete',
      label: planned ? t('shell.common.delete') : t('marketing.planner.deleteFromNetwork'),
      icon: <DeleteOutlineIcon fontSize="small" />,
      run: () => planner.remove([item]),
      offered: true,
      danger: true,
    },
  ];

  const pick = (choice: Choice) => {
    setAnchor(null);
    choice.run();
  };

  return (
    <>
      <DuncitIconButton
        size="small"
        aria-label={t('marketing.social.calendarItemActions', { vars: { post: entryLabel } })}
        aria-haspopup="menu"
        aria-controls={anchor ? menuId : undefined}
        aria-expanded={anchor ? 'true' : undefined}
        onClick={(event) => setAnchor(event.currentTarget)}
        data-testid={`social-calendar-actions-${item.id}`}
        sx={{ p: 0.25, flexShrink: 0 }}
      >
        <MoreVertIcon fontSize="small" />
      </DuncitIconButton>
      <Menu id={menuId} anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        {choices
          .filter((choice) => choice.offered)
          .map((choice) => (
            <MenuItem key={choice.key} onClick={() => pick(choice)} sx={choice.danger ? { color: 'error.main' } : undefined}>
              <ListItemIcon sx={choice.danger ? { color: 'inherit' } : undefined}>{choice.icon}</ListItemIcon>
              <ListItemText>{choice.label}</ListItemText>
            </MenuItem>
          ))}
      </Menu>
    </>
  );
}
