import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  makeWaGroupPhonesSchema,
  makeWaGroupPostSchema,
  makeWaGroupSingleSchema,
  waGroupMessages,
  waGroupPhonesOf,
  type WaGroupPeopleAction,
  type WaGroupPostValues,
  type WaGroupSingleKind,
  type WaGroupSingleValues,
} from './wa-group.types';

interface SingleProps {
  kind: WaGroupSingleKind;
  label: string;
  button: string;
  initial?: string;
  busy: boolean;
  onSubmit: (value: string) => Promise<void>;
  testID: string;
}

/** One value of the group: its name, its description or its picture's address. */
export function WaGroupSingleForm({
  kind,
  label,
  button,
  initial = '',
  busy,
  onSubmit,
  testID,
}: Readonly<SingleProps>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<WaGroupSingleValues>(makeWaGroupSingleSchema(waGroupMessages(t), kind)),
    [t, kind],
  );
  const { control, handleSubmit } = useForm<WaGroupSingleValues>({
    defaultValues: { value: initial },
    resolver,
  });
  return (
    <YStack gap="$2" testID={testID}>
      <TextField
        control={control}
        name="value"
        label={label}
        multiline={kind === 'description'}
        keyboardType={kind === 'picture' ? 'url' : 'default'}
        testID={`${testID}-value`}
      />
      <DuncitButton
        label={button}
        variant="outline"
        disabled={busy}
        onPress={handleSubmit(({ value }) => onSubmit(value))}
        testID={`${testID}-save`}
      />
    </YStack>
  );
}

/** Numbers, one a line, and what to do to those people. */
export function WaGroupPeopleForm({
  busy,
  onSubmit,
}: Readonly<{
  busy: boolean;
  onSubmit: (action: WaGroupPeopleAction, phones: string[]) => Promise<void>;
}>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<WaGroupSingleValues>(makeWaGroupPhonesSchema(waGroupMessages(t))),
    [t],
  );
  const { control, handleSubmit } = useForm<WaGroupSingleValues>({
    defaultValues: { value: '' },
    resolver,
  });
  const buttons: [WaGroupPeopleAction, string][] = [
    ['add', t('marketing.waHub.addMembers')],
    ['remove', t('marketing.waHub.removeMembers')],
    ['promote', t('marketing.waHub.promote')],
    ['demote', t('marketing.waHub.demote')],
  ];
  return (
    <YStack gap="$2" testID="wa-group-people">
      <TextField
        control={control}
        name="value"
        label={t('marketing.waHub.phones')}
        hint={t('marketing.waHub.phonesHint')}
        multiline
        keyboardType="phone-pad"
        testID="wa-group-people-phones"
      />
      <XStack gap="$2" flexWrap="wrap">
        {buttons.map(([action, label]) => (
          <DuncitButton
            key={action}
            label={label}
            variant="outline"
            tone={action === 'remove' || action === 'demote' ? 'danger' : undefined}
            size="sm"
            disabled={busy}
            onPress={handleSubmit(({ value }) => onSubmit(action, waGroupPhonesOf(value)))}
            testID={`wa-group-people-${action}`}
          />
        ))}
      </XStack>
    </YStack>
  );
}

/** A post into the group: words, a picture's address, or both. Cleared once it is sent. */
export function WaGroupPostForm({
  busy,
  onSubmit,
}: Readonly<{ busy: boolean; onSubmit: (post: WaGroupPostValues) => Promise<boolean> }>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<WaGroupPostValues>(makeWaGroupPostSchema(waGroupMessages(t))),
    [t],
  );
  const { control, handleSubmit, reset } = useForm<WaGroupPostValues>({
    defaultValues: { text: '', image_url: '' },
    resolver,
  });
  // A refused post stays in the form, to be sent again.
  const send = handleSubmit(async (post) => {
    if (await onSubmit(post)) reset();
  });
  return (
    <YStack gap="$2" testID="wa-group-post">
      <TextField
        control={control}
        name="text"
        label={t('marketing.waHub.message')}
        multiline
        testID="wa-group-post-text"
      />
      <TextField
        control={control}
        name="image_url"
        label={t('marketing.waHub.imageUrl')}
        keyboardType="url"
        testID="wa-group-post-image"
      />
      <DuncitButton
        label={t('marketing.waHub.send')}
        disabled={busy}
        onPress={send}
        testID="wa-group-post-send"
      />
    </YStack>
  );
}
