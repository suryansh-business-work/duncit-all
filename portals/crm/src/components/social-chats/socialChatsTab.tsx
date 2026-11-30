import type { useTranslation } from '@duncit/shell';
import QuestionAnswerIcon from '@mui/icons-material/QuestionAnswer';
import type { CrmLeadEntityType } from '../../api/crm.types';
import type { LeadTab } from '../LeadTabs';
import { LeadDetailCard } from '../LeadDetailCard';
import SocialChatsSection from './SocialChatsSection';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The "Chats" tab every lead detail page ends with. */
export function socialChatsTab(entity: CrmLeadEntityType, leadId: string, t: Translate): LeadTab {
  return {
    value: 'chats',
    label: t('socialChats.tab'),
    icon: <QuestionAnswerIcon fontSize="small" />,
    render: () => (
      <LeadDetailCard title={t('socialChats.title')} subtitle={t('socialChats.subtitle')} icon={<QuestionAnswerIcon color="primary" />}>
        <SocialChatsSection subject={entity} id={leadId} />
      </LeadDetailCard>
    ),
  };
}
