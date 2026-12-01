import { useWatch, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';

import { ChoiceField } from '@/components/ChoiceField';
import { RichTextField } from '@/components/rich-text';
import { TextField } from '@/components/TextField';
import type { LeadKind } from '@/features/leads/leadKinds';
import { useTranslation } from '@/hooks/useTranslation';
import type { LeadEmailValues, TemplateBody } from './lead-email.types';
import { ProviderPicker } from './ProviderPicker';
import { TemplatePicker } from './TemplatePicker';
import { ToField } from './ToField';

interface Props {
  control: Control<LeadEmailValues>;
  entity: LeadKind;
  leadName: string;
  /** The lead's values by slug, filled into a template's placeholders. */
  leadValues: Readonly<Record<string, string>>;
  onBody: (body: TemplateBody) => void;
}

/** What the email is, for "Improve with AI" — the portal composer's own words to the assistant. */
const AI_CONTEXT = 'CRM lead email';

/**
 * The composer's fields, as the portal's compose window lays them out: the
 * provider, who it goes to, then a template, or a subject with a plain or a
 * rich message.
 */
export function LeadEmailFields({
  control,
  entity,
  leadName,
  leadValues,
  onBody,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const mode = useWatch({ control, name: 'mode' });
  const to = useWatch({ control, name: 'to' });
  return (
    <YStack gap="$3">
      <ProviderPicker control={control} />
      <ToField control={control} />
      <ChoiceField
        control={control}
        name="mode"
        label={t('crm.components.emailContentType')}
        options={[
          { value: 'template', label: t('crm.components.template') },
          { value: 'text', label: t('crm.components.simpleText') },
          { value: 'rich', label: t('crm.components.richText') },
        ]}
        testID="compose-mode"
      />
      {mode === 'template' ? (
        <TemplatePicker
          control={control}
          entity={entity}
          leadName={leadName}
          leadEmail={to}
          leadValues={leadValues}
          onBody={onBody}
        />
      ) : (
        <TextField
          control={control}
          name="subject"
          label={t('crm.common.subject')}
          testID="compose-subject"
        />
      )}
      {mode === 'text' ? (
        <TextField
          control={control}
          name="message"
          label={t('crm.components.message')}
          multiline
          testID="compose-message"
        />
      ) : null}
      {mode === 'rich' ? (
        <RichTextField
          control={control}
          name="rich_html"
          label={t('crm.components.message')}
          aiContext={AI_CONTEXT}
          testID="compose-rich"
        />
      ) : null}
    </YStack>
  );
}
