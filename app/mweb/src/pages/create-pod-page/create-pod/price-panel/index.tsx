import { Alert, Card, CircularProgress, Stack, Typography } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { buildEarningsStatement, formatStatementMoney } from '@duncit/utils';
import { EarningsSplitView } from '@duncit/ui';
import SectionHeader from '../../../../components/SectionHeader';
import { usePricing } from '../../../../hooks/usePricing';
import { useTranslation } from '../../../../i18n/useTranslation';
import type { EarningsPreview } from './useEarningsPreview';
import CommissionOfferNote from './CommissionOfferNote';
import EarningsRange from './EarningsRange';

export { POTENTIAL_POD_EARNINGS, SUGGESTED_TICKET_PRICES } from './queries';
export { useEarningsPreview, type EarningsPreview } from './useEarningsPreview';
export { default as TicketPriceField } from './TicketPriceField';
export { default as FreePodNote } from './FreePodNote';

interface Props {
  preview: EarningsPreview;
}

/**
 * The host's final calculation for a pod. The server owns every number: it
 * bills PAYABLE spots (total − 1, because the host's own seat is free) and
 * deducts the venue's fixed slot price once for the pod — not once per booking —
 * matching how the pod is actually settled. The collection is split five ways
 * with the host's own earning first — the same view as the native twin and
 * every portal's pod page.
 */
export default function PricePanel({ preview }: Readonly<Props>) {
  const { currency } = usePricing();
  const { t } = useTranslation();
  const { podAmount, noOfSpots, projection, loading, stale, hasVenue, venueShortfall } = preview;
  const w = projection?.waterfall;

  // ONE currency format everywhere on the card: ₹X,XXX.XX (en-IN grouping).
  const fmt = (value: number) => formatStatementMoney(value, currency);

  const breakdown = () => {
    if (podAmount <= 0 || noOfSpots <= 0) {
      return (
        <Typography variant="caption" sx={{
          color: "text.secondary"
        }}>
          {t('mweb.createPod.previewPrompt')}
        </Typography>
      );
    }
    // A 1-spot pod is the host's own free seat — there is nothing to bill.
    if (noOfSpots === 1) {
      return (
        <Typography variant="caption" data-testid="price-panel-host-only" sx={{
          color: "text.secondary"
        }}>
          {t('mweb.createPod.hostOnlyPod')}
        </Typography>
      );
    }
    // During the debounce window the previous waterfall would render beside
    // labels built from the live inputs — treat it as loading instead.
    if (!w || !projection || stale) {
      return loading || stale ? <CircularProgress aria-label={t('mweb.a11y.loading')} size={18} /> : null;
    }
    // Every number below is a server waterfall value — the statement builder
    // only groups them and spells out the formulas.
    const statement = buildEarningsStatement(w, { has_venue: hasVenue, symbol: currency, t });
    return (
      <Stack spacing={1.25}>
        <Stack spacing={0.25}>
          <Stack direction="row" spacing={2} sx={{
            justifyContent: "space-between"
          }}>
            <Typography variant="body2" sx={{
              fontWeight: 600
            }}>
              {t('mweb.createPod.totalCollection', {
                vars: { price: fmt(podAmount), spots: projection.payable_spots },
              })}
            </Typography>
            <Typography
              variant="body2"
              sx={{
                fontWeight: 700,
                color: "success.main"
              }}>
              {fmt(w.amount)}
            </Typography>
          </Stack>
          <Typography variant="caption" data-testid="price-panel-included-gst" sx={{
            color: "text.secondary"
          }}>
            {statement.collection.included_gst_note}
          </Typography>
        </Stack>
        <CommissionOfferNote projection={projection} money={fmt} />
        <EarningsRange projection={projection} money={fmt} />
        <EarningsSplitView
          waterfall={w}
          symbol={currency}
          viewer="host"
          venueError={venueShortfall ? t('mweb.createPod.venueShortfall') : null}
        />
      </Stack>
    );
  };

  return (
    <Card sx={{ p: 2 }} data-testid="create-pod-price-panel">
      <Stack spacing={1.5}>
        <SectionHeader testId="create-pod-price-panel-header" title={t('mweb.createPod.potentialEarnings')} />
        {noOfSpots > 0 && (
          <Alert
            severity="success"
            icon={<InfoOutlinedIcon fontSize="small" />}
            sx={{ py: 0.25 }}
            data-testid="price-panel-host-free-note"
          >
            {t('mweb.createPod.hostFreeNote')}
          </Alert>
        )}
        {breakdown()}
        <Typography variant="caption" data-testid="price-panel-estimate-note" sx={{
          color: "text.secondary"
        }}>
          {t('mweb.createPod.earningsEstimateNote')}
        </Typography>
      </Stack>
    </Card>
  );
}
