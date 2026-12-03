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

/** What each change asks, as literal localization keys so the gate sees them. */
function copyFor(pending: PendingBrandChange) {
  if (pending.kind === 'withdraw') {
    return {
      title: 'partners.deletionRequest.withdrawTitle',
      message: 'partners.deletionRequest.withdrawBody',
      confirm: 'partners.deletionRequest.withdrawAction',
      destructive: false,
    };
  }
  if (pending.kind === 'delete') {
    return {
      title: 'partners.brandWizard.danger.deleteConfirmTitle',
      message: 'partners.brandWizard.danger.deleteConfirmBody',
      confirm: 'shell.common.delete',
      destructive: true,
    };
  }
  const reactivating = pending.brand.is_active === false;
  return {
    title: reactivating
      ? 'partners.ecommBrandPage.reactivateTitle'
      : 'partners.ecommBrandPage.pauseTitle',
    message: reactivating
      ? 'partners.ecommBrandPage.reactivateBody'
      : 'partners.ecommBrandPage.pauseBody',
    confirm: reactivating
      ? 'partners.ecommBrandPage.reactivateAction'
      : 'partners.ecommBrandPage.pauseAction',
    destructive: false,
  };
}

/**
 * The confirmation before a brand changes: pausing or reactivating it,
 * deleting one still in setup, or withdrawing a deletion request. Mounted only
 * while a change waits. RN twin of the Partner app's BrandPauseDialog, delete
 * ConfirmDialog and WithdrawDeletionDialog.
 */
export function BrandConfirmDialog({ pending, busy, name, onConfirm, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = copyFor(pending);
  const vars = { vars: { name, brand: name } };
  return (
    <ConfirmDialog
      open
      title={t(copy.title, vars)}
      message={t(copy.message, vars)}
      confirmLabel={t(copy.confirm)}
      destructive={copy.destructive}
      busy={busy === pending.kind}
      testID={`brand-${pending.kind}-confirm`}
      onConfirm={() => fireAndForget(onConfirm().finally(onClose))}
      onCancel={onClose}
    />
  );
}
