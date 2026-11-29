import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { LeadQualityState, RecalcMode } from './useLeadQuality';

/**
 * The portal's QualityActions: Recalculate (quick recheck), Reverify (also the
 * Instagram, Google Maps and website checks), Deep verification (Instagram
 * read afresh, findings kept) and Preview changes (nothing saved).
 */
export function QualityActions({
  actions,
  onPreview,
}: Readonly<{ actions: LeadQualityState; onPreview: () => void }>) {
  const { t } = useTranslation();
  const busy = actions.running !== null;
  const run = (mode: RecalcMode) =>
    fireAndForget(actions.recalculate(mode), logs.mobileApp, 'crm-app/LeadQualityTab', mode);
  return (
    <YStack gap="$2">
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('crm.leadQualityTab.recalculate')}
          onPress={() => run('recalculate')}
          loading={actions.running === 'recalculate'}
          disabled={busy}
          testID="lead-quality-recalculate"
        />
        <DuncitButton
          label={t('crm.leadQualityTab.reverify')}
          onPress={() => run('reverify')}
          variant="outline"
          loading={actions.running === 'reverify'}
          disabled={busy}
          testID="lead-quality-reverify"
        />
      </XStack>
      <Text color="$muted" fontSize="$2">
        {t('crm.leadQualityTab.reverifyHint')}
      </Text>
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('crm.leadQualityTab.deepVerify')}
          onPress={() => run('deep')}
          variant="outline"
          loading={actions.running === 'deep'}
          disabled={busy}
          testID="lead-quality-deep"
        />
        <DuncitButton
          label={t('crm.leadQualityTab.preview')}
          onPress={onPreview}
          variant="ghost"
          disabled={busy}
          testID="lead-quality-preview"
        />
      </XStack>
      <Text color="$muted" fontSize="$2">
        {t('crm.leadQualityTab.deepVerifyHint')}
      </Text>
    </YStack>
  );
}
