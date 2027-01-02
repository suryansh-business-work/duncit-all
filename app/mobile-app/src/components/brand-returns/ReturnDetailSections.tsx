import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  brandReturnPickupStateKey,
  brandReturnRefundStateKey,
  brandReturnStatus,
  formatMoney,
} from '@duncit/utils';

import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import type { BrandReturn } from '@/hooks/useBrandReturns';
import { FoldSection } from './FoldSection';

export function DetailSection({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <YStack gap={8}>
      <Text role="heading" fontSize={14} fontWeight="700" color="$color">
        {title}
      </Text>
      {children}
    </YStack>
  );
}

/** One fact: "label: value", or the two apart with `split`; nothing when the value is blank. */
export function Fact({
  label,
  value,
  split = false,
}: Readonly<{
  label: string;
  value: string | number;
  /** Label at the start, value at the end of the line, as in a card of facts. */
  split?: boolean;
}>) {
  if (value === '') return null;
  if (split) {
    return (
      <XStack justifyContent="space-between" gap={spacing.md}>
        <Text fontSize={13} color="$muted">
          {label}
        </Text>
        <Text fontSize={13} fontWeight="700" color="$color" flexShrink={1} textAlign="right">
          {value}
        </Text>
      </XStack>
    );
  }
  return (
    <Text fontSize={13} color="$color">
      <Text color="$muted">{label}: </Text>
      {value}
    </Text>
  );
}

function Problem({ text, testID }: Readonly<{ text: string; testID: string }>) {
  return (
    <Text role="alert" fontSize={13} color="$danger" testID={testID}>
      {text}
    </Text>
  );
}

/** What came back and why, then the pickup, refund and history folded — the Partner drawer's sections. */
export function ReturnDetailSections({ row }: Readonly<{ row: BrandReturn }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { pickup, refund } = row;
  const statusLine = (state: string) => `${t('shell.common.status')}: ${state}`;
  const eventLine = (event: BrandReturn['events'][number]) =>
    `${t(brandReturnStatus(event.status).key)} · ${formatDateTime(event.at)}`;
  const latest = row.events.at(-1);
  return (
    <YStack gap={16}>
      <DetailSection title={t('partners.returns.itemsHeading')}>
        {row.items.map((item) => (
          <YStack key={`${item.product_id}-${item.variant_id}`}>
            <Text fontSize={13} fontWeight="600" color="$color">
              {item.variant_label ? `${item.name} · ${item.variant_label}` : item.name}
            </Text>
            <Text fontSize={12} color="$muted">
              {t('partners.returns.itemQtyPrice', {
                vars: { qty: item.qty, price: formatMoney(item.unit_cost, { decimals: 2 }) },
              })}
            </Text>
          </YStack>
        ))}
      </DetailSection>
      <DetailSection title={t('partners.returns.reasonHeading')}>
        <Text fontSize={13} color="$color">
          {row.reason}
        </Text>
        <Fact label={t('partners.returns.buyerComments')} value={row.comments} />
        <Fact label={t('partners.returns.decisionNote')} value={row.decision_note} />
      </DetailSection>
      <YStack>
        <FoldSection
          testID="brand-return-pickup-section"
          icon="local-shipping"
          title={t('partners.returns.pickupHeading')}
          summary={statusLine(t(brandReturnPickupStateKey(pickup.status)))}
          defaultOpen={Boolean(pickup.last_error)}
        >
          <Fact label={t('partners.returns.awb')} value={pickup.awb} />
          <Fact label={t('partners.returns.courier')} value={pickup.courier_name} />
          <Fact label={t('partners.returns.tracking')} value={pickup.tracking_status} />
          {pickup.last_error ? (
            <Problem
              testID="brand-return-pickup-error"
              text={t('partners.returns.pickupError', { vars: { error: pickup.last_error } })}
            />
          ) : null}
        </FoldSection>
        <FoldSection
          testID="brand-return-refund-section"
          icon="payments"
          title={t('partners.returns.refundHeading')}
          summary={statusLine(t(brandReturnRefundStateKey(refund.status)))}
          defaultOpen={refund.status === 'FAILED'}
        >
          {refund.status === 'NONE' ? null : (
            <Fact
              label={t('partners.returns.refundAmount')}
              value={formatMoney(refund.amount, { decimals: 2 })}
            />
          )}
          {refund.coins > 0 ? (
            <Fact label={t('partners.returns.refundCoins')} value={refund.coins} />
          ) : null}
          {refund.status === 'FAILED' && refund.error ? (
            <Problem testID="brand-return-refund-error" text={refund.error} />
          ) : null}
        </FoldSection>
        <FoldSection
          testID="brand-return-history-section"
          icon="history"
          title={t('partners.returns.historyHeading')}
          summary={latest ? eventLine(latest) : ''}
        >
          {row.events.map((event) => (
            <YStack key={`${event.status}-${event.at}`}>
              <Text fontSize={13} color="$color">
                {eventLine(event)}
              </Text>
              {event.note || event.by ? (
                <Text fontSize={12} color="$muted">
                  {[event.note, event.by].filter(Boolean).join(' — ')}
                </Text>
              ) : null}
            </YStack>
          ))}
        </FoldSection>
      </YStack>
    </YStack>
  );
}
