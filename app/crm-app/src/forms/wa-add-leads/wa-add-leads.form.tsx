import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';

import { ChoiceField } from '@/components/ChoiceField';
import { DuncitButton } from '@/components/DuncitButton';
import { TagsField } from '@/components/TagsField';
import type { WaOption } from '@/features/wa/types';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { formResolver } from '@/utils/form-resolver';
import {
  makeWaAddLeadsSchema,
  waAddLeadsDefaults,
  type WaAddLeadsValues,
} from './wa-add-leads.types';

interface Props {
  lists: WaOption[];
  /** The lists could not be read; tags still work. */
  listsFailed: boolean;
  busy: boolean;
  error: string | null;
  onSubmit: (values: WaAddLeadsValues) => void;
}

/** Tags and a list for the people about to become leads; both can be left empty. */
export function WaAddLeadsForm({ lists, listsFailed, busy, error, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<WaAddLeadsValues>(makeWaAddLeadsSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit } = useForm<WaAddLeadsValues, any, WaAddLeadsValues>({
    defaultValues: waAddLeadsDefaults,
    resolver,
  });
  return (
    <YStack gap="$3">
      {error ? (
        <TabAlert tone="danger" testID="wa-add-error">
          {error}
        </TabAlert>
      ) : null}
      {listsFailed ? (
        <TabAlert tone="warning" testID="wa-add-lists-failed">
          {t('crmWaGen.add.listsFailed')}
        </TabAlert>
      ) : null}
      <TagsField
        control={control}
        name="tags"
        label={t('crmWaGen.add.tags')}
        hint={t('crmWaGen.add.tagsHint')}
        disabled={busy}
        testID="wa-add-tags"
      />
      <ChoiceField
        control={control}
        name="list_id"
        label={t('crmWaGen.add.list')}
        options={lists}
        noneLabel={t('crmWaGen.add.noList')}
        testID="wa-add-list"
      />
      <Text color="$muted" fontSize="$2">
        {t('crmWaGen.add.listHint')}
      </Text>
      <DuncitButton
        label={t('crmWaGen.add.submit')}
        onPress={handleSubmit(onSubmit)}
        loading={busy}
        fullWidth
        testID="wa-add-submit"
      />
    </YStack>
  );
}
