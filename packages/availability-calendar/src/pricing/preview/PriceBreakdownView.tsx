import { Divider, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { venueQuoteLines, type VenueQuoteLine } from '@duncit/utils';
import { ruleValueLabel, rupees } from '../format';
import type { PriceBreakdown, Translate } from '../types';

interface Line {
  id: string;
  label: string;
  amount: string;
  strong?: boolean;
  tone?: 'success.main' | 'text.secondary';
}

/** "20 guests × ₹300 = ₹6,000" — how the base was built, by model. */
function baseLine(t: Translate, b: PriceBreakdown): string {
  const vars = { pax: b.pax, hours: b.hours, rate: rupees(b.rate), base: rupees(b.base) };
  if (b.model === 'PER_PAX') return t('venuePricing.breakdown.basePerPax', { vars });
  if (b.model === 'PER_HOUR') return t('venuePricing.breakdown.basePerHour', { vars });
  if (b.model === 'PER_SLOT') return t('venuePricing.breakdown.baseSlot', { vars });
  return t('venuePricing.breakdown.baseFlat', { vars });
}

/** How the price was built: the base, each rule, the subtotal after them, and the fees. */
function priceLines(t: Translate, b: PriceBreakdown): Line[] {
  const lines: Line[] = [{ id: 'base', label: baseLine(t, b), amount: rupees(b.base) }];
  b.rules.forEach((rule, i) => {
    lines.push({
      id: `rule-${i}`,
      label: `${rule.label} ${ruleValueLabel(rule.mode, rule.value)}`,
      amount: `${rule.amount < 0 ? '-' : '+'}${rupees(Math.abs(rule.amount))}`,
    });
  });
  if (b.rules.length > 0) {
    // The server floors an adjusted price at zero; the subtotal line says the same.
    const adjusted = Math.max(0, b.base + b.rules_total);
    lines.push({ id: 'adjusted', label: t('venuePricing.breakdown.afterRules'), amount: rupees(adjusted) });
  }
  const optional: [string, string, number][] = [
    ['cleaning', t('venuePricing.breakdown.cleaningFee'), b.cleaning_fee],
    ['pet', t('venuePricing.breakdown.petFee'), b.pet_fee],
  ];
  for (const [id, label, amount] of optional) {
    if (amount > 0) lines.push({ id, label, amount: `+${rupees(amount)}` });
  }
  return lines;
}

/** The payout line: the venue reads it as its own; a host reads what the venue is paid. */
const payoutLine = (t: Translate, b: PriceBreakdown, hostReads: boolean): Line => ({
  id: 'payout',
  label: hostReads ? t('availability.offers.venuePayout') : t('venuePricing.breakdown.youReceive'),
  amount: rupees(b.venue_payout),
  strong: true,
  tone: 'success.main',
});

/** Everything added on top — every quote frozen before the pricing switches, and any with nothing inside its price. */
function onTopLines(t: Translate, b: PriceBreakdown, hostReads: boolean): Line[] {
  const lines: Line[] = [{ id: 'venue-price', label: t('venuePricing.breakdown.venuePrice'), amount: rupees(b.venue_price), strong: true }];
  if (b.taxes > 0) {
    lines.push({ id: 'gst', label: t('venuePricing.breakdown.gst', { vars: { pct: b.gst_pct } }), amount: `+${rupees(b.taxes)}` });
  }
  lines.push(
    payoutLine(t, b, hostReads),
    {
      id: 'fee',
      label: t('venuePricing.breakdown.duncitFee', { vars: { pct: b.platform_fee_pct } }),
      amount: rupees(b.platform_fee),
      tone: 'text.secondary',
    },
    { id: 'total', label: t('venuePricing.breakdown.total'), amount: rupees(b.total), strong: true },
  );
  return lines;
}

/** venueQuoteLines' GST and Duncit-fee rows, on top or inside the price, in this view's words. */
const TAIL: Readonly<Record<string, { id: string; key: string }>> = {
  taxes: { id: 'gst', key: 'venuePricing.breakdown.gst' },
  'duncit-fee': { id: 'fee', key: 'venuePricing.breakdown.duncitFee' },
  'taxes-included': { id: 'gst-included', key: 'venuePricing.breakdown.gstIncluded' },
  'duncit-fee-included': { id: 'fee-included', key: 'venuePricing.breakdown.duncitFeeIncluded' },
};

function tailLines(t: Translate, rows: readonly VenueQuoteLine[], sign: string): Line[] {
  return rows.flatMap((row) => {
    const tail = TAIL[row.id];
    return tail ? [{ id: tail.id, label: t(tail.key, { vars: row.vars }), amount: `${sign}${rupees(row.amount)}` }] : [];
  });
}

/**
 * Every line of a quote, in the order the server built it. Amounts are the
 * server's, never recomputed. When the price already includes the venue's GST
 * or Duncit's fee (the pricing switches frozen on the quote), the quoted price
 * leads, only what is added on top follows it to the total, and the parts
 * inside the total are listed after it with what the venue receives — the same
 * split as `venueQuoteLines` on every other surface.
 */
function linesOf(t: Translate, b: PriceBreakdown, hostReads: boolean): { lines: Line[]; included: Line[] } {
  const split = venueQuoteLines(b, rupees);
  if (split.included.length === 0) return { lines: [...priceLines(t, b), ...onTopLines(t, b, hostReads)], included: [] };
  return {
    lines: [
      ...priceLines(t, b),
      { id: 'quoted', label: t('venuePricing.breakdown.quotedPrice'), amount: rupees(b.quoted_price), strong: true },
      ...tailLines(t, split.lines, '+'),
      { id: 'total', label: t('venuePricing.breakdown.total'), amount: rupees(b.total), strong: true },
    ],
    included: [
      ...tailLines(t, split.included, '').map((line): Line => ({ ...line, tone: 'text.secondary' })),
      payoutLine(t, b, hostReads),
    ],
  };
}

const DIVIDED = new Set(['venue-price', 'quoted', 'total']);

function LineRow({ line }: Readonly<{ line: Line }>) {
  return (
    <Stack>
      {DIVIDED.has(line.id) ? <Divider sx={{ mb: 0.75 }} /> : null}
      <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }} data-testid={`price-line-${line.id}`}>
        <Typography variant="body2" sx={{ color: line.tone ?? 'text.primary', fontWeight: line.strong ? 800 : 400 }}>
          {line.label}
        </Typography>
        <Typography variant="body2" sx={{ color: line.tone ?? 'text.primary', fontWeight: line.strong ? 800 : 600, whiteSpace: 'nowrap' }}>
          {line.amount}
        </Typography>
      </Stack>
    </Stack>
  );
}

/**
 * A quote, line by line — the live preview, the day drawer and an event-request
 * offer all draw it. `hostReads`: the reader is the host, so the payout line
 * names the venue rather than "You".
 */
export default function PriceBreakdownView({
  breakdown,
  hostReads = false,
}: Readonly<{ breakdown: PriceBreakdown; hostReads?: boolean }>) {
  const { t } = useTranslation();
  const { lines, included } = linesOf(t, breakdown, hostReads);
  const deposit: Line | null =
    breakdown.deposit > 0
      ? { id: 'deposit', label: t('venuePricing.breakdown.deposit'), amount: rupees(breakdown.deposit), tone: 'text.secondary' }
      : null;
  return (
    <Stack spacing={0.75} data-testid="price-breakdown" aria-live="polite">
      {lines.map((line) => (
        <LineRow key={line.id} line={line} />
      ))}
      {included.length > 0 && (
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, pt: 0.5 }} data-testid="price-included-title">
          {t('venuePricing.breakdown.includedTitle')}
        </Typography>
      )}
      {included.map((line) => (
        <LineRow key={line.id} line={line} />
      ))}
      {deposit && <LineRow line={deposit} />}
    </Stack>
  );
}
