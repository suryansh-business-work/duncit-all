import type { SvgIconComponent } from '@mui/icons-material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RecordVoiceOverIcon from '@mui/icons-material/RecordVoiceOver';
import HelpOutlineIcon from '@mui/icons-material/HelpOutlineOutlined';
import StorageIcon from '@mui/icons-material/Storage';
import CallSplitIcon from '@mui/icons-material/CallSplit';
import BoltIcon from '@mui/icons-material/Bolt';
import StopCircleIcon from '@mui/icons-material/StopCircle';
import type { CallWorkflowNodeType } from '@duncit/forms/schemas';

/** The icon each step type wears on the palette and on its card. */
export const NODE_ICONS: Readonly<Record<CallWorkflowNodeType, SvgIconComponent>> = {
  start: PlayArrowIcon,
  say: RecordVoiceOverIcon,
  ask: HelpOutlineIcon,
  data: StorageIcon,
  condition: CallSplitIcon,
  action: BoltIcon,
  end: StopCircleIcon,
};
