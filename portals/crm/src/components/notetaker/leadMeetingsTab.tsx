import HearingIcon from '@mui/icons-material/Hearing';
import type { useTranslation } from '@duncit/shell';
import { LeadMeetingsPanel } from '@duncit/notetaker';
import type { CrmLeadEntityType } from '../../api/crm.types';
import type { LeadTab } from '../LeadTabs';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The "Meetings" tab of every lead: the note taker meetings about it, and Send note taker about it. */
export function leadMeetingsTab(entity: CrmLeadEntityType, leadId: string, leadName: string, t: Translate): LeadTab {
  return {
    value: 'meetings',
    label: t('notetaker.linked.tab'),
    icon: <HearingIcon fontSize="small" />,
    render: () => <LeadMeetingsPanel entityType={entity} entityId={leadId} label={leadName} />,
  };
}
