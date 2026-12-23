import { alpha, type Theme } from '@mui/material/styles';

/** The dark see-through panel behind text on a Learnings video, in either theme. Native twin: TutorialGlass. */
export const glass = (theme: Theme) => ({ bgcolor: alpha(theme.palette.common.black, 0.78) });
