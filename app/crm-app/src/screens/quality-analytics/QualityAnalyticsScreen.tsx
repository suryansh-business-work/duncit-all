import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { crmIsEmptyAnalytics } from '@duncit/utils';

import { usePullRefresh } from '@/components/list-controls';
import { EmptyState } from '@/components/mobile/EmptyState';
import { SelectChip } from '@/components/mobile/SelectChip';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { LEAD_KINDS, type LeadKind } from '@/features/leads/leadKinds';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { CrmAppQualityAnalyticsDocument } from '@/graphql/leadQuality';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { QualityCharts } from './QualityCharts';
import { QualityLists } from './QualityLists';
import { QualityOverview } from './QualityOverview';
import { QualityResearch } from './QualityResearch';

const ALL = 'ALL';
type Choice = typeof ALL | LeadKind;
const CHOICES: readonly Choice[] = [ALL, ...LEAD_KINDS];

/** One lead type's analytics, or every type's. Mounted fresh per type, so one type never shows another's numbers. */
function TypeAnalytics({ choice }: Readonly<{ choice: Choice }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const variables = useMemo(() => ({ entity_type: choice === ALL ? null : choice }), [choice]);
  const { data, loading, error, refetch } = useGqlQuery(CrmAppQualityAnalyticsDocument, variables, {
    fallbackError: t('crmApp.common.loadFailed'),
  });
  const pull = usePullRefresh(refetch, 'crm-app/QualityAnalytics');
  const analytics = data?.crmLeadQualityAnalytics;
  const empty = analytics ? crmIsEmptyAnalytics(analytics) : false;

  return (
    <ScrollView
      contentContainerStyle={{ padding: MOBILE.gutter, gap: 12 }}
      refreshControl={<RefreshControl {...pull} tintColor={theme.accentText?.val} />}
      testID="analytics-scroll"
    >
      {analytics ? null : <StateView loading={loading && !error} error={error} onRetry={refetch} />}
      {analytics && error ? (
        <StatusBox tone="danger" message={error} testID="analytics-error" />
      ) : null}
      {analytics && empty ? (
        <EmptyState
          icon="insights"
          title={t('crm.leadQualityAnalytics.emptyTitle')}
          body={t('crm.leadQualityAnalytics.emptyBody')}
          testID="analytics-empty"
        />
      ) : null}
      {analytics && !empty ? (
        <YStack gap="$3">
          <Text color="$muted" fontSize="$2">
            {t('crm.leadQualityAnalytics.generatedAt', {
              vars: { date: displayDateTime(analytics.generated_at) },
            })}
          </Text>
          <QualityOverview stats={analytics.by_type} />
          <QualityCharts data={analytics} />
          <QualityLists data={analytics} />
          <QualityResearch data={analytics} />
        </YStack>
      ) : null}
    </ScrollView>
  );
}

/**
 * CRM › Quality Analytics: how CRM leads score with the published Lead Quality
 * model — for every lead type or one — from the scores stored on the leads.
 * Nothing here is estimated; an empty type says so instead of showing zeros.
 */
export function QualityAnalyticsScreen() {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<Choice>(ALL);
  return (
    <YStack flex={1} backgroundColor="$background">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: MOBILE.gutter, paddingVertical: 8 }}
      >
        <XStack gap="$2" role="radiogroup" aria-label={t('crm.leadResearch.leadType')}>
          {CHOICES.map((c) => (
            <SelectChip
              key={c}
              label={c === ALL ? t('crm.leadQualityAnalytics.allTypes') : t(`crmApp.kind.${c}`)}
              onPress={() => setChoice(c)}
              selected={choice === c}
              testID={`analytics-type-${c}`}
            />
          ))}
        </XStack>
      </ScrollView>
      <TypeAnalytics key={choice} choice={choice} />
    </YStack>
  );
}
