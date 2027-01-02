import { useEffect, useState } from 'react';
import { VENUE_POS_GUESTS_MAX } from '@duncit/utils';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { VenuePosOrderType } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { typeLabel } from './billText';
import { ChoiceChips } from './ChoiceChips';
import { SectionTitle } from './PosBits';
import { usePosNav } from './posNav';
import { QtyStepper } from './QtyStepper';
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

/** Start a bill: dine in, takeaway or delivery, and how many guests and the table when dining in. Nothing is saved until items are added. */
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
  const [guests, setGuests] = useState(1);
  const dineIn = type === VenuePosOrderType.DineIn;

  useEffect(() => {
    if (!open) return;
    setType(VenuePosOrderType.DineIn);
    setTableId(NO_TABLE);
    setGuests(1);
  }, [open]);

  const start = () => {
    onClose();
    if (offline) {
      navigation.navigate('VenueSmartPosOfflineSale', { registerId, type });
      return;
    }
    const table = tableId === NO_TABLE ? {} : { tableId };
    navigation.navigate('VenueSmartPosOrder', {
      registerId,
      type,
      ...(dineIn ? { guests, ...table } : {}),
    });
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
        <YStack gap={8}>
          <SectionTitle>{t('venueSmartPos.newBill.type')}</SectionTitle>
          <ChoiceChips
            testID="pos-new-bill-type"
            label={t('venueSmartPos.newBill.type')}
            choices={TYPES.map((value) => ({ value, label: typeLabel(t, value) }))}
            picked={[type]}
            onPick={setType}
          />
        </YStack>
        {dineIn && open && !offline ? (
          <>
            <YStack gap={8}>
              <SectionTitle>{t('venueSmartPos.newBill.guests')}</SectionTitle>
              <QtyStepper
                testID="pos-new-bill-guests"
                spread
                name={t('venueSmartPos.newBill.guest')}
                min={1}
                max={VENUE_POS_GUESTS_MAX}
                value={guests}
                onChange={setGuests}
              />
            </YStack>
            <TablePicker venueId={venueId} value={tableId} onChange={setTableId} />
          </>
        ) : null}
      </YStack>
    </DuncitDialog>
  );
}
