import type { ComponentType } from 'react';
import type { SvgIconProps } from '@mui/material';
import AdsClickIcon from '@mui/icons-material/AdsClick';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import DraftsOutlinedIcon from '@mui/icons-material/DraftsOutlined';
import ReplyOutlinedIcon from '@mui/icons-material/ReplyOutlined';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import UnsubscribeOutlinedIcon from '@mui/icons-material/UnsubscribeOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';

const ICONS: Readonly<Record<string, ComponentType<SvgIconProps>>> = {
  SENT: SendOutlinedIcon,
  DELIVERED: DoneAllIcon,
  OPENED: DraftsOutlinedIcon,
  VIEWED: VisibilityOutlinedIcon,
  CLICKED: AdsClickIcon,
  DISMISSED: CancelOutlinedIcon,
  REPLIED: ReplyOutlinedIcon,
  UNSUBSCRIBED: UnsubscribeOutlinedIcon,
};

/** A step of the story; a clock for one this build does not know. Decorative: the step is named beside it. */
export function EventIcon({ kind, ...props }: Readonly<{ kind: string } & SvgIconProps>) {
  const Icon = ICONS[kind] ?? ScheduleOutlinedIcon;
  return <Icon aria-hidden focusable="false" {...props} />;
}
