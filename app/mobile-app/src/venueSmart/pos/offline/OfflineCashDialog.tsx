import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { logs } from '@duncit/logs';
import { posCashChange } from '@duncit/venue-food/pos';

import type { VenuePosLineInput, VenuePosOrderType } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';
import { useBackToPosHome } from '@/venueSmart/pos/useBackToPosHome';

import { ActionDialog } from '../ActionDialog';
import { CashFields, ChangeToGive, useCashForm } from '../cashForm';
import { money, toPaise } from '../money';
import { POS_LOG } from '../posErrors';
import { useOpIds } from '../useOpIds';
import { addSale } from './offlineBox';
import { updateOfflineBox } from './offlineStore';

interface Props {
  venueId: string;
  registerId: string;
  type: VenuePosOrderType;
  lines: VenuePosLineInput[];
  /** What the sale comes to by the menu kept on the phone, in paise. */
  amount: number;
  onClose: () => void;
}

/**
 * Cash for a sale made offline: what was handed over and the change, then the
 * sale is kept on the phone under its local number (L01) to sync later. The
 * op id is made once per sale, so saving again after a failure keeps one sale.
 */
export function OfflineCashDialog({
  venueId,
  registerId,
  type,
  lines,
  amount,
  onClose,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const backToPos = useBackToPosHome();
  const cash = useCashForm(amount);
  const ops = useOpIds();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ localNo: string; change: number } | null>(null);

  const submit = cash.form.handleSubmit(async (values) => {
    const tendered = toPaise(values.tendered);
    const key = `offline:${registerId}:${type}:${amount}:${tendered}:${JSON.stringify(lines)}`;
    const sale = {
      register_id: registerId,
      client_op_id: ops.take(key),
      type,
      lines,
      amount_paise: amount,
      tendered_paise: tendered,
      created_at: new Date().toISOString(),
    };
    let localNo = '';
    setBusy(true);
    setError(null);
    try {
      await updateOfflineBox(venueId, (box) => {
        const added = addSale(box, sale);
        localNo = added.localNo;
        return added.box;
      });
      ops.done(key);
      setSaved({ localNo, change: posCashChange(amount, tendered) });
    } catch (error_: unknown) {
      logs.mobileApp.warn(POS_LOG, 'offlineSave', {
        message: error_ instanceof Error ? error_.message : 'unknown',
      });
      setError(t('venueSmartPos.offline.saveFailed'));
    } finally {
      setBusy(false);
    }
  });

  if (saved) {
    return (
      <ActionDialog
        open
        onClose={backToPos}
        testID="pos-offline-saved"
        close="none"
        title={t('venueSmartPos.offline.saved', { vars: { no: saved.localNo } })}
        confirmLabel={t('venueSmartPos.common.done')}
        onConfirm={backToPos}
        busy={false}
        error={null}
      >
        <YStack gap={12}>
          <Text fontSize={15} color="$muted" aria-live="polite">
            {t('venueSmartPos.offline.savedHint')}
          </Text>
          {saved.change > 0 ? <ChangeToGive change={saved.change} /> : null}
        </YStack>
      </ActionDialog>
    );
  }
  return (
    <ActionDialog
      open
      onClose={onClose}
      testID="pos-offline-cash"
      title={t('venueSmartPos.cash.title')}
      confirmLabel={t('venueSmartPos.cash.confirm', { vars: { amount: money(amount) } })}
      onConfirm={() => fireAndForget(submit())}
      busy={busy}
      error={error}
    >
      <CashFields amount={amount} cash={cash} />
    </ActionDialog>
  );
}
