import type { VenuePosOrderStatus, VenuePosOrderType } from '@/generated/graphql/graphql';

type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;

/** "#033 · Table 02", or just the number when the bill has no table. */
export function billTitle(
  t: Translate,
  bill: { order_no: string; table_label?: string | null },
): string {
  return bill.table_label
    ? t('venueSmartPos.bill.titleWithTable', {
        vars: { no: bill.order_no, table: bill.table_label },
      })
    : bill.order_no;
}

export const typeLabel = (t: Translate, type: VenuePosOrderType) => t(`venueSmartPos.type.${type}`);
export const statusLabel = (t: Translate, status: VenuePosOrderStatus) =>
  t(`venueSmartPos.status.${status}`);
