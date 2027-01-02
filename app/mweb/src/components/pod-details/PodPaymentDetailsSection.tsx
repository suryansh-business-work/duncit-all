import { Box, Divider, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { AMOUNT_SX } from '../../utils/lineSx';

interface Props {
  amount: number;
  isFree: boolean;
  /** What every guest also pays at the venue; 0 when nothing is mandatory. */
  venueDue?: number;
  priceCompute: (amt: number) => {
    subtotal: number;
    fee: number;
    feePct: number;
    gst: number;
    gstPct: number;
    total: number;
    currency: string;
  };
}

export default function PodPaymentDetailsSection({
  amount,
  isFree,
  venueDue = 0,
  priceCompute,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const p = priceCompute(amount);
  const venueAmount = `${p.currency}${venueDue}`;
  if (isFree || !Number(amount)) {
    return (
      <Typography data-testid="pod-payment-free" variant="body2" sx={{
        color: "text.secondary"
      }}>
        {venueDue > 0
          ? t('mweb.podDetails.freeToJoinPayAtVenue', { vars: { amount: venueAmount } })
          : t('mweb.podDetails.freeToJoin')}
      </Typography>
    );
  }
  // No GST is charged while Duncit is not GST-registered: no tax line, no "inclusive of GST".
  const taxed = p.gstPct > 0;
  return (
    <Box data-testid="pod-payment-details-section">
      {taxed && (
        <>
          <Stack
            direction="row"
            sx={{
              justifyContent: "space-between",
              py: 0.5
            }}>
            <Typography variant="body2" sx={{
              color: "text.secondary"
            }}>
              {t('mweb.checkout.gst', { vars: { pct: p.gstPct } })}
            </Typography>
            <Typography data-testid="pod-payment-gst" variant="body2" sx={{ ...AMOUNT_SX, fontWeight: 500 }}>
              {`${p.currency}${p.gst.toFixed(2)}`}
            </Typography>
          </Stack>
          <Divider sx={{ my: 1 }} />
        </>
      )}
      <Stack
        direction="row"
        spacing={1}
        sx={{
          justifyContent: "space-between",
          py: 0.5
        }}>
        {/*
          Per SEAT, and it has to say so. This prices one ticket, while the
          button on the same screen prices however many the seat picker holds —
          calling this "Total payable" put two different totals in front of the
          buyer and only one of them was what they would be charged.
        */}
        <Typography variant="subtitle2" sx={{
          fontWeight: 700
        }}>
          {t('mweb.podDetails.pricePerSeat')}
        </Typography>
        <Typography data-testid="pod-payment-total" variant="subtitle2" sx={{ ...AMOUNT_SX, fontWeight: 700 }}>
          {p.currency}
          {p.total.toFixed(2)}
        </Typography>
      </Stack>
      {taxed && (
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            display: 'block',
            mt: 1
          }}>
          {t('mweb.podDetails.inclusiveOfGst')}
        </Typography>
      )}
      {venueDue > 0 && (
        <Typography data-testid="pod-payment-venue-due" variant="body2" sx={{ mt: 1 }}>
          {t('mweb.podDetails.plusPayAtVenue', { vars: { amount: venueAmount } })}
        </Typography>
      )}
    </Box>
  );
}
