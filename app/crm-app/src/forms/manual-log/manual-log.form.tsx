import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { RichTextField, type RenderMentions } from '@/components/rich-text';
import { TextField } from '@/components/TextField';
import { RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { TabIconButton } from '@/screens/lead/tabs/TabIconButton';
import { makeManualLogSchema, type ManualLogValues } from './manual-log.types';
import { MentionSuggestions } from './MentionSuggestions';

interface Props {
  values: ManualLogValues;
  /** Editing an existing log rather than writing a new one. */
  editing: boolean;
  busy: boolean;
  /** The server's answer when saving failed. */
  error?: string | null;
  onSubmit: (values: ManualLogValues) => Promise<void>;
  onCancel: () => void;
}

/** What the log is, for "Improve with AI" — the portal composer's own words to the assistant. */
const AI_CONTEXT = 'CRM activity note';

const renderMentions: RenderMentions = (query, pick) => (
  <MentionSuggestions query={query} onPick={pick} />
);

/**
 * Write or edit a manual log — the portal's composer on the phone: an
 * optional title and the rich log itself, where typing "@" offers the CRM team
 * and picking someone tags them (they get an email when the log is saved).
 */
export function ManualLogForm({
  values,
  editing,
  busy,
  error,
  onSubmit,
  onCancel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<ManualLogValues>(makeManualLogSchema(t)), [t]);
  const { control, handleSubmit } = useForm({
    defaultValues: values,
    resolver,
    mode: 'onTouched',
  });
  const save = () =>
    fireAndForget(handleSubmit(onSubmit)(), logs.crmApp, 'crm-app/ManualLogForm', 'save');
  let saveLabel = editing ? t('crm.manualLogs.saveChanges') : t('crm.manualLogs.save');
  if (busy) saveLabel = t('crm.manualLogs.saving');

  return (
    <YStack
      gap="$3"
      padding="$3"
      borderWidth={1}
      borderColor="$primary"
      backgroundColor="$primarySoft"
      borderRadius={RADII.md}
      testID="manual-log-form"
    >
      <XStack alignItems="center">
        <Text flex={1} fontWeight="700" role="heading">
          {editing ? t('crm.manualLogs.editTitle') : t('crm.manualLogs.newTitle')}
        </Text>
        <TabIconButton
          icon="close"
          label={t('shell.common.cancel')}
          onPress={onCancel}
          disabled={busy}
          testID="manual-log-close"
        />
      </XStack>
      <TextField
        control={control}
        name="summary"
        label={t('crm.components.titleOptional')}
        testID="manual-log-title"
      />
      <RichTextField
        control={control}
        name="body"
        label={t('crmApp.note.body')}
        placeholder={t('crm.manualLogs.placeholder')}
        aiContext={AI_CONTEXT}
        renderMentions={renderMentions}
        testID="manual-log-body"
      />
      <Text color="$muted" fontSize="$2">
        {t('crm.manualLogs.mentionHint')}
      </Text>
      {error ? (
        <Text color="$danger" role="alert" testID="manual-log-error">
          {error}
        </Text>
      ) : null}
      <XStack justifyContent="flex-end" gap="$2">
        <DuncitButton
          label={t('shell.common.cancel')}
          onPress={onCancel}
          variant="ghost"
          disabled={busy}
          testID="manual-log-cancel"
        />
        <DuncitButton label={saveLabel} onPress={save} loading={busy} testID="manual-log-save" />
      </XStack>
    </YStack>
  );
}
