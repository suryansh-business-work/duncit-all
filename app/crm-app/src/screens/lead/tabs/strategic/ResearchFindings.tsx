import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import type { StrategicJob } from '@/features/strategic/strategicTypes';
import { useTranslation } from '@/hooks/useTranslation';

/** Every count of one research, and what any source refused to give. */
export function ResearchFindings({ job }: Readonly<{ job: StrategicJob }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { stats, notes } = job;
  const counts: readonly (readonly [string, number])[] = [
    [t('strategic.progress.stats.discovered'), stats.discovered],
    [t('strategic.progress.stats.verified'), stats.verified],
    [t('strategic.progress.stats.duplicates'), stats.duplicates],
    [t('strategic.progress.stats.crmCreated'), stats.crm_created],
    [t('strategic.progress.stats.crmEnriched'), stats.crm_enriched],
    [t('strategic.progress.stats.pending'), stats.pending],
    [t('strategic.progress.stats.connections'), stats.connections],
    [t('strategic.progress.stats.outside'), stats.outside_radius],
    [t('strategic.progress.stats.unplaced'), stats.unconfirmed_location],
  ];
  return (
    <YStack gap="$2">
      <XStack flexWrap="wrap" gap="$2">
        {counts.map(([label, value]) => (
          <YStack
            key={label}
            flexBasis="30%"
            flexGrow={1}
            accessible
            aria-label={`${label}: ${value}`}
          >
            <Text color="$muted" fontSize="$1">
              {label}
            </Text>
            <Text fontWeight="700" fontSize="$5">
              {value}
            </Text>
          </YStack>
        ))}
      </XStack>
      {notes.length > 0 ? (
        <YStack gap="$1">
          <DuncitButton
            label={`${t('strategic.progress.notes')} (${notes.length})`}
            size="sm"
            variant="ghost"
            onPress={() => setOpen((shown) => !shown)}
            testID="strategic-job-notes"
          />
          {open
            ? notes.map((note) => (
                <Text key={`${note.source}-${note.at}-${note.message}`} fontSize="$2">
                  {`${note.source}: ${note.message}`}
                </Text>
              ))
            : null}
        </YStack>
      ) : null}
    </YStack>
  );
}
