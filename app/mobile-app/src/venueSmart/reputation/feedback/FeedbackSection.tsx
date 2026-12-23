import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { VenueComplaintStatus } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { LoadStates } from '../../devices/LoadStates';
import { useVenueSmartFlags } from '../../shared/useVenueSmartFlags';
import { HelpLine, StarFilter } from '../parts';
import {
  useOwnerFeedback,
  useReputationSettings,
  type FeedbackFilters,
  type FeedbackItem,
  type FeedbackPage,
} from '../useReputation';
import { FeedbackCard } from './FeedbackCard';

const ALL = 'ALL';
const COMPLAINT_CHOICES = [ALL, ...Object.values(VenueComplaintStatus)] as const;
type ComplaintChoice = (typeof COMPLAINT_CHOICES)[number];

/** Page N of M, with Previous and Next where there is somewhere to go. */
function Pager({ page, onPage }: Readonly<{ page: FeedbackPage; onPage: (next: number) => void }>) {
  const { t } = useTranslation();
  const pages = Math.max(1, Math.ceil(page.total / page.page_size));
  return (
    <XStack alignItems="center" justifyContent="space-between" gap={8}>
      <DuncitButton
        testID="reputation-feedback-previous"
        label={t('venueReputation.feedback.previous')}
        variant="outline"
        size="sm"
        disabled={page.page <= 1}
        onPress={() => onPage(page.page - 1)}
      />
      <Text testID="reputation-feedback-page" fontSize={13} color="$muted">
        {t('venueReputation.feedback.page', { vars: { page: page.page, pages } })}
      </Text>
      <DuncitButton
        testID="reputation-feedback-next"
        label={t('venueReputation.feedback.next')}
        variant="outline"
        size="sm"
        disabled={page.page >= pages}
        onPress={() => onPage(page.page + 1)}
      />
    </XStack>
  );
}

interface ListProps {
  venueId: string;
  page: FeedbackPage;
  aiOn: boolean;
  /** The page with a complaint changed in place. */
  onPage: (next: FeedbackPage) => void;
  onGoTo: (page: number) => void;
}

/** One page of feedback cards, or the empty line, and the pager. */
function FeedbackList({ venueId, page, aiOn, onPage, onGoTo }: Readonly<ListProps>) {
  const { t } = useTranslation();
  const changed = (item: FeedbackItem) =>
    onPage({ ...page, items: page.items.map((each) => (each.id === item.id ? item : each)) });
  return (
    <YStack gap={12}>
      {page.items.length === 0 ? (
        <HelpLine testID="reputation-feedback-empty" text={t('venueReputation.feedback.empty')} />
      ) : null}
      {page.items.map((item) => (
        <FeedbackCard key={item.id} venueId={venueId} item={item} aiOn={aiOn} onChanged={changed} />
      ))}
      <Pager page={page} onPage={onGoTo} />
    </YStack>
  );
}

/** Duncit feedback on the venue, newest first, filtered by stars or complaint, with each complaint's handling. */
export function FeedbackSection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const [filters, setFilters] = useState<FeedbackFilters>({
    rating: null,
    complaint: null,
    page: 1,
  });
  const feedback = useOwnerFeedback(venueId, filters);
  const settings = useReputationSettings(venueId);
  const aiOn = isOn(VENUE_SMART_FLAGS.REPUTATION_AI) && settings.data?.ai_enabled === true;

  return (
    <YStack gap={12}>
      <StarFilter
        testID="reputation-feedback-rating"
        label={t('venueReputation.feedback.rating')}
        allLabel={t('venueReputation.feedback.allRatings')}
        value={filters.rating}
        onChange={(rating) => setFilters((now) => ({ ...now, rating, page: 1 }))}
      />
      <StatementChoice<ComplaintChoice>
        testID="reputation-feedback-complaint"
        label={t('venueReputation.feedback.complaint')}
        options={COMPLAINT_CHOICES.map((value) => ({
          value,
          label:
            value === ALL
              ? t('venueReputation.feedback.allFeedback')
              : t(`venueReputation.feedback.complaintStatus.${value}`),
        }))}
        value={filters.complaint ?? ALL}
        onChange={(next) =>
          setFilters((now) => ({ ...now, complaint: next === ALL ? null : next, page: 1 }))
        }
      />
      <LoadStates state={feedback} testID="reputation-feedback">
        {feedback.data ? (
          <FeedbackList
            venueId={venueId}
            page={feedback.data}
            aiOn={aiOn}
            onPage={feedback.setData}
            onGoTo={(page) => setFilters((now) => ({ ...now, page }))}
          />
        ) : null}
      </LoadStates>
    </YStack>
  );
}
