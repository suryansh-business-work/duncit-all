import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { CRM_DISCOVERY_STATS, CRM_SOURCE_KIND_KEY, crmLabelOf } from '@duncit/utils';

import { StatGrid } from '@/components/StatGrid';
import { ToneChip } from '@/components/ToneChip';
import { MOBILE, RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import type { DiscoveryJob } from './research.types';

interface Props {
  job: DiscoveryJob;
}

/** Qualifying new leads found of the number asked for. */
export function JobProgress({ job }: Readonly<Props>) {
  const { t } = useTranslation();
  const share = job.total > 0 ? Math.min(1, job.succeeded / job.total) : 0;
  const text = t('crm.leadResearch.jobProgress', {
    vars: { found: job.succeeded, total: job.total },
  });
  return (
    <YStack
      gap="$1"
      accessible
      role="progressbar"
      aria-label={t('crm.leadResearch.progressLabel')}
      aria-valuetext={text}
    >
      <Text fontSize="$2">{text}</Text>
      <XStack height={8} borderRadius={RADII.pill} backgroundColor="$soft" overflow="hidden">
        <YStack width={`${share * 100}%`} backgroundColor="$accentText" />
      </XStack>
    </YStack>
  );
}

/** Every count the discovery keeps, each with its name. */
export function JobStats({ job }: Readonly<Props>) {
  const { t } = useTranslation();
  const counts = CRM_DISCOVERY_STATS.map(({ key, labelKey }) => ({
    key: `${job.id}-${key}`,
    label: t(labelKey),
    value: job.stats[key],
  }));
  const searches = {
    key: `${job.id}-searches`,
    label: t('crm.leadResearch.statSearches'),
    value: t('crm.leadResearch.searchesRun', {
      vars: { run: job.searches_run, total: job.queries.length },
    }),
  };
  return <StatGrid items={[...counts, searches]} />;
}

/** What was asked for: where, what kind, which words, the score to reach and the sources. */
export function JobRequest({ job }: Readonly<Props>) {
  const { t } = useTranslation();
  const chips = [
    { key: 'where', label: [job.locality, job.city].filter(Boolean).join(', ') },
    { key: 'category', label: job.category },
    {
      key: 'keywords',
      label: job.keywords
        ? t('crm.leadResearch.keywordsValue', { vars: { keywords: job.keywords } })
        : '',
    },
    {
      key: 'min-score',
      label:
        job.min_score == null
          ? ''
          : t('crm.leadResearch.minScoreValue', { vars: { score: job.min_score } }),
    },
    ...job.sources.map((source) => ({
      key: source,
      label: crmLabelOf(t, CRM_SOURCE_KIND_KEY, source),
    })),
  ];
  return (
    <XStack flexWrap="wrap" gap="$1.5" testID={`job-request-${job.id}`}>
      {chips.map(({ key, label }) =>
        label ? <ToneChip key={key} label={label} tone="default" /> : null,
      )}
    </XStack>
  );
}

/** The searches the plan made, folded so a long plan does not bury the card. */
export function PlannedSearches({ job }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  if (job.queries.length === 0) return null;
  const label = t('crm.leadResearch.plannedSearches', { count: job.queries.length });
  return (
    <YStack>
      <XStack
        role="button"
        aria-label={label}
        aria-expanded={open}
        onPress={() => setOpen((value) => !value)}
        minHeight={MOBILE.touch}
        alignItems="center"
        gap="$2"
        testID={`job-plan-${job.id}`}
      >
        <MaterialIcons
          name={open ? 'expand-less' : 'expand-more'}
          size={MOBILE.icon}
          color={theme.muted?.val}
        />
        <Text>{label}</Text>
      </XStack>
      {open
        ? job.queries.map((query, index) => (
            <Text key={query} fontSize="$2" paddingLeft="$4">
              {`${index + 1}. ${query}`}
            </Text>
          ))
        : null}
    </YStack>
  );
}

/** Searches that were blocked or failed, each with the reason. */
export function JobFailures({ job }: Readonly<Props>) {
  const { t } = useTranslation();
  if (job.failures.length === 0) return null;
  return (
    <YStack
      gap="$1"
      padding="$3"
      borderRadius={RADII.sm}
      backgroundColor="$warningSoft"
      testID={`job-failures-${job.id}`}
    >
      <Text color="$warning" fontWeight="600">
        {t('crm.leadResearch.failedSearches', { count: job.failures.length })}
      </Text>
      {job.failures.map((failure) => (
        <Text key={failure.id} fontSize="$2">
          {failure.message}
        </Text>
      ))}
    </YStack>
  );
}
