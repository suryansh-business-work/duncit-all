import { ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import InsightsIcon from '@mui/icons-material/Insights';
import { notify, useConfirm } from '@duncit/dialogs';
import { copyToClipboard } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { SocialMessage } from '../../inbox-page/dm.queries';

export interface MenuAnchor {
  top: number;
  left: number;
}

/** What the network and this person's role allow, and the work itself. */
export interface MessageMenuActions {
  /** The network lets a sent message be edited; none does today. */
  canEdit: boolean;
  /** The network lets a sent message be deleted at all. */
  canDelete: boolean;
  /** This person may delete one (a manager). */
  mayDelete: boolean;
  onInsights: (message: SocialMessage) => void;
  onDelete: (message: SocialMessage) => Promise<unknown>;
}

interface Props {
  message: SocialMessage;
  anchor: MenuAnchor;
  actions: MessageMenuActions;
  onClose: () => void;
}

type Translate = ReturnType<typeof useTranslation>['t'];

/** Why Delete is off, or undefined when it is on. */
function deleteReason(message: SocialMessage, actions: MessageMenuActions, t: Translate): string | undefined {
  if (!actions.canDelete) return t('marketing.chats.deleteNotSupported');
  if (!message.can_delete) return t('marketing.chats.deleteNotThis');
  return actions.mayDelete ? undefined : t('marketing.chats.deleteManagers');
}

/** A message's right-click menu: copy it, read who opened its links, edit or delete it where the network allows. */
export default function MessageMenu({ message, anchor, actions, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const cannotDelete = deleteReason(message, actions, t);
  const copy = async () => {
    onClose();
    const ok = await copyToClipboard(message.text);
    notify(ok ? t('marketing.chats.copied') : t('marketing.chats.copyFailed'), ok ? 'success' : 'error');
  };
  const insights = () => {
    onClose();
    actions.onInsights(message);
  };
  const remove = async () => {
    onClose();
    const sure = await confirm({ title: t('marketing.chats.deleteTitle'), message: t('marketing.chats.deleteMessage'), confirmLabel: t('shell.common.delete'), destructive: true });
    if (sure) await actions.onDelete(message);
  };
  return (
    <Menu open onClose={onClose} anchorReference="anchorPosition" anchorPosition={anchor} data-testid="chat-menu">
      <MenuItem onClick={copy} disabled={!message.text}>
        <ListItemIcon>
          <ContentCopyIcon fontSize="small" />
        </ListItemIcon>
        <ListItemText primary={t('marketing.chats.copyText')} />
      </MenuItem>
      {message.links.length > 0 && (
        <MenuItem onClick={insights}>
          <ListItemIcon>
            <InsightsIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary={t('marketing.chats.linkInsights')} />
        </MenuItem>
      )}
      {message.direction === 'OUT' && !actions.canEdit && (
        <MenuItem disabled>
          <ListItemIcon>
            <EditIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary={t('shell.common.edit')} secondary={t('marketing.chats.editNotSupported')} />
        </MenuItem>
      )}
      {message.direction === 'OUT' && (
        <MenuItem onClick={remove} disabled={cannotDelete !== undefined}>
          <ListItemIcon>
            <DeleteIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary={t('shell.common.delete')} secondary={cannotDelete} />
        </MenuItem>
      )}
    </Menu>
  );
}
