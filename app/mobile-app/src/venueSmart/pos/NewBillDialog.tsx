import { useEffect, useState } from 'react';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { VenuePosOrderType } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { typeLabel } from './billText';
import { ChoiceChips } from './ChoiceChips';
import { usePosNav } from './posNav';
import { NO_TABLE, TablePicker } from './TablePicker';

const TYPES = [
  VenuePosOrderType.DineIn,
  VenuePosOrderType.Takeaway,
  VenuePosOrderType.Delivery,
] as const;

interface Props {
  open: boolean;
  venueId: string;
  registerId: string;
  /** No internet: a cash sale rung up on the phone (no table), synced later. */
  offline?: boolean;
  onClose: () => void;
}

/** Start a bill: dine in, takeaway or delivery, and the table when dining in. Nothing is saved until items are added. */
export function NewBillDialog({
  open,
  venueId,
  registerId,
  offline = false,
  onClose,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = usePosNav();
  const [type, setType] = useState<VenuePosOrderType>(VenuePosOrderType.DineIn);
  const [tableId, setTableId] = useState(NO_TABLE);

  useEffect(() => {
    if (!open) return;
    setType(VenuePosOrderType.DineIn);
    setTableId(NO_TABLE);
  }, [open]);

  const start = () => {
    onClose();
    if (offline) {
      navigation.navigate('VenueSmartPosOfflineSale', { registerId, type });
      return;
    }
    const table = type === VenuePosOrderType.DineIn && tableId !== NO_TABLE ? { tableId } : {};
    navigation.navigate('VenueSmartPosOrder', { registerId, type, ...table });
  };

  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="pos-new-bill-dialog"
      title={t('venueSmartPos.newBill.title')}
      closeLabel={t('venueSmartPos.common.close')}
      footer={
        <DuncitButton
          testID="pos-new-bill-start"
          label={t('venueSmartPos.newBill.start')}
          size="lg"
          fullWidth
          onPress={start}
        />
      }
    >
      <YStack gap={16}>
        <ChoiceChips
          testID="pos-new-bill-type"
          label={t('venueSmartPos.newBill.type')}
          choices={TYPES.map((value) => ({ value, label: typeLabel(t, value) }))}
          picked={[type]}
          onPick={setType}
        />
        {type === VenuePosOrderType.DineIn && open && !offline ? (
          <TablePicker venueId={venueId} value={tableId} onChange={setTableId} />
        ) : null}
      </YStack>
    </DuncitDialog>
  );
}
