import { useState } from 'react';
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { Label, Text, YStack } from 'tamagui';

import { RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { htmlToText } from './htmlText';
import { RichTextEditorModal, type RenderMentions } from './RichTextEditorModal';
import { RichTextView } from './RichTextView';

interface Props<T extends FieldValues> {
  control: Control<T>;
  /** The field that holds the body as HTML. */
  name: FieldPath<T>;
  label: string;
  placeholder?: string;
  /** What the text is, for "Improve with AI" (the portal's own words). */
  aiContext: string;
  renderMentions?: RenderMentions;
  testID: string;
}

const MIN_HEIGHT = 120;
/** A long text is cut here in the form; the editor shows all of it. */
const MAX_HEIGHT = 280;

/**
 * A rich-text form field: the text as it reads, and a tap opens the editor.
 * The body stays exactly as stored until something in it is edited.
 */
export function RichTextField<T extends FieldValues>({
  control,
  name,
  label,
  placeholder,
  aiContext,
  renderMentions,
  testID,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { field, fieldState } = useController({ control, name });
  const value = typeof field.value === 'string' ? field.value : '';
  const hint = placeholder ?? t('shell.richText.placeholder');
  const error = fieldState.error?.message;
  return (
    <YStack gap="$1">
      <Label fontWeight="600">{label}</Label>
      <YStack
        accessible
        role="button"
        aria-label={`${label}: ${htmlToText(value) || hint}`}
        accessibilityHint={t('crm.common.editNamed', { vars: { name: label } })}
        onPress={() => setOpen(true)}
        minHeight={MIN_HEIGHT}
        maxHeight={MAX_HEIGHT}
        overflow="hidden"
        padding="$3"
        borderWidth={1}
        borderColor={error ? '$danger' : '$inputBorder'}
        borderRadius={RADII.sm}
        backgroundColor="$surface"
        pressStyle={{ backgroundColor: '$hover' }}
        testID={testID}
      >
        {value ? (
          <RichTextView html={value} interactive={false} testID={`${testID}-preview`} />
        ) : (
          <Text color="$muted">{hint}</Text>
        )}
      </YStack>
      {error ? (
        <Text color="$danger" fontSize="$2" role="alert" testID={`${testID}-error`}>
          {error}
        </Text>
      ) : null}
      {open ? (
        <RichTextEditorModal
          value={value}
          onChange={field.onChange}
          label={label}
          placeholder={hint}
          aiContext={aiContext}
          renderMentions={renderMentions}
          onClose={() => {
            setOpen(false);
            field.onBlur();
          }}
          testID={`${testID}-editor`}
        />
      ) : null}
    </YStack>
  );
}
