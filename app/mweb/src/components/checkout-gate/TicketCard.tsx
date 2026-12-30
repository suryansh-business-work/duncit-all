import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import { Box, CircularProgress, Link, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import type { CheckoutEligibilityMe } from './queries';
import type { ContactGate } from './useContactGate';

interface Props {
  gate: ContactGate;
  me: CheckoutEligibilityMe;
  /** The payment is being opened. */
  paying: boolean;
}

/** Where this pod ticket will be sent. Shown once one contact is proved. */
export default function TicketCard({ gate, me, paying }: Readonly<Props>) {
  const { t } = useTranslation();
  const byEmail = Boolean(me.is_email_verified);
  const byWhatsapp = Boolean(me.whatsapp_verified_at);
  const destination =
    (byEmail && me.email) || [me.whatsapp_extension, me.whatsapp_number].filter(Boolean).join(' ');
  let note = byEmail ? 'mweb.checkout.emailVerifiedNote' : 'mweb.checkout.whatsappVerifiedNote';
  if (gate.emailOnly && !byWhatsapp) note = 'mweb.checkout.emailOnlyNote';

  return (
    <Stack data-testid="pod-ticket-card" spacing={1} sx={{ p: 2, borderRadius: `${radii.lg}px`, bgcolor: 'action.hover' }}>
      <Stack direction="row" spacing={1.5}>
        <CheckCircleRoundedIcon aria-hidden fontSize="small" color="success" />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>
            {t('mweb.checkout.ticketGoesTo', { vars: { destination } })}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t(note)}
          </Typography>
        </Box>
      </Stack>
      {!byWhatsapp && !gate.emailOnly && (
        <Link
          component="button"
          type="button"
          data-testid="pod-want-whatsapp"
          variant="body2"
          onClick={gate.verifyWhatsapp}
          sx={{ alignSelf: 'flex-start', minHeight: 32, fontWeight: 700 }}
        >
          {t('mweb.checkout.wantWhatsapp')}
        </Link>
      )}
      {paying && (
        <Stack data-testid="pod-opening-payment" role="status" direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <CircularProgress size={16} aria-hidden />
          <Typography variant="caption">{t('mweb.checkout.openingPayment')}</Typography>
        </Stack>
      )}
    </Stack>
  );
}
