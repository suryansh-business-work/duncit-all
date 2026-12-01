import type { Translate } from '@/i18n/fallback';

interface Details {
  mobile: string;
  waDigits: string;
  email: string;
}

export interface MissingDetails {
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
}

/** Why Call, WhatsApp or Email is off, in the portal's words; null for one that works. */
export const missingDetails = (
  { mobile, waDigits, email }: Details,
  t: Translate,
): MissingDetails => ({
  phone: mobile ? null : t('crm.leadDetail.noPhone'),
  whatsapp: waDigits ? null : t('crm.leadDetail.noWhatsapp'),
  email: email ? null : t('crm.leadDetail.noEmailOnFile'),
});

/** "Call: No phone number on file" for an action that is off, otherwise what it does. */
export const actionLabel = (label: string, missing: string | null, does?: string) =>
  missing ? `${label}: ${missing}` : does;
