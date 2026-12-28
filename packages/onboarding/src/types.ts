/** The ways to earn with Duncit, and the state machine that locks each one. */

/** One `myMeetings` row, as every surface selects it. */
export interface EarnMeeting {
  id: string;
  request_no?: string | null;
  kind: string;
  status: string;
  approval_status?: string | null;
  onboarded_status?: string | null;
  scheduled_at?: string | null;
  requested_at?: string | null;
  reschedule_count?: number | null;
}

/**
 * Where a journey's "next step" CTA sends an already-approved user: always a
 * page of the app they are in. mWeb and native never hand over to the partner
 * portal; the portal opens its own page for the same step when it has one.
 */
export interface EarnJourneyCta {
  label: string;
  /** Path inside mWeb (`/host/pods`). */
  internalTo: string;
  /** Native stack screen for the same destination as `internalTo`. */
  internalRoute: string;
  /** The partner portal's own page for this step; absent → it opens `internalTo` on mWeb. */
  partnerPath?: string;
}

/**
 * A journey's identity and copy. Deliberately holds no icon element and no
 * component — an icon KEY that each surface maps to its own icon set, because
 * mWeb renders MUI, native renders @expo/vector-icons and the portals render the
 * shell's AppIcon.
 */
export interface EarnJourney {
  /** Role that means the user already has this — the card locks as "enabled". */
  role: string;
  /** MeetingKind this journey books (FREELANCER books none — saving the profile grants the role). */
  kind: string;
  title: string;
  description: string;
  /** Surface-agnostic icon name; each app maps it to its own icon component. */
  iconKey: 'host' | 'venue' | 'ecomm' | 'club' | 'freelancer';
  /** mWeb route that starts the journey: the onboarding survey, or for the
   * self-serve freelancer journey (no meeting) its profile form. */
  surveyPath: string;
  /** Native stack screen that starts the same journey. */
  nativeRoute: string;
  cta: EarnJourneyCta;
}

/**
 * Featured image URL per Earn card, keyed by the card's iconKey. Authored in the
 * Onboarding portal; the server fills in Duncit's default for any card left blank.
 */
export type EarnCardImages = Record<EarnJourney['iconKey'], string>;

export interface EarnBoxState {
  disabled: boolean;
  disabledLabel: string;
  description: string;
  /** True only when the user already holds the role — drives the next-step CTA. */
  approved: boolean;
  /** Set only while an open meeting blocks the card, so the surface can offer
   * reschedule / cancel against it. */
  scheduledMeeting?: EarnMeeting;
}
