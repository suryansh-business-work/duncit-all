import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { PinnedActions } from '@/components/PinnedActions';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ToggleRow } from '@/components/ToggleRow';
import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { VenueReplyStyle } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { ActionError, LoadStates } from '../../devices/LoadStates';
import { useVenueSmartAction } from '../../devices/useVenueSmartAction';
import { VenueSmartReputationSaveSettingsDocument } from '../mutations';
import { DoneLine } from '../parts';
import { makeSettingsSchema, REPUTATION_LIMITS, type SettingsValues } from '../schemas';
import { useReputationSettings, type ReputationSettings } from '../useReputation';

const STYLES = Object.values(VenueReplyStyle);

/** The settings form, filled with what is saved. */
function SettingsForm({
  venueId,
  saved,
  onSaved,
}: Readonly<{
  venueId: string;
  saved: ReputationSettings;
  onSaved: (next: ReputationSettings) => void;
}>) {
  const { t } = useTranslation();
  const [done, setDone] = useState<string | null>(null);
  const action = useVenueSmartAction('saveReputationSettings', t('venueReputation.common.failed'));
  const schema = useMemo(() => makeSettingsSchema(t), [t]);
  const { control, handleSubmit, setValue, watch } = useForm<SettingsValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      google_place_id: saved.google_place_id,
      ai_enabled: saved.ai_enabled,
      brand_voice: saved.brand_voice,
      reply_style: saved.reply_style,
      complaints_enabled: saved.complaints_enabled,
    },
  });
  const [aiEnabled, replyStyle, complaintsEnabled] = watch([
    'ai_enabled',
    'reply_style',
    'complaints_enabled',
  ]);

  const save = handleSubmit(async (input) => {
    setDone(null);
    const answer = await action.run(() =>
      graphqlRequest(
        VenueSmartReputationSaveSettingsDocument,
        { venue_id: venueId, input },
        { auth: true },
      ),
    );
    if (!answer) return;
    onSaved(answer.saveVenueReputationSettings);
    setDone(t('venueReputation.common.saved'));
  });

  return (
    <YStack testID="reputation-settings" gap={12}>
      <FormTextField
        control={control}
        name="google_place_id"
        label={t('venueReputation.settings.placeId')}
        hint={t('venueReputation.settings.placeIdHint')}
        maxLength={REPUTATION_LIMITS.placeIdMax}
        autoCapitalize="none"
      />
      <SurfaceCard gap={12}>
        <ToggleRow
          testID="reputation-settings-ai"
          label={t('venueReputation.settings.aiEnabled')}
          hint={t('venueReputation.settings.aiEnabledHint')}
          value={aiEnabled}
          onChange={(next) => setValue('ai_enabled', next)}
        />
        <ToggleRow
          testID="reputation-settings-complaints"
          label={t('venueReputation.settings.complaints')}
          value={complaintsEnabled}
          onChange={(next) => setValue('complaints_enabled', next)}
        />
      </SurfaceCard>
      <FormTextField
        control={control}
        name="brand_voice"
        label={t('venueReputation.settings.brandVoice')}
        hint={t('venueReputation.settings.brandVoiceHint')}
        maxLength={REPUTATION_LIMITS.brandVoiceMax}
        multiline
        numberOfLines={3}
      />
      <StatementChoice<VenueReplyStyle>
        testID="reputation-settings-style"
        label={t('venueReputation.settings.replyStyle')}
        options={STYLES.map((value) => ({
          value,
          label: t(`venueReputation.reviews.styles.${value}`),
        }))}
        value={replyStyle}
        onChange={(next) => setValue('reply_style', next)}
      />
      <ActionError message={action.error} testID="reputation-settings-error" />
      <DoneLine message={done} testID="reputation-settings-done" />
      <PinnedActions>
        <DuncitButton
          testID="reputation-settings-save"
          label={t('venueReputation.common.save')}
          loading={action.busy}
          disabled={action.busy}
          fullWidth
          onPress={() => fireAndForget(save())}
        />
      </PinnedActions>
    </YStack>
  );
}

/**
 * Reputation settings: the Google place the QR opens, the venue's own AI
 * switch and brand voice, the default reply tone and automatic complaints.
 */
export function SettingsSection({ venueId }: Readonly<{ venueId: string }>) {
  const settings = useReputationSettings(venueId);
  return (
    <LoadStates state={settings} testID="reputation-settings">
      {settings.data ? (
        <SettingsForm venueId={venueId} saved={settings.data} onSaved={settings.setData} />
      ) : null}
    </LoadStates>
  );
}
