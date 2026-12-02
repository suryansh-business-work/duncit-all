import type { ReactNode } from 'react';
import type { DraftAutosaveHandle } from '@duncit/utils';
import type { buildCreatePodInput, buildModerationInput, serializeDraft } from '../create-pod.form';
import type {
  ClubAdminStepperMode,
  CreatePodCategoryIcon,
  CreatePodClub,
  CreatePodFinance,
  CreatePodFormValues,
  CreatePodHostCategory,
  CreatePodLocation,
  CreatePodProduct,
  CreatePodSubCategory,
  CreatePodVenue,
  PodModerationResult,
} from '../create-pod.types';

export type DraftPayload = ReturnType<typeof serializeDraft>;

export interface CreatePodStepperProps {
  initialValues: CreatePodFormValues;
  initialStep: number;
  initialDraftId: string | null;
  clubs: CreatePodClub[];
  locations: CreatePodLocation[];
  venues: CreatePodVenue[];
  products: CreatePodProduct[];
  /** SUB-level categories with their admin-set minimum pax. */
  subCategories: CreatePodSubCategory[];
  /** SUB- and CATEGORY-level icons, for the What step's category tiles. */
  categoryIcons?: CreatePodCategoryIcon[];
  hostCategories: CreatePodHostCategory[];
  viewerUserId: string;
  /** A Pod Request's venue, kept on offer on Where & when (see VenueSlotStep). */
  pinnedVenueId?: string;
  /** The venue picked with "Pick This Venue for Pod": while the form is on it,
   * the pod stays physical and Where & when offers that venue alone. */
  pickedVenueId?: string;
  finance: CreatePodFinance;
  onSaveDraft: (draftId: string | null, payload: DraftPayload) => Promise<string>;
  onModerate: (input: ReturnType<typeof buildModerationInput>) => Promise<PodModerationResult>;
  onPublish: (draftId: string, input: ReturnType<typeof buildCreatePodInput>) => Promise<void>;
  /** The host autosave's status and a save to await before leaving — for the
   * screen's corner indicator and leave guard. Never called for a Club Admin. */
  onAutosave?: (handle: DraftAutosaveHandle) => void;
  /**
   * Club Admin mode — the club is pinned, hosts may be assigned, and the last
   * step writes through the club-admin mutations. Absent for the host flow.
   *
   * The host's rolling autosave is off here; the Club Admin's draft is the
   * deliberate "Save as Draft" button, which writes the pod INACTIVE. Two
   * different things that happen to share a word — the portals draw the same
   * distinction.
   */
  clubAdmin?: ClubAdminStepperMode;
  /** Above the steps, scrolling with them while the action row stays pinned. */
  header?: ReactNode;
}
