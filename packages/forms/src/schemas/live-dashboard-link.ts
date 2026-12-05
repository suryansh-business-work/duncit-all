import { z } from 'zod';

import type { Translate } from './translate';

/**
 * A share link to Admin › User Management › Real-Time Dashboard, made from the
 * dashboard's "Share link" dialog (Admin console). The server
 * (`liveLink.input.ts`) checks the same limits, which are exported here so the
 * two cannot drift:
 *
 *  - PUBLIC: anyone with the link sees the dashboard's totals (never a person).
 *  - PASSWORD: anyone with the link and the password.
 *  - SIGNED_IN: only staff signed in to a console with a dashboard role.
 *
 * Every link expires; revoking it ends every screen using it at once.
 */
export const LIVE_LINK_ACCESS = ['PUBLIC', 'PASSWORD', 'SIGNED_IN'] as const;
export type LiveLinkAccess = (typeof LIVE_LINK_ACCESS)[number];

export const LIVE_LINK_LABEL_MAX = 80;
export const LIVE_LINK_PASSWORD_MIN = 8;
export const LIVE_LINK_PASSWORD_MAX = 100;
/** The expiry choices the dialog offers, in days; the server accepts any whole number in [1, 90]. */
export const LIVE_LINK_EXPIRY_DAYS = [1, 7, 30, 90] as const;
export const LIVE_LINK_EXPIRY_MIN = 1;
export const LIVE_LINK_EXPIRY_MAX = 90;

export function makeLiveLinkSchema(t: Translate) {
  return z
    .object({
      label: z
        .string()
        .trim()
        .min(1, t('admin.liveUsers.share.validation.labelRequired'))
        .max(LIVE_LINK_LABEL_MAX, t('admin.liveUsers.share.validation.labelTooLong', { vars: { max: LIVE_LINK_LABEL_MAX } })),
      access: z.enum(LIVE_LINK_ACCESS),
      password: z.string(),
      confirm_password: z.string(),
      expires_in_days: z
        .number()
        .int()
        .min(LIVE_LINK_EXPIRY_MIN, t('admin.liveUsers.share.validation.expiry'))
        .max(LIVE_LINK_EXPIRY_MAX, t('admin.liveUsers.share.validation.expiry')),
    })
    .superRefine((data, ctx) => {
      if (data.access !== 'PASSWORD') return;
      if (data.password.length < LIVE_LINK_PASSWORD_MIN) {
        ctx.addIssue({
          code: 'custom',
          path: ['password'],
          message: t('admin.liveUsers.share.validation.passwordMin', { vars: { min: LIVE_LINK_PASSWORD_MIN } }),
        });
      } else if (data.password.length > LIVE_LINK_PASSWORD_MAX) {
        ctx.addIssue({
          code: 'custom',
          path: ['password'],
          message: t('admin.liveUsers.share.validation.passwordTooLong', { vars: { max: LIVE_LINK_PASSWORD_MAX } }),
        });
      }
      if (data.password !== data.confirm_password) {
        ctx.addIssue({ code: 'custom', path: ['confirm_password'], message: t('admin.liveUsers.share.validation.passwordsMismatch') });
      }
    });
}

export type LiveLinkValues = z.infer<ReturnType<typeof makeLiveLinkSchema>>;

export const liveLinkDefaults: LiveLinkValues = {
  label: '',
  access: 'SIGNED_IN',
  password: '',
  confirm_password: '',
  expires_in_days: 30,
};

/** Opening a PASSWORD link: the password, nothing more. */
export function makeLiveLinkUnlockSchema(t: Translate) {
  return z.object({
    password: z
      .string()
      .min(1, t('admin.liveUsers.unlock.validation.passwordRequired'))
      .max(LIVE_LINK_PASSWORD_MAX, t('admin.liveUsers.share.validation.passwordTooLong', { vars: { max: LIVE_LINK_PASSWORD_MAX } })),
  });
}

export type LiveLinkUnlockValues = z.infer<ReturnType<typeof makeLiveLinkUnlockSchema>>;

export const liveLinkUnlockDefaults: LiveLinkUnlockValues = { password: '' };
