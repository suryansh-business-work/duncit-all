import { useRef, useState } from 'react';

import { useMeStore } from '@/stores/me.store';
import { fireAndForget } from '@/utils/fire-and-forget';

export type PodContactSheetName = 'ASK' | 'WHATSAPP_CODE' | 'WHATSAPP_NUMBER' | 'EMAIL';

type Pay = () => void | Promise<void>;

/**
 * Where a pod ticket goes. A verified email or WhatsApp number is enough to
 * pay; somebody with only the email is asked once, at Pay, whether they want it
 * on WhatsApp too. A payment waiting on that answer runs as soon as it is given.
 */
export function usePodContactGate() {
  const me = useMeStore((s) => s.data?.me ?? null);
  const [sheet, setSheet] = useState<PodContactSheetName | null>(null);
  const [emailOnly, setEmailOnly] = useState(false);
  const waiting = useRef<Pay | null>(null);

  const resume = async () => {
    const pay = waiting.current;
    waiting.current = null;
    await pay?.();
  };

  return {
    me,
    sheet,
    emailOnly,
    beforePay: async (pay: Pay) => {
      const ask = me?.is_email_verified && !me.whatsapp_verified_at && !emailOnly;
      if (!ask) {
        await pay();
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
      fireAndForget(resume());
    },
    /** Closing without verifying drops the payment that was waiting. */
    close: () => {
      waiting.current = null;
      setSheet(null);
    },
    verified: () => {
      setSheet(null);
      fireAndForget(useMeStore.getState().refetch());
      fireAndForget(resume());
    },
  };
}

export type PodContactGate = ReturnType<typeof usePodContactGate>;
