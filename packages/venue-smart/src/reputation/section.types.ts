import type { ReputationSettings } from './reputation.documents';

/** What every Reviews & ratings section is given. */
export interface SectionProps {
  venueId: string;
  settings: ReputationSettings;
  /** AI buttons show: the REPUTATION_AI flag and the venue's own AI switch are both on. */
  ai: boolean;
}
