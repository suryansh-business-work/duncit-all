import { useId, useState } from 'react';
import { ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SocialCalendarItem } from '../publish.queries';
import type { CalendarItemActions } from './useCalendarItemActions';
import { canDeletePost, canEditPost } from './post-status';

interface Props {
  item: SocialCalendarItem;
  /** The entry's own accessible name, so the menu says which post it acts on. */
  entryLabel: string;
  actions: CalendarItemActions;
}

/**
 * Edit and Delete for a post written in Duncit, as a menu beside its calendar
 * entry — never inside it, so the entry and the menu stay two buttons. Edit is
 * offered only while the post can still change; nothing at all while it is
 * going out. The menu closes first, so focus is back on its button before the
 * composer or the confirm dialog takes it — and returns there afterwards.
 */
export default function CalendarItemMenu({ item, entryLabel, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const menuId = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const editable = canEditPost(item.status);
  const deletable = canDeletePost(item.status);
  if (!editable && !deletable) return null;

  const pick = (run: (picked: SocialCalendarItem) => Promise<unknown>) => async () => {
    setAnchor(null);
    await run(item);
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
        {editable && (
          <MenuItem onClick={pick(actions.edit)}>
            <ListItemIcon>
              <EditOutlinedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('shell.common.edit')}</ListItemText>
          </MenuItem>
        )}
        {deletable && (
          <MenuItem onClick={pick(actions.remove)} sx={{ color: 'error.main' }}>
            <ListItemIcon sx={{ color: 'inherit' }}>
              <DeleteOutlineIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('shell.common.delete')}</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </>
  );
}
