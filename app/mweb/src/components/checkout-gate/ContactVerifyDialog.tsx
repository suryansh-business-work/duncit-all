import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import ResponsiveDialog from '../ResponsiveDialog';
import EmailVerificationForm from '../../pages/profile-page/email-verification-form';
import ChangeContactDialog from '../../pages/account-page/contact-change/ChangeContactDialog';
import { useTranslation } from '../../i18n/useTranslation';
import WhatsappCodeStep from './WhatsappCodeStep';
import type { CheckoutEligibilityMe } from './queries';
import type { ContactGate, ContactSheet } from './useContactGate';

const TITLES: Record<ContactSheet, string> = {
  ASK: 'mweb.checkout.whatsappAskTitle',
  WHATSAPP_CODE: 'mweb.checkout.verifyOnWhatsapp',
  WHATSAPP_NUMBER: 'mweb.checkout.verifyOnWhatsapp',
  EMAIL: 'mweb.checkout.verifyMyEmail',
};

interface Props {
  gate: ContactGate;
  me: CheckoutEligibilityMe;
  sheet: ContactSheet;
}

/** The one dialog open over a checkout: the WhatsApp question, or the step that
 * proves a contact. */
export default function ContactVerifyDialog({ gate, me, sheet }: Readonly<Props>) {
  const { t } = useTranslation();
  // A dialling code on its own is not a number.
  const whatsapp = me.whatsapp_number
    ? [me.whatsapp_extension, me.whatsapp_number].filter(Boolean).join(' ')
    : '';

  // No address, or no number, to send a code to: the profile's own change flow
  // takes one and proves it.
  if (sheet === 'WHATSAPP_NUMBER' || (sheet === 'EMAIL' && !me.email)) {
    return (
      <ChangeContactDialog
        channel={sheet === 'EMAIL' ? 'EMAIL' : 'WHATSAPP'}
        snapshot={me}
        onClose={gate.close}
        onSaved={gate.verified}
      />
    );
  }

  return (
    <ResponsiveDialog open testId="contact-verify-dialog" maxWidth="xs" title={t(TITLES[sheet])} onClose={gate.close}>
      {sheet === 'ASK' && (
        <Stack spacing={1.5} sx={{ pb: 1 }}>
          {whatsapp && (
            <Typography data-testid="pod-whatsapp-number" sx={{ fontWeight: 700 }}>
              {whatsapp}
            </Typography>
          )}
          <DuncitButton data-testid="pod-whatsapp-yes" variant="contained" size="large" fullWidth onClick={gate.verifyWhatsapp}>
            {t('mweb.checkout.yesVerifyWhatsapp')}
          </DuncitButton>
          <DuncitButton data-testid="pod-whatsapp-no" variant="outlined" size="large" fullWidth onClick={gate.declineWhatsapp}>
            {t('mweb.checkout.noEmailOnly')}
          </DuncitButton>
        </Stack>
      )}
      {sheet === 'WHATSAPP_CODE' && (
        <WhatsappCodeStep destination={whatsapp} onVerified={gate.verified} onChangeNumber={gate.changeWhatsapp} />
      )}
      {sheet === 'EMAIL' && (
        <EmailVerificationForm email={me.email} verified={false} onVerified={gate.verified} autoSend />
      )}
    </ResponsiveDialog>
  );
}
