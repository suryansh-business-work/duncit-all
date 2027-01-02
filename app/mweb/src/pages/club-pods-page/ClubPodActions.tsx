import { useState, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EditIcon from '@mui/icons-material/Edit';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { DuncitIconButton } from '@duncit/buttons';
import { canOpenPodAttendance, changeRequestMenuKey, podRowStatus, podRowStatusLabel } from '@duncit/utils';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import type { ClubAdminPodRow } from './types';
import { useTranslation } from '../../i18n/useTranslation';

interface Action {
  key: string;
  title: string;
  icon: ReactNode;
  destructive?: boolean;
  /** A link when the action is a page; a handler when it opens a dialog. */
  to?: string;
  onClick?: () => void;
}

const ROW_SX = { minHeight: 52, px: 0.5, gap: 1.5 } as const;

/** One action line in the sheet — a router link for a page, a button for a dialog. */
function ActionLine({ action, testId, onPick }: Readonly<{ action: Action; testId: string; onPick: () => void }>) {
  const body = (
    <>
      <ListItemIcon sx={{ minWidth: 0, color: action.destructive ? 'error.main' : 'primary.main' }}>
        {action.icon}
      </ListItemIcon>
      <ListItemText
        primary={action.title}
        slotProps={{ primary: { sx: { fontWeight: 600, color: action.destructive ? 'error.main' : 'text.primary' } } }}
      />
    </>
  );
  if (action.to) {
    return (
      <ListItemButton data-testid={testId} component={RouterLink} to={action.to} onClick={onPick} sx={ROW_SX}>
        {body}
      </ListItemButton>
    );
  }
  return (
    <ListItemButton
      data-testid={testId}
      onClick={() => {
        onPick();
        action.onClick?.();
      }}
      sx={ROW_SX}
    >
      {body}
    </ListItemButton>
  );
}

interface Props {
  pod: ClubAdminPodRow;
  /** `/clubs/:clubId/pods` — the details and edit routes hang off it. */
  podsPath: string;
  onActivity: () => void;
  /** "Request Change Club Admin" — the ask that hands this pod's club to a
   * different admin, so the admin need not go back to Club Studio to file it. */
  onRequestChange: () => void;
  onDelete: () => void;
}

/**
 * The actions on one pod row: a ⋮ that opens them as a sheet, the native
 * ClubPodActionsSheet's twin. Attendance only for a pod that ran or is
 * running (`canOpenPodAttendance`); the change request and delete only for one
 * not already cancelled — a cancelled pod stays editable, but there is nothing
 * left to hand over or to delete.
 */
export default function ClubPodActions({
  pod,
  podsPath,
  onActivity,
  onRequestChange,
  onDelete,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const actions: Action[] = [
    {
      key: 'details',
      title: t('clubAdmin.pods.podDetails'),
      icon: <InfoOutlinedIcon fontSize="small" />,
      to: `${podsPath}/${pod.id}`,
    },
  ];
  if (canOpenPodAttendance(pod)) {
    actions.push({
      key: 'attendance',
      title: t('clubAdmin.pods.podAttendance'),
      icon: <HowToRegOutlinedIcon fontSize="small" />,
      to: `/host/pod/${pod.id}/attendance`,
    });
  }
  actions.push(
    {
      key: 'edit',
      title: t('clubAdmin.pods.editPod'),
      icon: <EditIcon fontSize="small" />,
      to: `${podsPath}/${pod.id}/edit`,
    },
    {
      key: 'activity',
      title: t('clubAdmin.pods.aiMonitoring'),
      icon: <AutoAwesomeOutlinedIcon fontSize="small" />,
      onClick: onActivity,
    },
  );
  if (!pod.is_deleted) {
    actions.push(
      {
        key: 'change',
        title: t(changeRequestMenuKey('CLUB_ADMIN')),
        icon: <SwapHorizIcon fontSize="small" />,
        onClick: onRequestChange,
      },
      {
        key: 'delete',
        title: t('clubAdmin.pods.deletePod'),
        icon: <DeleteOutlineIcon fontSize="small" />,
        destructive: true,
        onClick: onDelete,
      },
    );
  }

  return (
    <Box data-testid={`club-pod-actions-${pod.id}`}>
      <DuncitIconButton
        data-testid={`club-pod-actions-open-${pod.id}`}
        aria-label={t('mweb.hostManage.podActions')}
        size="small"
        onClick={() => setOpen(true)}
      >
        <MoreVertIcon fontSize="small" />
      </DuncitIconButton>
      <ResponsiveDialog
        testId="club-pod-actions-sheet"
        open={open}
        onClose={close}
        maxWidth="xs"
        title={pod.pod_title}
      >
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {podRowStatusLabel(podRowStatus(pod), t)}
        </Typography>
        <List disablePadding>
          {actions.map((action) => (
            <ActionLine key={action.key} action={action} testId={`club-pod-actions-${action.key}-${pod.id}`} onPick={close} />
          ))}
        </List>
      </ResponsiveDialog>
    </Box>
  );
}
