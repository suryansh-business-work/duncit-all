import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { Toggle } from '@/components/Toggle';
import { useTranslation } from '@/hooks/useTranslation';
import { errorMessage } from '@/utils/errors';
import { SheetModal } from '../parts/SheetModal';
import { PreviewResult } from './PreviewResult';
import type { LeadQualityState, QualityPreview } from './useLeadQuality';

interface SwitchRowProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled: boolean;
  testID: string;
}

/** A switch with its words beside it (the Toggle itself carries them only for screen readers). */
function SwitchRow({ checked, onChange, label, disabled, testID }: Readonly<SwitchRowProps>) {
  return (
    <XStack alignItems="center" gap="$3">
      <Toggle
        checked={checked}
        onChange={onChange}
        label={label}
        disabled={disabled}
        testID={testID}
      />
      <Text flex={1}>{label}</Text>
    </XStack>
  );
}

/**
 * The portal's PreviewDialog: what a recheck would change, worked out by the
 * server exactly as the real one but never saved. The two switches re-run it
 * with the external checks and with the draft scoring model.
 */
export function PreviewSheet({
  actions,
  onClose,
}: Readonly<{ actions: LeadQualityState; onClose: () => void }>) {
  const { t } = useTranslation();
  const [external, setExternal] = useState(false);
  const [useDraft, setUseDraft] = useState(false);
  const [result, setResult] = useState<QualityPreview | null>(null);
  /** Why the last preview failed (the API's words); translated when shown. */
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const previewRef = useRef(actions.preview);
  useEffect(() => {
    previewRef.current = actions.preview;
  });

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    const load = async () => {
      try {
        const next = await previewRef.current({ external, use_draft: useDraft });
        if (live) setResult(next);
      } catch (err) {
        if (live) setError(errorMessage(err, ''));
      } finally {
        if (live) setLoading(false);
      }
    };
    fireAndForget(load(), logs.mobileApp, 'crm-app/LeadQualityTab', 'preview');
    return () => {
      live = false;
    };
  }, [external, useDraft]);

  return (
    <SheetModal
      open
      title={t('crm.leadQualityTab.previewTitle')}
      onClose={onClose}
      testID="lead-quality-preview-sheet"
      footer={
        <DuncitButton
          label={t('crm.leadQualityTab.previewClose')}
          onPress={onClose}
          variant="outline"
          testID="lead-quality-preview-close"
        />
      }
    >
      <YStack gap="$3">
        <SwitchRow
          checked={external}
          onChange={setExternal}
          label={t('crm.leadQualityTab.previewExternal')}
          disabled={loading}
          testID="lead-quality-preview-external"
        />
        <SwitchRow
          checked={useDraft}
          onChange={setUseDraft}
          label={t('crm.leadQualityTab.previewDraft')}
          disabled={loading}
          testID="lead-quality-preview-draft"
        />
        {loading ? (
          <ActivityIndicator accessibilityLabel={t('crm.leadQualityTab.loading')} />
        ) : null}
        {!loading && error !== null ? (
          <Text color="$danger" role="alert" testID="lead-quality-preview-error">
            {t('crm.leadQualityTab.previewFailed', { vars: { reason: error } })}
          </Text>
        ) : null}
        {!loading && error === null && result ? <PreviewResult preview={result} /> : null}
      </YStack>
    </SheetModal>
  );
}
