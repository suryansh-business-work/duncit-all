import { fireAndForget, logs } from '@duncit/logs';
import { brandChangeDialog } from '@duncit/utils';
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

/** The yes a pause, delete or withdraw waits for. Native twin: BrandConfirmDialog. */
export default function BrandConfirmDialog({ pending, busy, name, onConfirm, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ConfirmDialog
      open
      {...brandChangeDialog(t, pending, name)}
      cancelLabel={t('shell.common.cancel')}
      busy={busy === pending.kind}
      testId={`brand-${pending.kind}-confirm`}
      // The hook says how it went on the desk; the dialog closes either way.
      onConfirm={() => fireAndForget(onConfirm().then(onClose), logs.mWeb, 'BrandListPage', 'BrandConfirmDialog')}
      onClose={onClose}
    />
  );
}
