import type { ReactNode } from 'react';
import { Spinner, Text, XStack, YStack } from 'tamagui';

import { GroupLabel } from '@/components/GroupLabel';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { LoadErrorNotice } from '../LoadErrorNotice';

interface Props {
  title: string;
  testID: string;
  /** The count after the title ("Hosts · 1") — hidden at 0, like the MUI card's. */
  badge?: number;
  isLoading?: boolean;
  /** A failed load says so and offers Retry; never an empty state. */
  hasError?: boolean;
  onRetry?: () => void;
  /** The sentence shown when the section loaded and holds nothing. */
  emptyText?: string | null;
  children?: ReactNode;
}

/**
 * One section of the Club Admin's pod detail: a small capital heading with an
 * optional count over a card holding the four states every self-fetching
 * section shares.
 *
 * The Tamagui twin of `@duncit/pod-details`' `SectionCard` (rule 27) — the
 * package is MUI, so the two cannot be one component, but neither may invent
 * its own loading, error or empty behaviour.
 */
export function PodDetailSection({
  title,
  testID,
  badge,
  isLoading = false,
  hasError = false,
  onRetry,
  emptyText,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const showBadge = typeof badge === 'number' && badge > 0;

  const hasBody = Boolean(isLoading || (hasError && onRetry) || emptyText || children);

  return (
    <YStack testID={testID} gap={8}>
      <XStack alignItems="center" gap={4}>
        <GroupLabel testID={`${testID}-title`} title={title} />
        {showBadge ? (
          <>
            <Text fontSize={12} fontWeight="700" color="$muted">
              ·
            </Text>
            <Text testID={`${testID}-badge`} fontSize={12} fontWeight="700" color="$muted">
              {badge}
            </Text>
          </>
        ) : null}
      </XStack>
      {hasBody ? (
        <SurfaceCard gap={12}>
          {isLoading ? (
            <Spinner
              role="progressbar"
              aria-label={t('mweb.a11y.loading')}
              testID={`${testID}-loading`}
              color="$primary"
            />
          ) : null}
          {hasError && onRetry ? (
            <LoadErrorNotice testID={`${testID}-error`} onRetry={onRetry} />
          ) : null}
          {emptyText ? (
            <Text testID={`${testID}-empty`} fontSize={13} color="$muted">
              {emptyText}
            </Text>
          ) : null}
          {children}
        </SurfaceCard>
      ) : null}
    </YStack>
  );
}
