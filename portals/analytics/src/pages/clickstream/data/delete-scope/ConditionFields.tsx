import type { Control, UseFormSetValue } from 'react-hook-form';
import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { RhfTextField } from '@duncit/forms';
import UserSearch from '../../../product/users/UserSearch';
import NumberField from '../../common/NumberField';
import DayField from './DayField';
import { MAX_OLDER_THAN_DAYS, ONE_DAY, type DeleteCondition, type DeleteScopeValues } from './delete-scope.types';

interface Props {
  control: Control<DeleteScopeValues>;
  setValue: UseFormSetValue<DeleteScopeValues>;
  condition: DeleteCondition;
  userId: string;
}

/** The fields the chosen condition needs — a day, a range, an age, ids or a person — and nothing else. */
export default function ConditionFields({ control, setValue, condition, userId }: Readonly<Props>) {
  const { t } = useTranslation();
  if (ONE_DAY.has(condition)) return <DayField control={control} name="date" label={t('analytics.clickstream.delete.date')} />;
  if (condition === 'BETWEEN') {
    return (
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        <DayField control={control} name="from" label={t('analytics.clickstream.delete.from')} />
        <DayField control={control} name="to" label={t('analytics.clickstream.delete.to')} />
      </Stack>
    );
  }
  if (condition === 'OLDER_THAN') {
    return (
      <NumberField<DeleteScopeValues>
        control={control}
        name="older_than_days"
        label={t('analytics.clickstream.delete.olderThan')}
        hint={t('analytics.clickstream.delete.olderThanHint', { vars: { max: MAX_OLDER_THAN_DAYS } })}
        required
        min={1}
        max={MAX_OLDER_THAN_DAYS}
        testId="clickstream-delete-older-than"
      />
    );
  }
  if (condition === 'SELECTED_RECORDS' || condition === 'SELECTED_SESSIONS') {
    const name = condition === 'SELECTED_RECORDS' ? 'record_ids' : 'session_ids';
    return (
      <RhfTextField<DeleteScopeValues>
        control={control}
        name={name}
        multiline
        minRows={3}
        required
        label={t(condition === 'SELECTED_RECORDS' ? 'analytics.clickstream.delete.recordIds' : 'analytics.clickstream.delete.sessionIds')}
        hint={t('analytics.clickstream.delete.idsHint')}
        slotProps={{ htmlInput: { 'data-testid': `clickstream-delete-${name}` } }}
      />
    );
  }
  if (condition === 'USER') {
    return (
      <Stack spacing={1}>
        <UserSearch onPick={(id) => setValue('user_id', id, { shouldValidate: true })} />
        <Typography variant="body2" color="text.secondary" data-testid="clickstream-delete-user">
          {userId ? t('analytics.clickstream.delete.userPicked', { vars: { id: userId } }) : t('analytics.clickstream.delete.userHint')}
        </Typography>
      </Stack>
    );
  }
  return (
    <Typography variant="body2" color="text.secondary">
      {t('analytics.clickstream.delete.allHint')}
    </Typography>
  );
}
