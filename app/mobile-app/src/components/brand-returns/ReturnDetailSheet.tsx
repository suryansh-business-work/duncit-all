import { useState, type ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import type { ReturnDecision, ReturnDecisionValues } from '@duncit/forms/schemas';
import { formatMoney } from '@duncit/utils';

import { DeskNotice, type DeskNoticeValue } from '@/components/brand-studio/DeskNotice';
import { DuncitDialog } from '@/components/DuncitDialog';
import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import type { BrandReturn, ReturnStep } from '@/hooks/useBrandReturns';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { hasReturnActions, ReturnActionButtons } from './ReturnActionButtons';
import { ReturnDecisionForm } from './ReturnDecisionForm';
import { ReturnDetailSections } from './ReturnDetailSections';
import { ReturnStatusChip } from './ReturnRow';

interface Props {
  row: BrandReturn;
  busy: ReturnDecision | ReturnStep | null;
  notice: DeskNoticeValue | null;
  onClose: () => void;
  /** Resolves true once the server took it. */
  onDecide: (decision: ReturnDecision, values: ReturnDecisionValues) => Promise<boolean>;
  onStep: (step: ReturnStep) => Promise<boolean>;
}

/** What the sheet shows: the return, a decision's note, or the refund's confirmation. */
type Panel = 'detail' | ReturnDecision | 'refund';

/**
 * One return in full with the steps its status allows. A decision asks for its
 * note and a refund for confirmation in the same sheet, then comes back to the
 * return as the server now has it. Mounted only while a return is open. RN twin of the Partner app's
 * ReturnDetailDrawer + ReturnActions.
 */
export function ReturnDetailSheet({
  row,
  busy,
  notice,
  onClose,
  onDecide,
  onStep,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [panel, setPanel] = useState<Panel>('detail');

  let title: string;
  let body: ReactNode;
  let footer: ReactNode = null;
  if (panel === 'approve' || panel === 'reject') {
    title = t(
      panel === 'reject' ? 'partners.returns.rejectTitle' : 'partners.returns.approveTitle',
      {
        vars: { no: row.return_no },
      },
    );
    body = (
      <ReturnDecisionForm
        decision={panel}
        busy={busy === panel}
        onCancel={() => setPanel('detail')}
        onSubmit={(values) =>
          fireAndForget(onDecide(panel, values).then((done) => done && setPanel('detail')))
        }
      />
    );
  } else if (panel === 'refund') {
    title = t('partners.returns.refundConfirmTitle', { vars: { no: row.return_no } });
    body = (
      <Text fontSize={14} color="$muted" lineHeight={20}>
        {t('partners.returns.refundConfirmBody', {
          vars: { amount: formatMoney(row.gross, { decimals: 2 }) },
        })}
      </Text>
    );
    footer = (
      <ConfirmFooter
        cancelLabel={t('shell.common.cancel')}
        confirmLabel={t('partners.returns.refundBuyer')}
        busy={busy === 'refund'}
        destructive={false}
        cancelTestID="return-refund-cancel"
        confirmTestID="return-refund-confirm"
        onCancel={() => setPanel('detail')}
        onConfirm={() => fireAndForget(onStep('refund').then(() => setPanel('detail')))}
      />
    );
  } else {
    title = t('partners.returns.detailTitle', { vars: { no: row.return_no } });
    body = (
      <YStack gap={16} testID="return-detail">
        <Text fontSize={13} color="$muted">
          {t('partners.returns.detailSubtitle', {
            vars: {
              order: row.order_no,
              buyer: row.buyer_name,
              amount: formatMoney(row.gross, { decimals: 2 }),
            },
          })}
        </Text>
        <ReturnStatusChip status={row.status} testID="return-detail-status" />
        <DeskNotice notice={notice} testID="return-notice" />
        <ReturnDetailSections row={row} />
      </YStack>
    );
    footer = hasReturnActions(row) ? (
      <ReturnActionButtons
        row={row}
        busy={busy}
        onDecide={setPanel}
        onRefund={() => setPanel('refund')}
        onStep={(step) => fireAndForget(onStep(step))}
      />
    ) : null;
  }

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="return-sheet"
      title={title}
      closeLabel={t('shell.common.close')}
      dismissOnBackdrop={!busy}
      footer={footer}
    >
      {body}
    </DuncitDialog>
  );
}
