import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { DialogActions, DialogContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import UserSearch from '../../../product/users/UserSearch';
import { UntilField } from '../toggle-form';
import { MAX_PERSON_GRANT_DAYS, accessSchema, type AccessValues } from './access-form.types';

interface Props {
  defaultValues: AccessValues;
  /** Every permission, and which of them only a person may hold. */
  permissions: readonly string[];
  humanOnly: readonly string[];
  /** A role's row is edited in place; its subject is fixed. */
  lockSubject: boolean;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (values: AccessValues) => void | Promise<void>;
}

/** Who gets which Clickstream permissions: a role, or one person until a date. */
export default function AccessForm({ defaultValues, permissions, humanOnly, lockSubject, busy, onCancel, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit, setValue } = useForm<AccessValues>({
    defaultValues,
    resolver: zodResolver(
      accessSchema({
        subjectRequired: t('analytics.clickstream.access.subjectRequired'),
        permissionsRequired: t('analytics.clickstream.access.permissionsRequired'),
        noteTooLong: t('analytics.clickstream.access.noteTooLong'),
        personEnd: t('analytics.clickstream.access.personEnd', { vars: { days: MAX_PERSON_GRANT_DAYS } }),
      })
    ),
    mode: 'onSubmit',
  });
  const [subjectType, subject] = useWatch({ control, name: ['subject_type', 'subject'] });
  const options = permissions.map((key) => ({ value: key, label: humanOnly.includes(key) ? t('analytics.clickstream.access.humanOnly', { vars: { key } }) : key }));
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="clickstream-access-form">
      <DialogContent dividers>
        <Stack spacing={2}>
          {!lockSubject && (
            <RhfSelect<AccessValues>
              control={control}
              name="subject_type"
              label={t('analytics.clickstream.access.subjectType')}
              options={[
                { value: 'USER', label: t('analytics.clickstream.access.person') },
                { value: 'ROLE', label: t('analytics.clickstream.access.role') },
              ]}
            />
          )}
          {subjectType === 'USER' && !lockSubject ? (
            <Stack spacing={0.5}>
              <UserSearch onPick={(id) => setValue('subject', id, { shouldValidate: true })} />
              <Typography variant="caption" color="text.secondary">
                {subject ? t('analytics.clickstream.delete.userPicked', { vars: { id: subject } }) : t('analytics.clickstream.delete.userHint')}
              </Typography>
            </Stack>
          ) : (
            <RhfTextField<AccessValues> control={control} name="subject" required disabled={lockSubject} label={t('analytics.clickstream.access.role')} />
          )}
          <RhfSelect<AccessValues> control={control} name="permissions" multiple required label={t('analytics.clickstream.access.permissions')} options={options} />
          {subjectType === 'USER' && <UntilField<AccessValues> control={control} name="expires_at" label={t('analytics.clickstream.access.expiresAt')} testId="clickstream-access-expires" />}
          <RhfTextField<AccessValues> control={control} name="note" multiline minRows={2} label={t('analytics.clickstream.access.note')} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('analytics.clickstream.action.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="clickstream-access-save">
          {t('analytics.clickstream.action.save')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
