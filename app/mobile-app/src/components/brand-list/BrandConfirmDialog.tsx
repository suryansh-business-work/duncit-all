import { brandChangeDialog } from '@duncit/utils';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { BrandAction } from '@/hooks/useBrandList';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { PendingBrandChange } from './brand-actions';

interface Props {
  pending: PendingBrandChange;
  busy: BrandAction | null;
  /** The brand's name as the partner reads it. */
  name: string;
  onConfirm: () => Promise<boolean>;
  onClose: () => void;
}

/**
 * The confirmation before a brand changes: pausing or reactivating it,
 * deleting one still in setup, or withdrawing a deletion request. Mounted only
 * while a change waits. RN twin of the Partner app's BrandPauseDialog, delete
 * ConfirmDialog and WithdrawDeletionDialog.
 */
export function BrandConfirmDialog({ pending, busy, name, onConfirm, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const text = brandChangeDialog(t, pending, name);
  return (
    <ConfirmDialog
      open
      title={text.title}
      message={text.message}
      confirmLabel={text.confirmLabel}
      destructive={text.destructive}
      busy={busy === pending.kind}
      testID={`brand-${pending.kind}-confirm`}
      onConfirm={() => fireAndForget(onConfirm().finally(onClose))}
      onCancel={onClose}
    />
  );
}
