import type { ReactNode } from 'react';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import MailOutlineIcon from '@mui/icons-material/MailOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { CircularProgress, Link, Stack, Typography } from '@mui/material';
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

/** One place the ticket goes: its icon, the address or number, and that it is verified. */
function Destination({ icon, value, testId }: Readonly<{ icon: ReactNode; value: string; testId: string }>) {
  const { t } = useTranslation();
  return (
    <Stack data-testid={testId} direction="row" spacing={1.5} sx={{ alignItems: 'center', minHeight: 32 }}>
      {icon}
      <Typography variant="body2" sx={{ flex: 1, minWidth: 0, wordBreak: 'break-word' }}>
        {value}
      </Typography>
      <CheckCircleRoundedIcon titleAccess={t('mweb.contactChange.verified')} fontSize="small" color="success" />
    </Stack>
  );
}

/** Which words head the card: email, WhatsApp, or both. */
const headingFor = (byEmail: boolean, byWhatsapp: boolean) => {
  if (byEmail && byWhatsapp) return 'mweb.checkout.ticketOnBoth';
  return byEmail ? 'mweb.checkout.ticketOnEmail' : 'mweb.checkout.ticketOnWhatsapp';
};

/** Where this pod ticket will be sent: every verified contact, with its icon. Shown once one contact is proved. */
export default function TicketCard({ gate, me, paying }: Readonly<Props>) {
  const { t } = useTranslation();
  const byEmail = Boolean(me.is_email_verified);
  const byWhatsapp = Boolean(me.whatsapp_verified_at);

  return (
    <Stack data-testid="pod-ticket-card" spacing={1} sx={{ p: 2, borderRadius: `${radii.lg}px`, bgcolor: 'action.hover' }}>
      <Typography variant="body2" sx={{ fontWeight: 700 }}>
        {t(headingFor(byEmail, byWhatsapp))}
      </Typography>
      {byEmail && <Destination testId="pod-ticket-email" icon={<MailOutlineIcon aria-hidden color="primary" />} value={me.email ?? ''} />}
      {byWhatsapp && (
        <Destination
          testId="pod-ticket-whatsapp"
          icon={<WhatsAppIcon aria-hidden color="success" />}
          value={[me.whatsapp_extension, me.whatsapp_number].filter(Boolean).join(' ')}
        />
      )}
      {gate.emailOnly && !byWhatsapp && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('mweb.checkout.emailOnlyNote')}
        </Typography>
      )}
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
