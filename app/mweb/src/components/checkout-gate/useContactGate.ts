import { useRef, useState } from 'react';
import { logs } from '@duncit/logs';
import { useCheckoutEligibility } from './useCheckoutEligibility';

export type ContactSheet = 'ASK' | 'WHATSAPP_CODE' | 'WHATSAPP_NUMBER' | 'EMAIL';

/**
 * The contact side of one checkout. A verified email or WhatsApp number is
 * enough to pay. On a pod booking, somebody with only the email is asked once,
 * at Pay, whether they want the ticket on WhatsApp too; the payment waiting on
 * that answer runs as soon as it is given. Native twin:
 * components/checkout/pod-contact/usePodContactGate.
 */
export function useContactGate(pod: boolean) {
  const { me, missing, refetch } = useCheckoutEligibility();
  const [sheet, setSheet] = useState<ContactSheet | null>(null);
  const [emailOnly, setEmailOnly] = useState(false);
  const waiting = useRef<(() => void) | null>(null);

  const resume = () => {
    const pay = waiting.current;
    waiting.current = null;
    pay?.();
  };

  return {
    pod,
    me,
    sheet,
    emailOnly,
    blocked: missing.length > 0,
    beforePay: (pay: () => void) => {
      const ask = pod && me?.is_email_verified && !me.whatsapp_verified_at && !emailOnly;
      if (!ask) {
        pay();
        return;
      }
      waiting.current = pay;
      setSheet('ASK');
    },
    verifyWhatsapp: () => setSheet(me?.whatsapp_number ? 'WHATSAPP_CODE' : 'WHATSAPP_NUMBER'),
    changeWhatsapp: () => setSheet('WHATSAPP_NUMBER'),
    verifyEmail: () => setSheet('EMAIL'),
    declineWhatsapp: () => {
      setEmailOnly(true);
      setSheet(null);
      resume();
    },
    /** Closing without verifying drops the payment that was waiting. */
    close: () => {
      waiting.current = null;
      setSheet(null);
    },
    verified: () => {
      setSheet(null);
      refetch().catch((error: unknown) => logs.mWeb.warn('useContactGate', 'refetch', { error }));
      resume();
    },
  };
}

export type ContactGate = ReturnType<typeof useContactGate>;
