import { alpha, type Theme } from '@mui/material/styles';

/** The ground Ask Duncit sits on: the brand colour glowing in from two corners. Native twin: AskGround. */
export const askGroundSx = (theme: Theme) => ({
  backgroundImage: [
    `radial-gradient(420px 300px at 100% 0, ${alpha(theme.palette.primary.main, 0.3)}, transparent)`,
    `radial-gradient(380px 420px at 0 100%, ${alpha(theme.palette.primary.main, 0.18)}, transparent)`,
  ].join(', '),
});

/** The round 44px button of the title bars. */
export const ASK_ROUND_SX = { width: 44, height: 44, flexShrink: 0 } as const;
