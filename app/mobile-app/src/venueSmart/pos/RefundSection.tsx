import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { VenuePosRefundStatus, type VsPosBillFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { ApprovalDialog } from './ApprovalDialog';
import { money } from './money';
import { VsPosApproveRefundDocument, VsPosRejectRefundDocument } from './mutations';
import { ErrorLine, SectionTitle } from './PosBits';
import { refundable } from './refund';
import { RefundDialog } from './RefundDialog';
import { usePosRequest } from './usePosRequest';
import { usePosWrite } from './usePosWrite';

type Refund = VsPosBillFragment['refunds'][number];

interface Props {
  venueId: string;
  bill: VsPosBillFragment;
  onBill: (next: VsPosBillFragment) => void;
}

/** Refunds on a paid bill: ask for one, and approve or turn down the ones waiting. */
export function RefundSection({ venueId, bill, onBill }: Readonly<Props>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const write = usePosWrite('refund');
  const [asking, setAsking] = useState(false);
  const [rejecting, setRejecting] = useState<Refund | null>(null);
  const ids = { order_id: bill.id };

  const approve = (refund: Refund) =>
    write.run(
      `approve:${refund.id}`,
      (_opId, approval) =>
        request(VsPosApproveRefundDocument, { input: { ...ids, refund_id: refund.id, approval } }),
      (data) => onBill(data.approveVenuePosRefund),
    );
  const reject = (refund: Refund) =>
    write.run(
      `reject:${refund.id}`,
      () => request(VsPosRejectRefundDocument, { input: { ...ids, refund_id: refund.id } }),
      (data) => onBill(data.rejectVenuePosRefund),
    );

  return (
    <YStack gap={12} testID="pos-refunds">
      <SectionTitle>{t('venueSmartPos.refund.heading')}</SectionTitle>
      {bill.refunds.map((refund) => (
        <SurfaceCard key={refund.id} testID={`pos-refund-${refund.id}`} gap={8} padding={12}>
          <XStack justifyContent="space-between" gap={8}>
            <YStack flex={1} gap={2}>
              <Text fontSize={16} fontWeight="700" color="$color">
                {money(refund.amount_paise)} · {t(`venueSmartPos.refundMethod.${refund.method}`)}
              </Text>
              <Text fontSize={13} color="$muted">
                {refund.reason}
              </Text>
            </YStack>
            <Text fontSize={13} fontWeight="700" color="$muted">
              {t(`venueSmartPos.refundStatus.${refund.status}`)}
            </Text>
          </XStack>
          {refund.status === VenuePosRefundStatus.Pending ? (
            <XStack gap={8}>
              <YStack flex={1}>
                <DuncitButton
                  testID={`pos-refund-approve-${refund.id}`}
                  label={t('venueSmartPos.refund.approve')}
                  fullWidth
                  loading={write.busy === `approve:${refund.id}`}
                  onPress={() => fireAndForget(approve(refund))}
                />
              </YStack>
              <YStack flex={1}>
                <DuncitButton
                  testID={`pos-refund-reject-${refund.id}`}
                  label={t('venueSmartPos.refund.reject')}
                  variant="outline"
                  tone="neutral"
                  fullWidth
                  onPress={() => setRejecting(refund)}
                />
              </YStack>
            </XStack>
          ) : null}
        </SurfaceCard>
      ))}
      <ErrorLine testID="pos-refunds-error" message={write.error} />
      {refundable(bill) > 0 ? (
        <DuncitButton
          testID="pos-refund-start"
          label={t('venueSmartPos.refund.start')}
          variant="soft"
          tone="neutral"
          fullWidth
          onPress={() => setAsking(true)}
        />
      ) : null}
      {asking ? (
        <RefundDialog
          bill={bill}
          write={write}
          onClose={() => setAsking(false)}
          onDone={(next) => {
            setAsking(false);
            onBill(next);
          }}
        />
      ) : null}
      {rejecting ? (
        <ConfirmDialog
          open
          testID="pos-refund-reject-confirm"
          title={t('venueSmartPos.refund.rejectTitle')}
          message={t('venueSmartPos.refund.rejectBody')}
          confirmLabel={t('venueSmartPos.refund.reject')}
          cancelLabel={t('venueSmartPos.common.cancel')}
          destructive
          outline
          onCancel={() => setRejecting(null)}
          onConfirm={() => {
            setRejecting(null);
            fireAndForget(reject(rejecting));
          }}
        />
      ) : null}
      <ApprovalDialog venueId={venueId} write={write} />
    </YStack>
  );
}
