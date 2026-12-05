import type { Theme } from '@mui/material/styles';
import { textOn, tokens } from '@duncit/theme';
import type { CrmStageTone } from '@duncit/utils';

/** A stage's colour as a fill and the text that reads on it at WCAG AA (4.5:1). */
export interface StageColours {
  fill: string;
  text: string;
}

/**
 * Each stage tone on the console palette, so a stage follows light and dark
 * mode and the portal accent. ACCENT is the design system's decorative teal.
 */
const FILL: Readonly<Record<CrmStageTone, (theme: Theme) => string>> = {
  PRIMARY: (theme) => theme.palette.primary.main,
  INFO: (theme) => theme.palette.info.main,
  ACCENT: (theme) => (theme.palette.mode === 'dark' ? tokens.dark.semantic.accent : tokens.semantic.accent),
  SECONDARY: (theme) => theme.palette.secondary.main,
  WARNING: (theme) => theme.palette.warning.main,
  SUCCESS: (theme) => theme.palette.success.main,
  ERROR: (theme) => theme.palette.error.main,
  NEUTRAL: (theme) => theme.palette.text.secondary,
};

const isHex = (colour: string) => colour.startsWith('#');

/** White or the darkest ink, whichever clears 4.5:1 on the fill (MUI's own contrast pick for a non-hex fill). */
const readableOn = (theme: Theme, fill: string): string => (isHex(fill) ? textOn(fill, tokens.neutral[900]) : theme.palette.getContrastText(fill));

/** A tone a newer server sends that this build does not know is drawn neutral rather than failing. */
export function stageColours(theme: Theme, tone: CrmStageTone): StageColours {
  const fill = (FILL[tone] ?? FILL.NEUTRAL)(theme);
  return { fill, text: readableOn(theme, fill) };
}
