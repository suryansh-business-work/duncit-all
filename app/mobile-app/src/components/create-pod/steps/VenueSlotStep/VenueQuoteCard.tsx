import { Spinner, Text, XStack, YStack } from 'tamagui';
import { formatStatementMoney, parseApiError, venueQuoteLines } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { IncludedLines } from '@/components/venue-pricing/IncludedLines';
import { useTranslation } from '@/hooks/useTranslation';
import type { OfferPayoutAnswer } from '@/hooks/useOfferPayout';
import type { HostVenueQuote } from '@/hooks/useOfferQuote';
import type { SettledQueryState } from '@/hooks/useSettledQuery';
import { QuoteRangeRows } from './QuoteRangeRows';

export interface VenueQuoteState {
  quote: HostVenueQuote | null;
  /** The same offer priced at the venue's minimum guests (absent or null: none asked). */
  quoteMin?: HostVenueQuote | null;
  /** Why the offer cannot be sent, as the server put it. */
  message?: string | null;
  loading: boolean;
  error: unknown;
  /** Create Pod's offer: the host's own payout with the ticket price and minimum paid guests typed. */
  payout?: SettledQueryState<OfferPayoutAnswer> | null;
}

interface Props extends VenueQuoteState {
  currencySymbol: string;
  /** A free venue: the venue is paid nothing, so no money is quoted — only that it still answers. */
  free?: boolean;
  /** The pod sells no ticket, so nothing is said about paying the venue from ticket money. */
  podFree?: boolean;
}

function Row({
  label,
  value,
  strong = false,
}: Readonly<{ label: string; value: string; strong?: boolean }>) {
  return (
    <XStack justifyContent="space-between" gap={12}>
      <Text
        flex={1}
        fontSize={13}
        fontWeight={strong ? '700' : '400'}
        color={strong ? '$color' : '$muted'}
      >
        {label}
      </Text>
      <Text fontSize={13} fontWeight={strong ? '700' : '500'} color="$color">
        {value}
      </Text>
    </XStack>
  );
}

/**
 * The host's offer, priced exactly as the server quoted it: what the venue
 * receives and what it costs the pod as a range from the venue's minimum
 * guests to the pod's spots (when those differ), then the breakdown at the
 * spots — the offered base, each of the venue's price rules, any min-spend
 * top-up, its fees, and the taxes and Duncit's fee where they are added on top
 * — then, under the total, the parts the price already includes and what the
 * venue receives after them — or why the offer cannot be
 * sent. A free venue reads that it is paid nothing and still accepts or
 * declines, in place of the money. Read-only: the host changes the offer, not
 * the price. mWeb twin: VenueQuoteCard.
 */
export function VenueQuoteCard({
  quote,
  quoteMin = null,
  message,
  loading,
  error,
  currencySymbol,
  free = false,
  podFree = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const money = (value: number) => formatStatementMoney(value, currencySymbol);

  if (error) {
    return (
      <Text testID="create-pod-quote-error" role="alert" fontSize={13} color="$danger">
        {parseApiError(error) || t('mweb.createPod.quoteFailed')}
      </Text>
    );
  }
  if (message) {
    return (
      <Text testID="create-pod-offer-problem" role="alert" fontSize={13} color="$warning">
        {message}
      </Text>
    );
  }
  if (free) {
    return (
      <SurfaceCard gap={8} testID="create-pod-venue-quote-free">
        <Text fontSize={14} fontWeight="700" color="$color">
          {t('mweb.createPod.quoteTitle')}
        </Text>
        <Text fontSize={13} color="$muted">
          {t('mweb.createPod.offer.freeQuote')}
        </Text>
      </SurfaceCard>
    );
  }
  if (!quote) {
    return loading ? <Spinner color="$primary" aria-label={t('mweb.a11y.loading')} /> : null;
  }
  const { lines, included, total, deposit } = venueQuoteLines(quote, money);
  return (
    <SurfaceCard gap={8} testID="create-pod-venue-quote">
      <Text fontSize={14} fontWeight="700" color="$color">
        {t('mweb.createPod.quoteTitle')}
      </Text>
      <QuoteRangeRows quote={quote} quoteMin={quoteMin} money={money} />
      {lines.map((line) => (
        <Row
          key={line.id}
          label={line.label ?? t(line.labelKey, { vars: line.vars })}
          value={money(line.amount)}
        />
      ))}
      <YStack height={1} backgroundColor="$borderColor" />
      <Row label={t('mweb.createPod.quote.total')} value={money(total)} strong />
      <IncludedLines lines={included} money={money} testID="create-pod-venue-quote-included" />
      {deposit > 0 ? (
        <Text fontSize={12} color="$muted">
          {t('mweb.createPod.quote.deposit', { vars: { amount: money(deposit) } })}
        </Text>
      ) : null}
      {/* A free pod has no ticket money to settle the venue from. */}
      {podFree ? null : (
        <Text fontSize={12} color="$muted">
          {t('mweb.createPod.quoteHint')}
        </Text>
      )}
    </SurfaceCard>
  );
}
