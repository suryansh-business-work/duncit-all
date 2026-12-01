import type { Translate } from '@duncit/forms/schemas';

import type { LeadKind } from '@/features/leads/leadKinds';
import { kindValues } from './values';

/** The boxes of one row of a list field, by their copy keys. */
const ROW_FIELDS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  contacts: {
    name: 'shell.common.name',
    role: 'crm.forms.roleDesignation',
    mobile_number: 'crm.forms.mobileNumber',
    whatsapp_number: 'crm.forms.whatsappNumber',
    email: 'shell.common.email',
  },
  services_offered: {
    custom_name: 'crm.forms.customServiceName',
    description: 'crm.forms.serviceDescription',
  },
  social_links: {
    name: 'crm.forms.socialLinkName',
    url: 'crm.forms.socialLinkUrl',
  },
};

const rowLabel = (root: string, label: string, n: number, t: Translate): string => {
  if (root !== 'contacts') return `${label} ${n}`;
  return n === 1 ? t('crmApp.editor.primaryContact') : t('crmApp.editor.contactN', { vars: { n } });
};

/** What the form calls the field at this error path ("contacts[1].email" → "Contact 2: Email"). */
export function issueLabel(kind: LeadKind, path: string, t: Translate): string {
  const [root = '', index, leaf] = path.split(/[.[\]]/).filter(Boolean);
  const labelKey = kindValues(kind).find((value) => value.name === root)?.labelKey;
  const label = labelKey ? t(labelKey) : root;
  const n = Number(index) + 1;
  // A list's own error ("Up to 20 social links") sits under `root`, not under a row.
  if (Number.isNaN(n)) return label;
  const row = rowLabel(root, label, n, t);
  const leafKey = leaf ? ROW_FIELDS[root]?.[leaf] : undefined;
  return leafKey ? `${row}: ${t(leafKey)}` : row;
}
