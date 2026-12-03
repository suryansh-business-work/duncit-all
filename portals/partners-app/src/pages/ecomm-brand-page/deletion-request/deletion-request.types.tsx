import { deletionDefaults as sharedDefaults, toDeletionRequestInput, type DeletionRequestValues } from '@duncit/forms/schemas';
import type { CatalogDeletionKind, MutationRequestCatalogDeletionArgs } from '@duncit/gql-types';
import type { DeletionPreview } from './deletion.queries';

/** The rules of a deletion request are shared with the native Brand Studio. */
export {
  DELETION_MODES,
  DELETION_REASON_MAX,
  makeDeletionRequestSchema,
  type DeletionRequestValues,
} from '@duncit/forms/schemas';

/** The item a deletion request is raised for. */
export interface DeletionTarget {
  kind: CatalogDeletionKind;
  id: string;
  name: string;
}

/** The form opens on the gentler choice and the first day allowed. */
export const deletionDefaults = (preview: DeletionPreview): DeletionRequestValues => sharedDefaults(preview.window);

export const toDeletionRequestVariables = (
  target: DeletionTarget,
  values: DeletionRequestValues,
): MutationRequestCatalogDeletionArgs => ({ input: toDeletionRequestInput(target, values) });
