import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';

import { ChoiceField } from '@/components/ChoiceField';
import { DuncitButton } from '@/components/DuncitButton';
import { NoteBodyField } from '@/components/NoteBodyField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  makePostCallSchema,
  statusAfterCall,
  type LeadStatusState,
  type PostCallValues,
} from './post-call.types';

interface Props {
  /** The lead's stages; null while they load or when they could not be read (the note still saves). */
  status: LeadStatusState | null;
  onSubmit: (values: PostCallValues) => Promise<void>;
  error?: string | null;
}

/**
 * Right after a call: the lead's stage as one-tap chips (the ones before its
 * own greyed out — a lead only moves forward) and a note to type or speak.
 */
export function PostCallForm({ status, onSubmit, error }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<PostCallValues>(makePostCallSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit, formState } = useForm<PostCallValues, any, PostCallValues>({
    defaultValues: { lead_status: status ? statusAfterCall(status) : '', note: '' },
    resolver,
    mode: 'onTouched',
  });
  const options = useMemo(
    () => (status?.stages ?? []).map((stage) => ({ value: stage.name, label: stage.name })),
    [status],
  );
  const blocked = useMemo(
    () => (status?.stages ?? []).filter((stage) => !stage.allowed).map((stage) => stage.name),
    [status],
  );

  return (
    <YStack gap="$4">
      {status ? (
        <ChoiceField
          control={control}
          name="lead_status"
          label={t('crm.forms.leadStatus')}
          hint={t('crmApp.postCall.statusHint')}
          options={options}
          disabledValues={blocked}
          testID="post-call-status"
        />
      ) : null}
      <NoteBodyField
        control={control}
        name="note"
        label={t('crmApp.note.body')}
        hint={t('crmApp.postCall.noteHint')}
        testID="post-call-note"
      />
      <YStack gap="$2">
        <DuncitButton
          label={t('crmApp.postCall.save')}
          onPress={handleSubmit(onSubmit)}
          loading={formState.isSubmitting}
          fullWidth
          testID="post-call-save"
        />
        {error ? (
          <Text color="$danger" role="alert" testID="post-call-error">
            {error}
          </Text>
        ) : null}
      </YStack>
    </YStack>
  );
}
