import { List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';

export type ConnectionMenuKey = 'edit' | 'recheck' | 'delete';

interface Props {
  /** The connection's own name. */
  title: string;
  /** A brand uses it: Delete is off and the sheet says why. */
  inUse: boolean;
  onPick: (key: ConnectionMenuKey) => void;
  onClose: () => void;
  /** `<id>-actions-sheet`, `<id>-action-<key>` and `<id>-delete-hint`. */
  testId: string;
}

const ITEMS = [
  { key: 'edit', label: 'partners.integrations.edit', Icon: EditRoundedIcon },
  { key: 'recheck', label: 'partners.brandWizard.integration.recheck', Icon: SyncRoundedIcon },
  { key: 'delete', label: 'partners.integrations.delete', Icon: DeleteOutlineRoundedIcon },
] as const;

/** A saved connection's three-dot menu, as a sheet. Native twin: DeskActionsSheet. */
export default function ConnectionActionsSheet({ title, inUse, onPick, onClose, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ResponsiveDialog open onClose={onClose} title={title} maxWidth="xs" testId={`${testId}-actions-sheet`}>
      <List disablePadding>
        {ITEMS.map(({ key, label, Icon }) => {
          const off = key === 'delete' && inUse;
          return (
            <ListItemButton
              key={key}
              disabled={off}
              onClick={() => onPick(key)}
              aria-describedby={off ? `${testId}-delete-hint` : undefined}
              data-testid={`${testId}-action-${key}`}
              sx={{ px: 0, color: key === 'delete' ? 'error.main' : undefined }}
            >
              <ListItemIcon sx={{ color: key === 'delete' ? 'error.main' : 'primary.main' }}>
                <Icon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary={t(label)} />
            </ListItemButton>
          );
        })}
      </List>
      {inUse && (
        <Typography id={`${testId}-delete-hint`} variant="body2" sx={{ color: 'text.secondary', py: 1 }} data-testid={`${testId}-delete-hint`}>
          {t('partners.integrations.deleteInUse')}
        </Typography>
      )}
    </ResponsiveDialog>
  );
}
