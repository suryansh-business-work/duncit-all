import type { CrmStageTone } from '@duncit/utils';

/** The app theme colours a stage can be drawn in. */
export type StageToneKey =
  'primary' | 'info' | 'highlight' | 'secondary' | 'warning' | 'success' | 'danger' | 'muted';

export interface StageToneColors {
  /** The tone itself (a step's edge, a dot, an icon), as the theme key `theme[edge]` reads. */
  edge: StageToneKey;
  /** Its soft wash: a step's or a badge's fill, under ink text (theme-contrast.test measures it). */
  wash: string;
}

/**
 * Each stage colour (CrmLeadStageTone) as the app theme paints it — the same
 * design-system colours the CRM portal draws the funnel and the stage list in.
 * Text never sits on the edge colour itself, only on the wash, so it reads in
 * every colour theme and mode.
 */
export const STAGE_TONE: Readonly<Record<CrmStageTone, StageToneColors>> = {
  PRIMARY: { edge: 'primary', wash: '$primarySoft' },
  INFO: { edge: 'info', wash: '$infoSoft' },
  ACCENT: { edge: 'highlight', wash: '$highlightSoft' },
  SECONDARY: { edge: 'secondary', wash: '$secondarySoft' },
  WARNING: { edge: 'warning', wash: '$warningSoft' },
  SUCCESS: { edge: 'success', wash: '$successSoft' },
  ERROR: { edge: 'danger', wash: '$dangerSoft' },
  NEUTRAL: { edge: 'muted', wash: '$soft' },
};
