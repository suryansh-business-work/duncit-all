/** What a boost is meant to bring: as many people as possible, or visits to a link. */
export const BOOST_GOALS = ['REACH', 'TRAFFIC'] as const;
export type BoostGoal = (typeof BOOST_GOALS)[number];

/** CREATING: being built on Meta. STARTING: being switched on. ENDED is worked out from `end_at`, never stored. */
export const BOOST_STATUSES = ['CREATING', 'PAUSED', 'STARTING', 'ACTIVE', 'FAILED'] as const;
export type BoostStatus = (typeof BOOST_STATUSES)[number];
export type BoostViewStatus = BoostStatus | 'ENDED';

export const BOOST_VERDICTS = ['NOT_STARTED', 'IN_REVIEW', 'REJECTED', 'TOO_EARLY', 'GOOD', 'AVERAGE', 'POOR'] as const;
export type BoostVerdict = (typeof BOOST_VERDICTS)[number];

export const SEGMENT_KINDS = ['AUDIENCE', 'PLACEMENT'] as const;
export type SegmentKind = (typeof SEGMENT_KINDS)[number];

export interface BoostCity {
  key: string;
  name: string;
  region: string;
}

export interface BoostFigures {
  spend: number;
  impressions: number;
  reach: number;
  link_clicks: number;
  frequency: number;
}

/** One age-and-gender group, or one placement, and what it got. */
export interface BoostSegment extends Omit<BoostFigures, 'frequency'> {
  kind: SegmentKind;
  label: string;
}

/** A reason or a next step, as a code the portal words; `value` fills its one blank. */
export interface BoostNote {
  code: string;
  value: string;
}

export interface BoostAnalysis {
  verdict: BoostVerdict;
  reasons: BoostNote[];
  suggestions: BoostNote[];
}
