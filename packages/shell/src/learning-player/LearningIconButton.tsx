import type { MouseEvent, ReactNode } from 'react';
import { Tooltip } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import { DuncitIconButton } from '@duncit/buttons';
import { useStageContainer } from './learningStage';
import { iconOnPicture } from './learningStyles';

interface Props {
  /** The button's name for screen readers and its tooltip. */
  label: string;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  disabled?: boolean;
  /** For a switch: whether it is on. Leave out for a plain button. */
  pressed?: boolean;
  /** For a button that opens a menu. */
  expanded?: boolean;
  children: ReactNode;
  sx?: SxProps<Theme>;
}

/** An icon button over the picture: white, labelled, with a tooltip that stays visible in full screen. */
export default function LearningIconButton({ label, onClick, disabled, pressed, expanded, children, sx }: Readonly<Props>) {
  const container = useStageContainer();
  return (
    <Tooltip title={label} slotProps={{ popper: { container } }}>
      <span>
        <DuncitIconButton
          aria-label={label}
          aria-pressed={pressed}
          aria-haspopup={expanded === undefined ? undefined : 'menu'}
          aria-expanded={expanded}
          onClick={onClick}
          disabled={disabled}
          sx={[iconOnPicture, ...(Array.isArray(sx) ? sx : [sx])] as SxProps<Theme>}
        >
          {children}
        </DuncitIconButton>
      </span>
    </Tooltip>
  );
}
