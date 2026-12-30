import type { Translate } from '../../i18n/fallback';
import { useUserInfo } from '../../user-info/useUserInfo';

/** An account with no email address is sent its confirmation code on WhatsApp.
 * Native twin: hooks/useCodeGoesToWhatsapp. */
export function useCodeGoesToWhatsapp(): boolean {
  const { me } = useUserInfo();
  return Boolean(me) && !me?.email;
}

/** The deletion confirmation, by where the code goes. */
const SEALED = {
  email: { plain: 'mweb.account.deletion.confirmSealed', days: 'mweb.account.deletion.confirmSealedDays' },
  whatsapp: {
    plain: 'mweb.account.deletion.confirmSealedWhatsapp',
    days: 'mweb.account.deletion.confirmSealedDaysWhatsapp',
  },
} as const;

/** What the member agrees to: the account is sealed, and for how long when admin set it. */
export function sealedBody(t: Translate, byWhatsapp: boolean, days: number | null): string {
  const keys = SEALED[byWhatsapp ? 'whatsapp' : 'email'];
  return days === null ? t(keys.plain) : t(keys.days, { vars: { days } });
}
