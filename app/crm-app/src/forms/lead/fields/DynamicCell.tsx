import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { parseIsoDay, toIsoDay } from '@duncit/datetime';
import { crmNumberOrNull } from '@duncit/utils';

import { CheckRow } from '@/components/CheckRow';
import { ChipsInput } from '@/components/ChipsInput';
import { DateField } from '@/components/DateField';
import { DuncitButton } from '@/components/DuncitButton';
import { OptionPicker } from '@/components/OptionPicker';
import { useTranslation } from '@/hooks/useTranslation';
import { listOf } from './fieldProps';
import { PlainField } from './PlainField';

/** A custom field as the admin defined it (the parts the editor reads). */
export interface DynamicFieldDef {
  id: string;
  name: string;
  label: string;
  kind: string;
  options: readonly { value: string; label: string }[];
  multi: boolean;
  placeholder: string;
  default_value: string;
  hint: string;
  required: boolean;
}

interface CellProps {
  field: DynamicFieldDef;
  value: unknown;
  onChange: (next: unknown) => void;
  testID: string;
}

/** The value as text, or the field's default until one is entered (shown, not stored, as on the portal). */
const shownText = (field: DynamicFieldDef, value: unknown): string => {
  if (typeof value === 'string') return value;
  return typeof value === 'number' ? String(value) : field.default_value;
};

/** A number keeps its text while it is typed ("4." on the way to 4.5); what is stored is the number, or null. */
function NumberCell({ field, value, onChange, testID }: Readonly<CellProps>) {
  const [text, setText] = useState(() => shownText(field, value));
  return (
    <PlainField
      label={field.label}
      value={text}
      onChange={(next) => {
        setText(next);
        onChange(crmNumberOrNull(next));
      }}
      hint={field.hint}
      placeholder={field.placeholder}
      required={field.required}
      keyboardType="numeric"
      testID={testID}
    />
  );
}

function DateCell({ field, value, onChange, testID }: Readonly<CellProps>) {
  const { t } = useTranslation();
  const day = typeof value === 'string' ? value : '';
  const label = field.required ? `${field.label} *` : field.label;
  return (
    <YStack gap="$1">
      <DateField
        label={label}
        value={parseIsoDay(day)}
        onChange={(picked) => onChange(picked ? toIsoDay(picked) : null)}
        placeholder={t('crmApp.editor.notSet')}
        testID={testID}
      />
      {field.hint ? (
        <Text color="$muted" fontSize="$2">
          {field.hint}
        </Text>
      ) : null}
      {day ? (
        <DuncitButton
          label={t('shell.common.clear')}
          accessibilityLabel={t('crmApp.editor.clearDate', { vars: { field: field.label } })}
          onPress={() => onChange(null)}
          variant="ghost"
          size="sm"
          testID={`${testID}-clear`}
        />
      ) : null}
    </YStack>
  );
}

function SelectCell({ field, value, onChange, testID }: Readonly<CellProps>) {
  const { t } = useTranslation();
  if (field.multi) {
    return (
      <ChipsInput
        label={field.required ? `${field.label} *` : field.label}
        value={listOf(value)}
        onChange={onChange}
        options={field.options}
        hint={field.hint}
        testID={testID}
      />
    );
  }
  return (
    <OptionPicker
      label={field.label}
      value={shownText(field, value)}
      options={field.options}
      onChange={(next) => onChange(next || null)}
      placeholder={field.placeholder || t('crmApp.editor.notSet')}
      noneLabel={t('crmApp.editor.none')}
      hint={field.hint}
      required={field.required}
      testID={testID}
    />
  );
}

/** One admin-defined custom field: text, long text, number, yes/no, date, or one or several of a list. */
export function DynamicCell(props: Readonly<CellProps>) {
  const { field, value, onChange, testID } = props;
  switch (field.kind) {
    case 'number':
      return <NumberCell {...props} />;
    case 'boolean':
      return (
        <CheckRow
          checked={Boolean(value)}
          onChange={onChange}
          label={field.label}
          testID={testID}
        />
      );
    case 'date':
      return <DateCell {...props} />;
    case 'select':
      return <SelectCell {...props} />;
    default:
      return (
        <PlainField
          label={field.label}
          value={shownText(field, value)}
          onChange={onChange}
          hint={field.hint}
          placeholder={field.placeholder}
          required={field.required}
          multiline={field.kind === 'textarea'}
          testID={testID}
        />
      );
  }
}
