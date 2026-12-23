import type { CrmEntityType } from '@duncit/gql-types';
import { useTranslation } from '../i18n';
import LinkedMeetingsPanel from './LinkedMeetingsPanel';

export interface LeadMeetingsPanelProps {
  /** The lead's type (VENUE_LEAD, HOST_LEAD…). */
  entityType: CrmEntityType;
  entityId: string;
  /** The lead's name: the label the meeting keeps. */
  label: string;
  basePath?: string;
}

/** A CRM lead's Meetings tab: the note taker meetings about this lead, and Send note taker about it. */
export default function LeadMeetingsPanel({ entityType, entityId, label, basePath }: Readonly<LeadMeetingsPanelProps>) {
  const { t } = useTranslation();
  return (
    <LinkedMeetingsPanel
      source="CRM"
      link={{ kind: 'CRM_LEAD', entity_type: entityType, entity_id: entityId, label }}
      basePath={basePath}
      heading={t('notetaker.linked.title')}
      hint={t('notetaker.linked.subtitle', { vars: { label } })}
    />
  );
}
