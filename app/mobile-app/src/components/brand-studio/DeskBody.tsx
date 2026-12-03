import type { ComponentProps, ReactNode } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  isLoading: boolean;
  error: string | null;
  /** Nothing to show once loaded. */
  isEmpty: boolean;
  emptyTitle: string;
  emptyIcon: ComponentProps<typeof MaterialIcons>['name'];
  onRetry: () => void;
  /** Prefix of every state's test id: `<id>-loading`, `-error`, `-retry`, `-empty`. */
  testID: string;
  children: ReactNode;
}

/**
 * A Brand Studio list's four states — loading, failed (with Retry), empty, and
 * the rows. A failure after rows were shown keeps them on screen.
 */
export function DeskBody({
  isLoading,
  error,
  isEmpty,
  emptyTitle,
  emptyIcon,
  onRetry,
  testID,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  if (isLoading && isEmpty) {
    return (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        color="$primary"
        testID={`${testID}-loading`}
      />
    );
  }
  if (error && isEmpty) {
    return (
      <YStack gap={12} alignItems="flex-start" testID={`${testID}-error`}>
        <Text role="alert" fontSize={13} color="$danger">
          {error}
        </Text>
        <DuncitButton
          label={t('shell.common.retry')}
          variant="outline"
          size="sm"
          testID={`${testID}-retry`}
          onPress={onRetry}
        />
      </YStack>
    );
  }
  if (isEmpty) return <EmptyState testID={`${testID}-empty`} icon={emptyIcon} title={emptyTitle} />;
  return <>{children}</>;
}
