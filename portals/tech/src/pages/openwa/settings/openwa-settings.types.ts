import type { z } from 'zod';
import type { makeOpenWaSettingsSchema } from '@duncit/forms/schemas';
import type { Translate } from '../shared';

/** What the boxes hold before the shared rules read them (numbers may still be text). */
export type OpenWaSettingsInputValues = z.input<ReturnType<typeof makeOpenWaSettingsSchema>>;

/** A seat a role list may name, in words; a seat this console does not know is shown as it is. */
export function roleLabel(role: string, t: Translate): string {
  const labels: Record<string, string> = {
    TECH_MANAGER: t('openwa.settings.roleTech'),
    CRM_MANAGER: t('openwa.settings.roleCrm'),
    COMMUNICATIONS_MANAGER: t('openwa.settings.roleCommunications'),
  };
  return labels[role] ?? role;
}
