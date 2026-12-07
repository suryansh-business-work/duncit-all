import type { CrmServiceTargetKind } from '@duncit/utils';

import type { EditorField, EditorSection, StatusList } from './fields';

/** The sections and fields every lead kind has, as the portal's shared form sections (fields/*.tsx) draw them. */

export const superCategory = (hintKey: string): EditorField => ({
  name: 'super_category_id',
  type: 'superCategory',
  labelKey: 'crm.common.superCategory',
  hintKey,
  required: true,
});

/** Category and sub-category pickers (venue, host and ecomm leads). */
export const CATEGORIES: EditorField = {
  name: 'category_ids',
  type: 'categories',
  labelKey: 'crm.common.category',
  hintKey: 'crm.forms.optionalMultiple',
};

/** City and area from the admin Location list; only venue leads need a city. */
export const location = (required = false): EditorField => ({
  name: 'city',
  type: 'location',
  labelKey: 'crm.common.location',
  hintKey: 'crm.forms.locationHint',
  required,
});

export const website = (hintKey?: string): EditorField => ({
  name: 'website',
  type: 'link',
  labelKey: 'crm.common.website',
  hintKey,
  placeholderKey: 'crmApp.editor.websitePlaceholder',
});

export const INSTAGRAM: EditorField = {
  name: 'instagram_link',
  type: 'link',
  labelKey: 'crm.common.instagram',
  placeholderKey: 'crm.forms.instagramPlaceholder',
};

export const SOCIAL_LINKS: EditorField = {
  name: 'social_links',
  type: 'socialLinks',
  labelKey: 'crm.common.socialLinks',
};

export const TAGS: EditorField = {
  name: 'tags',
  type: 'tags',
  labelKey: 'crm.forms.tagsLabels',
  hintKey: 'crm.forms.optionalFreeTextLabelsForFiltering',
};

export const DYNAMIC: EditorField = {
  name: 'dynamic_values_json',
  type: 'dynamic',
  labelKey: 'crm.common.customFields2',
};

export const photo = (
  name: 'logo_url' | 'profile_photo_url',
  labelKey: string,
  folder: string,
  shape: 'circle' | 'square' = 'circle',
): EditorField => ({
  name,
  type: 'image',
  labelKey,
  hintKey: 'crm.forms.optionalPngJpgUpTo8mb',
  folder,
  shape,
});

export const contactsSection = (titleKey: string): EditorSection => ({
  id: 'contacts',
  titleKey,
  fields: [{ name: 'contacts', type: 'contacts', labelKey: titleKey }],
});

export const websiteSection = (hintKey?: string): EditorSection => ({
  id: 'website',
  titleKey: 'crm.common.website',
  fields: [website(hintKey)],
});

/** The Social step of venue, host, creator and community leads (ecomm's is inside its presence step). */
export const SOCIAL_SECTION: EditorSection = {
  id: 'social',
  titleKey: 'crm.common.social',
  fields: [INSTAGRAM, SOCIAL_LINKS],
};

export const servicesSection = (
  appliesTo: CrmServiceTargetKind,
  titleKey = 'shell.nav.servicesOffered',
): EditorSection => ({
  id: 'services',
  titleKey,
  fields: [
    {
      name: 'services_offered',
      type: 'services',
      labelKey: 'shell.nav.servicesOffered',
      appliesTo,
    },
  ],
});

export const DYNAMIC_SECTION: EditorSection = {
  id: 'dynamic',
  titleKey: 'crm.common.customFields2',
  fields: [DYNAMIC],
};

interface Tracking {
  titleKey: string;
  statuses: StatusList;
  /** Venue leads call their free text "remarks"; every other kind "notes". */
  notes: 'remarks' | 'notes';
  /** Fields above the shared ones (the host's intent score). */
  first?: EditorField[];
}

/** Where the lead stands: source, who owns it, status, priority, next follow-up and notes. */
export const trackingSection = ({
  titleKey,
  statuses,
  notes,
  first = [],
}: Tracking): EditorSection => ({
  id: 'tracking',
  titleKey,
  fields: [
    ...first,
    {
      name: 'lead_source',
      type: 'choice',
      labelKey: 'crm.forms.leadSource',
      list: 'lead_sources',
      allowNone: true,
    },
    { name: 'assigned_user_id', type: 'assignee', labelKey: 'crm.forms.assignedTo' },
    {
      name: 'lead_status',
      type: 'choice',
      labelKey: 'crm.forms.leadStatus',
      list: statuses,
      allowNone: false,
      required: true,
      // A lead only moves forward: the stages before its saved one are greyed out.
      forwardOnly: true,
    },
    {
      name: 'priority',
      type: 'choice',
      labelKey: 'crm.common.priority',
      list: 'priorities',
      allowNone: false,
      required: true,
    },
    { name: 'next_follow_up_date', type: 'followUp', labelKey: 'crm.forms.nextFollowUpDate' },
    {
      name: notes,
      type: 'multiline',
      labelKey: notes === 'remarks' ? 'crm.forms.remarks' : 'crm.forms.notesRemarks',
    },
  ],
});
