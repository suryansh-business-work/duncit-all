import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Alert, FormHelperText } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import CheckboxGroup from '../../settings/forms/CheckboxGroup';
import FormGrid, { Cell } from '../../settings/forms/FormGrid';
import PeopleField from '../../settings/forms/PeopleField';
import { resolverOf, useRuleMessages } from '../../settings/forms/rules';
import type { PermissionGroup } from '../permissions';
import { personGrantSchema, roleGrantSchema, type GrantForm } from './grant.types';

interface Props {
  subjectType: 'ROLE' | 'USER';
  initial: GrantForm;
  /** Names already known for the ids the form starts with. */
  names?: Readonly<Record<string, string>>;
  groups: readonly PermissionGroup[];
  busy: boolean;
  onSubmit: (values: GrantForm) => void;
  onCancel: () => void;
}

/** The permissions of one role or one person, as grouped checkboxes. */
export default function GrantFormBody({ subjectType, initial, names, groups, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const messages = useRuleMessages();
  const person = subjectType === 'USER';
  const schema = useMemo(() => (person ? personGrantSchema(messages) : roleGrantSchema()), [messages, person]);
  const { control, handleSubmit, formState } = useForm<GrantForm, unknown, GrantForm>({ resolver: resolverOf(schema), defaultValues: initial });
  const missing = formState.errors.permissions?.message;
  return (
    <FormGrid onSubmit={handleSubmit(onSubmit)} submitLabel={t('shell.common.save')} busy={busy} onCancel={onCancel}>
      <Cell wide>
        <Alert severity="info">{person ? t('simulatorAdmin.access.personNote') : t('simulatorAdmin.access.roleNote')}</Alert>
      </Cell>
      {person && (
        <Cell wide>
          <PeopleField control={control} name="subject" label={t('simulatorAdmin.access.person')} hint={t('simulatorAdmin.people.hint')} names={names} single />
        </Cell>
      )}
      {groups.map((group) => (
        <Cell key={group.key}>
          <CheckboxGroup control={control} name="permissions" legend={group.label} options={group.options} />
        </Cell>
      ))}
      <Cell wide>
        <FormHelperText error role="alert">
          {missing}
        </FormHelperText>
      </Cell>
      {person && (
        <Cell wide>
          <RhfTextField control={control} name="note" label={t('simulatorAdmin.common.notes')} hint={t('simulatorAdmin.access.noteHint')} />
        </Cell>
      )}
    </FormGrid>
  );
}
