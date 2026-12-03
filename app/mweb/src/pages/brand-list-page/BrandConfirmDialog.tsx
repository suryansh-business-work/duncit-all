import { fireAndForget, logs } from '@duncit/logs';
import ConfirmDialog from '../../components/ConfirmDialog';
import { useTranslation } from '../../i18n/useTranslation';
import type { PendingBrandChange } from './brand-actions';
import type { BrandAction } from './useBrandList';

interface Props {
  pending: PendingBrandChange;
  busy: BrandAction | null;
  name: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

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
    title: reactivating ? 'partners.ecommBrandPage.reactivateTitle' : 'partners.ecommBrandPage.pauseTitle',
    message: reactivating ? 'partners.ecommBrandPage.reactivateBody' : 'partners.ecommBrandPage.pauseBody',
    confirm: reactivating ? 'partners.ecommBrandPage.reactivateAction' : 'partners.ecommBrandPage.pauseAction',
    destructive: false,
  };
}

/** The yes a pause, delete or withdraw waits for. Native twin: BrandConfirmDialog. */
export default function BrandConfirmDialog({ pending, busy, name, onConfirm, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = copyFor(pending);
  const vars = { vars: { name, brand: name } };
  return (
    <ConfirmDialog
      open
      title={t(copy.title, vars)}
      message={t(copy.message, vars)}
      confirmLabel={t(copy.confirm)}
      cancelLabel={t('shell.common.cancel')}
      destructive={copy.destructive}
      busy={busy === pending.kind}
      testId={`brand-${pending.kind}-confirm`}
      // The hook says how it went on the desk; the dialog closes either way.
      onConfirm={() => fireAndForget(onConfirm().then(onClose), logs.mWeb, 'BrandListPage', 'BrandConfirmDialog')}
      onClose={onClose}
    />
  );
}
