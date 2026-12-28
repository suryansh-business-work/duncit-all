import type { RhfSelectOption } from '@duncit/forms';
import { type VenueSpaceLimits, type VenueSpaceValues } from '@duncit/forms/schemas';
import type { UploadSurface } from '@duncit/media-picker';
import type { Translate } from '../../pricing/types';

/** The kinds the server knows, in its order and in the reader's words. */
export const spaceKindOptions = (t: Translate, kinds: readonly string[]): RhfSelectOption[] =>
  kinds.map((value) => ({ value, label: t(`partners.venueSpaces.kinds.${value}`) }));

export interface SpaceFormProps {
  initialValues: VenueSpaceValues;
  limits: VenueSpaceLimits;
  /** The names the venue's other spaces use, in lower case. */
  taken: ReadonlySet<string>;
  surface: UploadSurface;
  saving: boolean;
  /** Why the server refused the last save. */
  error: string | null;
  onSubmit: (space: VenueSpaceValues) => Promise<void>;
  onCancel: () => void;
}
