import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import PendingActionsIcon from '@mui/icons-material/PendingActions';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import EditIcon from '@mui/icons-material/Edit';
import CancelIcon from '@mui/icons-material/Cancel';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import ReplayIcon from '@mui/icons-material/Replay';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import type { HostPodActionLabels } from './labels';
import type { HostPodMenuItemsProps } from './HostPodActionsItems/types';

export type HostPodActionKey =
  | 'scan'
  | 'attendance'
  | 'challenges'
  | 'slot-request'
  | 'venue-chat'
  | 'complete'
  | 'edit'
  | 'host-again'
  | 'club-admin'
  | 'request-change'
  | 'cancel';

export interface HostPodAction {
  key: HostPodActionKey;
  label: string;
  /** The line under the label: why the action is closed, or what it does. */
  note?: string;
  Icon: typeof EditIcon;
  color: 'primary' | 'success' | 'warning' | 'error' | 'inherit' | 'disabled';
  disabled: boolean;
  danger: boolean;
  run: () => void;
}

interface Spec extends Omit<HostPodAction, 'color' | 'disabled' | 'danger' | 'run'> {
  color: Exclude<HostPodAction['color'], 'disabled'>;
  run?: () => void;
  open?: boolean;
  danger?: boolean;
}

/** A closed action is greyed and keeps its place; an open one carries its colour. */
function toAction({ run, open = true, color, danger = false, ...spec }: Spec): HostPodAction[] {
  if (!run) return [];
  return [
    { ...spec, run, disabled: !open, danger: danger && open, color: open ? color : 'disabled' },
  ];
}

/**
 * Every action a host has on one pod, in menu order. The overflow menu and the
 * bottom sheet both draw from this, so neither can offer an action, a reason or
 * a guard the other one lacks. An action with no handler is left out.
 */
export function hostPodActionList(
  props: Readonly<HostPodMenuItemsProps>,
  labels: HostPodActionLabels,
): HostPodAction[] {
  const { showAttendeeActions: attends, canAmend, canComplete, canScan } = props;
  const closed = canAmend ? undefined : labels.amendClosed;

  const specs: Spec[] = [
    {
      key: 'scan',
      label: labels.scanTickets,
      note: props.scanNote,
      Icon: QrCodeScannerIcon,
      color: 'primary',
      open: canScan,
      run: attends ? props.onScan : undefined,
    },
    {
      key: 'attendance',
      label: labels.seeAttendance,
      Icon: FactCheckIcon,
      color: 'success',
      run: attends ? props.onSeeAttendance : undefined,
    },
    {
      key: 'challenges',
      label: labels.challenges,
      Icon: EmojiEventsIcon,
      color: 'primary',
      run: props.onChallenges,
    },
    {
      key: 'slot-request',
      label: labels.slotRequest,
      Icon: PendingActionsIcon,
      color: 'warning',
      run: props.onSlotRequest,
    },
    {
      key: 'venue-chat',
      label: props.chatWithVenueLabel ?? '',
      Icon: ChatBubbleOutlineIcon,
      color: 'primary',
      run: props.chatWithVenueLabel ? props.onChatWithVenue : undefined,
    },
    {
      key: 'complete',
      label: labels.completePod,
      note: canComplete ? undefined : labels.completeNotOpen,
      Icon: TaskAltIcon,
      color: 'success',
      open: canComplete,
      run: attends ? props.onComplete : undefined,
    },
    {
      key: 'edit',
      label: labels.editPod,
      note: closed,
      Icon: EditIcon,
      color: 'inherit',
      open: canAmend,
      run: props.onEdit,
    },
    {
      key: 'host-again',
      label: labels.hostAgain,
      note: labels.hostAgainHint,
      Icon: ReplayIcon,
      color: 'primary',
      run: props.onHostAgain,
    },
    {
      key: 'club-admin',
      label: labels.clubAdmin,
      Icon: SupportAgentIcon,
      color: 'primary',
      run: props.onClubAdmin,
    },
    {
      key: 'request-change',
      label: props.requestChangeLabel ?? '',
      note: closed,
      Icon: SwapHorizIcon,
      color: 'warning',
      open: canAmend,
      run: props.requestChangeLabel ? props.onRequestChange : undefined,
    },
    {
      key: 'cancel',
      label: labels.cancelPod,
      note: closed,
      Icon: CancelIcon,
      color: 'error',
      danger: true,
      open: canAmend,
      run: props.onCancel,
    },
  ];
  return specs.flatMap(toAction);
}
