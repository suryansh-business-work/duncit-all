/**
 * The x-charts callbacks the Host Insights charts hand to MUI: axis bounds,
 * tooltip text and bar labels. Kept out of the components so each is a plain
 * function the tests can call — jsdom never lays a chart out, so callbacks
 * written inline would never run under test.
 */
import { compactAmount, integerAxis, type StatusShare } from '@duncit/utils';

/** A y-axis for counts that never shows a fraction of a pod or a guest. */
export function countAxis(data: readonly { value: number }[]) {
  const axis = integerAxis(Math.max(0, ...data.map((d) => d.value)));
  return [{ min: 0, max: axis.maxValue, tickMinStep: 1 }];
}

/** Tooltip text for an earnings bar: the server's currency symbol + a compact amount. */
export const moneyTooltip =
  (currency: string) =>
  (value: number | null): string =>
    `${currency}${compactAmount(value ?? 0)}`;

/** The amount printed over a bar; nothing over an empty month. */
export function barValueLabel(item: { value: number | null }): string | null {
  return item.value ? compactAmount(item.value) : null;
}

/** Tooltip text for a donut slice — the same "count · share" as its legend row. */
export const shareTooltip =
  (shares: readonly StatusShare[], format: (count: number, percent: number) => string) =>
  (item: { value: number }, { dataIndex }: { dataIndex: number }): string =>
    format(item.value, shares[dataIndex]?.percent ?? 0);
