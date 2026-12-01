import { useTranslation } from '@/hooks/useTranslation';
import { SocialChats } from './chats/SocialChats';
import { DetailCard } from './parts/DetailCard';
import type { LeadTabProps } from './parts/tabTypes';

/** The portal's Chats tab: the social direct messages matched to the lead, for every kind. */
export function ChatsTab({ kind, id }: Readonly<LeadTabProps>) {
  const { t } = useTranslation();
  return (
    <DetailCard
      title={t('socialChats.title')}
      subtitle={t('socialChats.subtitle')}
      icon="question-answer"
      testID="lead-chats-tab"
    >
      <SocialChats subject={kind} id={id} />
    </DetailCard>
  );
}
