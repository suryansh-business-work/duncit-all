import { Card } from '@mui/material';
import { MWEB_BUNDLE, flattenCatalogue } from '@duncit/i18n';
import { PayoutBreakdownRow } from '@duncit/ui';
import { formatMoney, hostPayoutLines, hostPayoutTotal, type HostPayoutAmounts, type HostPayoutLine } from '@duncit/utils';
import { defineDemo } from '../../types';

const MWEB_TEXT = flattenCatalogue(MWEB_BUNDLE);

/** One Host Share payout, as `myHostPayouts` answers it. */
export interface PayoutMock extends HostPayoutAmounts {
  pod_title: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  /** The phone layout: the breakdown folds behind the payable amount. */
  collapsible?: boolean;
}

const STATUS_COLOR = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'error' } as const;

/** The shipped English of a line, {pct} filled — what a surface's t() answers. */
const shown = (line: HostPayoutLine) => ({
  label: Object.entries(line.vars ?? {}).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    MWEB_TEXT[line.key] ?? line.key,
  ),
  value: formatMoney(line.value),
});

/** A Host Share row: the lines and payable amount @duncit/utils works out, drawn by the shared row. */
function PayoutRowDemo({ mock }: Readonly<{ mock: PayoutMock }>) {
  return (
    <Card variant="outlined">
      <PayoutBreakdownRow
        testId="demo-payout-row"
        title={mock.pod_title}
        status={mock.status}
        statusColor={STATUS_COLOR[mock.status] ?? 'default'}
        lines={hostPayoutLines(mock.breakdown).map(shown)}
        total={shown(hostPayoutTotal(mock))}
        collapsible={mock.collapsible}
        defaultOpen
      />
    </Card>
  );
}

export const payoutRowDemo = defineDemo<PayoutMock>({
  id: 'payout-breakdown-row',
  title: 'PayoutBreakdownRow — one Host Share payout',
  note: 'The row the Partner console, mWeb and the app draw for a payout. Set breakdown.version to 1 to see the legacy venue bill, GST and Duncit lines; set approved_amount to null and the payout falls back to what the breakdown worked out.',
  mock: {
    pod_title: 'Sunset Yoga',
    status: 'APPROVED',
    collapsible: true,
    amount_requested: 900,
    approved_amount: 850,
    breakdown: { version: 2, share_amount: 1000, commission_pct: 10, commission_amount: 100, payout_amount: 900 },
  },
  render: (mock) => <PayoutRowDemo mock={mock} />,
});
