import { useId } from 'react';
import { Box, Chip, Paper, Stack, Typography, type ChipProps } from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { agreementStateKey, type VenueAgreementView } from '@duncit/utils';
import { rupees } from '../../pricing/format';
import { offerTermsLabel } from '../format';
import OfferPayoutView from '../payout/OfferPayoutView';

interface Props {
  /** The agreement as the reader's side reads it (`VenueBookingOffer.agreement`, `Pod.my_venue_agreement`). */
  agreement: VenueAgreementView;
}

/** The state chip's colour: going ahead and booked are good news, cancelled is not, waiting for the cutoff is a heads-up. */
const stateColor = ({ outcome, min_paid_guests }: Pick<VenueAgreementView, 'outcome' | 'min_paid_guests'>): ChipProps['color'] => {
  if (outcome === 'CANCELLED') return 'error';
  if (outcome === 'CONFIRMED' || !min_paid_guests) return 'success';
  return 'warning';
};

/**
 * "Terms agreed": both sides agreed (or the venue's auto-accept took it), the
 * few numbers that matter — what the venue costs, the ticket, the paid guests
 * from the go-ahead point to every seat — the go-ahead rule at the booking
 * cutoff, the reader's own payout (private), where it stands, and the contract
 * PDF in a new tab. The server already sent the same PDF by email and WhatsApp.
 */
export default function VenueAgreementCard({ agreement }: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat({ timeZoneAware: true });
  const headingId = useId();
  const cutoff = agreement.booking_cutoff_at ? fmt.formatDateTime(agreement.booking_cutoff_at) : null;
  const rows: [string, string][] = [
    [t('availability.agreement.venueCost'), offerTermsLabel(t, agreement.model, agreement.rate)],
    [t('availability.agreement.ticket'), rupees(agreement.ticket_price)],
    [
      t('availability.agreement.guests'),
      t('availability.agreement.guestsRange', { vars: { min: agreement.confirm_at_paid_guests, max: agreement.max_paid_guests } }),
    ],
  ];
  if (cutoff) rows.push([t('availability.agreement.cutoff'), cutoff]);
  const rule =
    agreement.min_paid_guests && cutoff
      ? t('availability.agreement.rule', { vars: { count: agreement.min_paid_guests, cutoff } })
      : t('availability.agreement.noRule');
  const payout = {
    side: agreement.side,
    min: { paid_guests: agreement.confirm_at_paid_guests, amount: agreement.payout_min },
    max: { paid_guests: agreement.max_paid_guests, amount: agreement.payout_max },
  };

  return (
    <Paper component="section" variant="outlined" aria-labelledby={headingId} sx={{ p: 1.5 }} data-testid="venue-agreement">
      <Stack spacing={1.25}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <HandshakeOutlinedIcon color="success" fontSize="small" aria-hidden />
          <Typography id={headingId} component="h3" variant="subtitle1" sx={{ fontWeight: 800, flex: 1 }}>
            {t('availability.agreement.title')}
          </Typography>
          <Chip size="small" color={stateColor(agreement)} label={t(agreementStateKey(agreement))} data-testid="venue-agreement-state" />
        </Stack>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('availability.agreement.number', { vars: { no: agreement.agreement_no } })}
        </Typography>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Chip size="small" variant="outlined" color="success" icon={<CheckCircleRoundedIcon />} label={t('availability.agreement.hostAgreed')} />
          <Chip size="small" variant="outlined" color="success" icon={<CheckCircleRoundedIcon />} label={t('availability.agreement.venueAgreed')} />
        </Stack>
        {agreement.auto_accepted && (
          <Typography variant="body2" data-testid="venue-agreement-auto">
            {t('availability.agreement.autoAccepted')}
          </Typography>
        )}
        <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 0.5 }}>
          {rows.map(([label, value]) => (
            <Box key={label} sx={{ display: 'contents' }}>
              <Typography component="dt" variant="body2" sx={{ color: 'text.secondary' }}>
                {label}
              </Typography>
              <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 700 }}>
                {value}
              </Typography>
            </Box>
          ))}
        </Box>
        <Typography variant="body2" data-testid="venue-agreement-rule">
          {rule}
        </Typography>
        <OfferPayoutView payout={payout} minPaidGuests={agreement.side === 'HOST' ? agreement.min_paid_guests : null} />
        {agreement.pdf_url && (
          <DuncitButton
            component="a"
            href={agreement.pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            variant="outlined"
            startIcon={<PictureAsPdfOutlinedIcon />}
            sx={{ alignSelf: 'flex-start' }}
            data-testid="venue-agreement-pdf"
          >
            {t('availability.agreement.viewPdf')}
          </DuncitButton>
        )}
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('availability.agreement.sent')}
        </Typography>
      </Stack>
    </Paper>
  );
}
