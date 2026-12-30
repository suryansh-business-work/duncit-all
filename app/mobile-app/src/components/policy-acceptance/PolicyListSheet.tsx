import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useLoadingRegion } from '@/components/Skeleton';
import { useSignupPolicies } from '@/hooks/usePolicies';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { stripHtml } from '@/utils/html';

const ROW_HEIGHT = 56;

/**
 * "See all": the policies the one signup tick accepts, each readable in place.
 * Nothing here ticks anything — nobody standing at this gate has an account, and
 * the policy reader screen lives in the signed-in stack. mWeb twin: the signup
 * policy drawer.
 */
export function PolicyListSheet({
  open,
  onClose,
}: Readonly<{ open: boolean; onClose: () => void }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const { policies, loaded, error } = useSignupPolicies();
  const [readingId, setReadingId] = useState<string | null>(null);
  const loadingRegion = useLoadingRegion(t('policyAcceptance.loading'));
  const reading = policies.find((policy) => policy.id === readingId) ?? null;

  // Backing out of a policy comes before backing out of the sheet.
  const dismiss = () => {
    if (reading) setReadingId(null);
    else onClose();
  };

  let body;
  if (reading) {
    body = (
      <Text testID="policy-list-reader" fontSize={14} lineHeight={22} color="$color">
        {stripHtml(reading.content)}
      </Text>
    );
  } else if (error) {
    body = (
      <Text testID="policy-list-failed" role="alert" fontSize={14} color="$danger">
        {t('policyAcceptance.loadFailed')}
      </Text>
    );
  } else if (loaded) {
    body = (
      <YStack testID="policy-list">
        {policies.map((policy) => (
          <XStack
            key={policy.id}
            testID={`policy-row-${policy.id}`}
            role="button"
            aria-label={policy.title}
            tabIndex={0}
            onPress={() => setReadingId(policy.id)}
            alignItems="center"
            gap={12}
            minHeight={ROW_HEIGHT}
            borderBottomWidth={1}
            borderColor="$borderColor"
            pressStyle={PRESS_STYLE.row}
          >
            <Text flex={1} fontSize={15} fontWeight="700" color="$color">
              {policy.title}
            </Text>
            <MaterialIcons name="chevron-right" size={22} color={muted} />
          </XStack>
        ))}
      </YStack>
    );
  } else {
    body = (
      <YStack
        testID="policy-list-loading"
        alignItems="center"
        paddingVertical={24}
        {...loadingRegion}
      >
        <Spinner color="$primary" />
      </YStack>
    );
  }

  return (
    <DuncitDialog
      open={open}
      onClose={dismiss}
      variant="sheet"
      testID="policy-list-sheet"
      title={reading?.title ?? t('mweb.quickAuth.policiesTitle')}
      subtitle={reading ? undefined : t('mweb.quickAuth.policiesSubtitle')}
      closeLabel={t('policyAcceptance.close')}
      footer={
        <DuncitButton
          testID="policy-list-close"
          label={t('policyAcceptance.close')}
          variant="outline"
          size="lg"
          fullWidth
          onPress={onClose}
        />
      }
    >
      {body}
    </DuncitDialog>
  );
}
