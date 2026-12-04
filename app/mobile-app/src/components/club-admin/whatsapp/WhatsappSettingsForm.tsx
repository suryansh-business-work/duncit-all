import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import {
  clubWaSettingsMessages,
  makeClubWaSettingsSchema,
  toClubWaSettingsInput,
  type ClubWaSettingsFormInput,
  type ClubWaSettingsInput,
  type ClubWaSettingsValues,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { ToggleRow } from '@/components/ToggleRow';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { toErrorMessage } from '@/utils/errors';
import type { ClubWhatsappGroupChoice } from './clubWhatsapp.convert';
import { WhatsappFollowerUpdatesField } from './WhatsappFollowerUpdatesField';
import { WhatsappGroupsField } from './WhatsappGroupsField';
import { WhatsappSubheading } from './WhatsappSection';
import { WhatsappTriggersField } from './WhatsappTriggersField';

interface Props {
  initial: ClubWaSettingsFormInput;
  choices: readonly ClubWhatsappGroupChoice[];
  busy: boolean;
  /** Rejects when the server refuses; the form says why beside Save. */
  onSave: (input: ClubWaSettingsInput) => Promise<void>;
}

/** The club's WhatsApp automation: on or paused, its groups, what it announces and in which words — the MUI settings form's twin. */
export function WhatsappSettingsForm({ initial, choices, busy, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const [error, setError] = useState<string | null>(null);
  const schema = useMemo(() => makeClubWaSettingsSchema(clubWaSettingsMessages(t)), [t]);
  const { control, handleSubmit } = useForm<ClubWaSettingsFormInput, unknown, ClubWaSettingsValues>(
    {
      resolver: zodResolver(schema),
      defaultValues: initial,
    },
  );

  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      await onSave(toClubWaSettingsInput(values));
    } catch (failure) {
      setError(toErrorMessage(failure, t('mweb.common.somethingWentWrong')));
    }
  });

  return (
    <YStack gap={20} testID="club-wa-settings-form">
      <Controller
        control={control}
        name="enabled"
        render={({ field }) => (
          <ToggleRow
            label={t('directory.clubs.whatsapp.enabled')}
            hint={t('directory.clubs.whatsapp.enabledHint')}
            value={field.value}
            onChange={field.onChange}
            testID="club-wa-enabled"
          />
        )}
      />
      <Controller
        control={control}
        name="paused"
        render={({ field }) => (
          <ToggleRow
            label={t('directory.clubs.whatsapp.paused')}
            hint={t('directory.clubs.whatsapp.pausedHint')}
            value={field.value}
            onChange={field.onChange}
            testID="club-wa-paused"
          />
        )}
      />
      <NoticeCard tone="note" title={t('directory.clubs.whatsapp.providerNote')} />
      <WhatsappGroupsField control={control} choices={choices} />
      <WhatsappTriggersField control={control} />
      <WhatsappFollowerUpdatesField control={control} />
      <YStack gap={12}>
        <WhatsappSubheading title={t('directory.clubs.whatsapp.templatesTitle')} />
        <FormTextField
          control={control}
          name="announcement_template"
          label={t('directory.clubs.whatsapp.announcementTemplate')}
          hint={t('directory.clubs.whatsapp.templateHint')}
          multiline
          numberOfLines={6}
        />
        <FormTextField
          control={control}
          name="welcome_template"
          label={t('directory.clubs.whatsapp.welcomeTemplate')}
          multiline
          numberOfLines={3}
        />
      </YStack>
      {error ? (
        <YStack role="alert">
          <NoticeCard tone="danger" title={error} testID="club-wa-settings-error" />
        </YStack>
      ) : null}
      <DuncitButton
        label={t('shell.common.save')}
        icon={<MaterialIcons name="save" size={18} color={onPrimary} />}
        loading={busy}
        disabled={busy}
        fullWidth
        onPress={() => {
          submit().catch(() => undefined);
        }}
        testID="club-wa-settings-save"
      />
    </YStack>
  );
}
