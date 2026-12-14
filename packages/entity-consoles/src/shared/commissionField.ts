import { commissionValue } from '@duncit/utils';
import { z } from 'zod';

type Translate = (key: string, opts?: { vars?: Record<string, string | number> }) => string;

/** An optional commission: empty follows the default, else 0–100. */
export const commissionField = (t: Translate, field: string) =>
  z.string().superRefine((text, ctx) => {
    const pct = commissionValue(text);
    if (pct === null) return;
    const fail = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (!Number.isFinite(pct)) fail(t('directory.venueEditor.errNumber', { vars: { field } }));
    else if (pct < 0) fail(t('directory.venueEditor.errMin', { vars: { field, min: 0 } }));
    else if (pct > 100) fail(t('directory.venueEditor.errMax', { vars: { field, max: 100 } }));
  });
