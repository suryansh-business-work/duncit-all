import { Text, XStack, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

import { HelpLine, Stars } from '../parts';
import type { FeedbackItem } from '../useReputation';
import { ComplaintForm } from './ComplaintForm';

type Complaint = NonNullable<FeedbackItem['complaint']>;

interface Props {
  venueId: string;
  item: FeedbackItem;
  aiOn: boolean;
  onChanged: (item: FeedbackItem) => void;
}

/** A complaint's state, who has it and the team's notes so far. */
function ComplaintState({ complaint, testID }: Readonly<{ complaint: Complaint; testID: string }>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const status = t(`venueReputation.feedback.complaintStatus.${complaint.status}`);
  return (
    <YStack testID={testID} gap={4} padding={12} borderRadius={16} backgroundColor="$soft">
      <Text fontSize={13} fontWeight="700" color="$danger">
        {`${t('venueReputation.feedback.complaint')}: ${status}`}
      </Text>
      {complaint.assignee ? (
        <HelpLine text={`${t('venueReputation.feedback.assignee')}: ${complaint.assignee}`} />
      ) : null}
      {complaint.notes.length > 0 ? (
        <YStack gap={2}>
          <Text fontSize={13} fontWeight="600" color="$color">
            {t('venueReputation.feedback.notes')}
          </Text>
          {complaint.notes.map((note) => (
            <HelpLine
              key={note.text + String(note.at)}
              text={note.at ? `${fmt.formatDateTime(note.at)} · ${note.text}` : note.text}
            />
          ))}
        </YStack>
      ) : null}
    </YStack>
  );
}

/** One Duncit feedback: the guest's first name, stars, words and ratings by category, then its complaint. */
export function FeedbackCard({ venueId, item, aiOn, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const testID = `reputation-feedback-${item.id}`;
  const stars = (count: number) => t('venueReputation.common.stars', { vars: { count } });
  return (
    <SurfaceCard testID={testID} gap={8}>
      <XStack alignItems="center" justifyContent="space-between" gap={8}>
        <Stars count={item.overall} />
        {item.complaint ? (
          <XStack
            paddingHorizontal={8}
            paddingVertical={2}
            borderRadius={999}
            borderWidth={1}
            borderColor="$danger"
          >
            <Text fontSize={12} fontWeight="600" color="$danger">
              {t('venueReputation.feedback.complaint')}
            </Text>
          </XStack>
        ) : null}
      </XStack>
      {item.comment ? (
        <Text fontSize={14} fontWeight="600" color="$color">
          {item.comment}
        </Text>
      ) : null}
      <XStack gap={8}>
        <Text flexShrink={1} fontSize={13} color="$muted">
          {item.customer_name || t('venueReputation.feedback.guest')}
        </Text>
        {item.created_at ? (
          <Text fontSize={13} color="$muted">
            {fmt.formatDate(item.created_at)}
          </Text>
        ) : null}
      </XStack>
      {item.categories.length > 0 ? (
        <HelpLine
          testID={`${testID}-categories`}
          text={item.categories
            .map(
              (row) => `${t(`venueReputation.categories.${row.category}`)}: ${stars(row.rating)}`,
            )
            .join(' · ')}
        />
      ) : null}
      <HelpLine
        text={t(
          item.follow_up_consent
            ? 'venueReputation.feedback.followUpOk'
            : 'venueReputation.feedback.noFollowUp',
        )}
      />
      {item.complaint ? (
        <>
          <ComplaintState complaint={item.complaint} testID={`${testID}-complaint`} />
          <ComplaintForm
            venueId={venueId}
            feedbackId={item.id}
            complaint={item.complaint}
            aiOn={aiOn}
            onChanged={onChanged}
          />
        </>
      ) : null}
    </SurfaceCard>
  );
}
