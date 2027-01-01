import { Box } from '@mui/material';
import { alpha } from '@mui/material/styles';

/** The assistant's picture: a lit violet sphere. Decorative. Native twin: AskOrb. */
export default function AskOrb() {
  return (
    <Box
      aria-hidden="true"
      data-testid="ask-duncit-orb"
      sx={(theme) => ({
        width: 72,
        height: 72,
        flexShrink: 0,
        borderRadius: '50%',
        backgroundImage: `radial-gradient(circle at 32% 28%, ${theme.palette.common.white} 0, ${theme.palette.primary.light} 22%, ${theme.palette.primary.main} 58%, ${theme.palette.primary.dark} 100%)`,
        boxShadow: `0 12px 40px ${alpha(theme.palette.primary.main, 0.4)}`,
      })}
    />
  );
}
