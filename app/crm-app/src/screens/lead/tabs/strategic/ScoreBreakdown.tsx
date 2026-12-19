import { Text, XStack, YStack } from 'tamagui';
import { formatDateTime } from '@duncit/datetime';
import { strategicFactorLabel, strategicReasonLabel, strategicScoreParts } from '@duncit/utils';

import { ProgressLine } from '@/components/ProgressLine';
import type { StrategicPair } from '@/features/strategic/strategicTypes';
import { useTranslation } from '@/hooks/useTranslation';
import { ScoreChip } from './StrategicChips';

type Compatibility = NonNullable<StrategicPair['forward']>;

type Part = Compatibility['breakdown'][number];

function Factor({ part }: Readonly<{ part: Part }>) {
  const { t } = useTranslation();
  const label = strategicFactorLabel(t, part.factor);
  const reason = strategicReasonLabel(t, part.reason);
  return (
    <YStack gap="$1" testID={`strategic-factor-${part.factor}`}>
      <XStack justifyContent="space-between" gap="$2">
        <Text flex={1}>{label}</Text>
        <Text>{t('strategic.units.outOf', { vars: { points: part.points, max: part.max } })}</Text>
      </XStack>
      <ProgressLine value={part.max > 0 ? (part.points / part.max) * 100 : 0} label={label} />
      <Text color="$muted" fontSize="$2">
        {part.detail ? `${reason}: ${part.detail}` : reason}
      </Text>
    </YStack>
  );
}

/** What earned points, then what nobody has proven, kept apart. */
export function ScoreFactors({ breakdown }: Readonly<{ breakdown: Part[] }>) {
  const { t } = useTranslation();
  const { proven, missing } = strategicScoreParts({ breakdown });
  return (
    <>
      {proven.map((part) => (
        <Factor key={part.factor} part={part} />
      ))}
      {missing.length > 0 ? <Text fontWeight="600">{t('strategic.scores.missing')}</Text> : null}
      {missing.map((part) => (
        <Factor key={part.factor} part={part} />
      ))}
    </>
  );
}

interface Props {
  title: string;
  compatibility: Compatibility | null | undefined;
}

/** One direction of the pair, every point explained. */
export function ScoreBreakdown({ title, compatibility }: Readonly<Props>) {
  const { t } = useTranslation();
  const heading = (
    <YStack gap="$1" alignItems="flex-start">
      <Text fontWeight="700" role="heading">
        {title}
      </Text>
      <ScoreChip label={t('strategic.anchor.compatibility')} score={compatibility?.score} />
    </YStack>
  );
  if (!compatibility) {
    return (
      <YStack gap="$2">
        {heading}
        <Text>{t('strategic.scores.notScored')}</Text>
      </YStack>
    );
  }
  return (
    <YStack gap="$2">
      {heading}
      <ScoreFactors breakdown={compatibility.breakdown} />
      <Text color="$muted" fontSize="$2">
        {t('strategic.scores.version', {
          vars: {
            rules: compatibility.rules_version,
            weights: compatibility.weights_version,
            date: formatDateTime(compatibility.calculated_at),
          },
        })}
      </Text>
    </YStack>
  );
}
