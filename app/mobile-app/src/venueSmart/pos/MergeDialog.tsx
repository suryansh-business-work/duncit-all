import { useCallback, useEffect, useState } from 'react';
import { VENUE_POS_BILLS_PAGE } from '@duncit/utils';
import { Text } from 'tamagui';

import { VenuePosOrderStatus } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog, type BillActionProps } from './ActionDialog';
import { billTitle } from './billText';
import { ChoiceChips } from './ChoiceChips';
import { money } from './money';
import { VsPosMergeDocument } from './mutations';
import { PosStates } from './PosStates';
import { VsPosBillsDocument } from './queries';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';

/** Bring another open bill's items onto this one (the same party); the other bill closes as merged. */
export function MergeDialog({
  open,
  venueId,
  bill,
  write,
  onClose,
  onDone,
}: Readonly<BillActionProps & { venueId: string }>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const [sourceId, setSourceId] = useState('');
  const fetcher = useCallback(async () => {
    const data = await request(VsPosBillsDocument, {
      venue_id: venueId,
      status: VenuePosOrderStatus.Open,
      page_size: VENUE_POS_BILLS_PAGE,
    });
    return data.venuePosOrders.items.filter((item) => item.id !== bill.id);
  }, [request, venueId, bill.id]);
  const others = usePosLoad(open ? fetcher : null, 'mergeBills');

  useEffect(() => {
    if (open) setSourceId('');
  }, [open]);

  const merge = () =>
    write.run(
      `merge:${bill.id}:${sourceId}`,
      (opId) =>
        request(VsPosMergeDocument, {
          input: { target_order_id: bill.id, source_order_id: sourceId, client_op_id: opId },
        }),
      (data) => onDone(data.mergeVenuePosOrders),
    );

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      testID="pos-merge"
      title={t('venueSmartPos.merge.title')}
      subtitle={t('venueSmartPos.merge.body', { vars: { bill: billTitle(t, bill) } })}
      confirmLabel={t('venueSmartPos.merge.confirm')}
      onConfirm={() => fireAndForget(merge())}
      busy={write.busy !== null}
      error={write.error}
      disabled={sourceId === ''}
    >
      <PosStates load={others} testID="pos-merge-bills">
        {(list) =>
          list.length === 0 ? (
            <Text testID="pos-merge-none" fontSize={15} color="$muted">
              {t('venueSmartPos.merge.none')}
            </Text>
          ) : (
            <ChoiceChips
              testID="pos-merge-pick"
              label={t('venueSmartPos.merge.pick')}
              choices={list.map((item) => ({
                value: item.id,
                label: `${billTitle(t, item)} · ${money(item.total_paise)}`,
              }))}
              picked={[sourceId]}
              onPick={setSourceId}
            />
          )
        }
      </PosStates>
    </ActionDialog>
  );
}
