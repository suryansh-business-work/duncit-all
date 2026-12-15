import type { PodRevokePreview } from './queries';

export interface RevokeValues {
  /** The replacement venue slot; '' when the pod's own slot comes back. */
  venue_slot_id: string;
}

export interface RevokeDialogProps {
  open: boolean;
  podTitle: string;
  /** The server's answer for the slot picked so far. */
  preview: PodRevokePreview | null;
  /** True while that answer is being refetched for a new pick. */
  checking: boolean;
  saving: boolean;
  onClose: () => void;
  /** Called as the admin picks a replacement, so the preview can be checked live. */
  onSlotChange: (slotId: string) => void;
  onSubmit: (values: RevokeValues) => Promise<void> | void;
}
