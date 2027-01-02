import { useMemo, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import type { PosStaff } from '../../../pos/pos.types';
import { useVenueSmartCopy } from '../../../pos/shared/copy';
import FormButtons from '../../../pos/shared/FormButtons';
import { makeStaffSchema, STAFF_NAME_MAX, STAFF_ROLES, staffDefaults, type StaffValues } from './staff.types';

interface Props {
  /** The person being edited; null to add someone. */
  staff: PosStaff | null;
  onSubmit: (values: StaffValues) => Promise<void>;
  onCancel: () => void;
  /** More things to do with this person, drawn above the buttons. */
  extra?: ReactNode;
}

/** Add or change a staff member. Their PIN is set on its own, never here. */
export default function StaffForm({ staff, onSubmit, onCancel, extra }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeStaffSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<StaffValues>({ resolver: zodResolver(schema), defaultValues: staffDefaults(staff) });
  const roles = STAFF_ROLES.map((role) => ({ value: role, label: t(`venueSmartWebPos.settings.staff.${role}`) }));
  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="staff-form">
      <RhfTextField control={control} name="name" label={t('venueSmartWebPos.settings.staff.name')} slotProps={{ htmlInput: { maxLength: STAFF_NAME_MAX } }} />
      <RhfSelect control={control} name="role" label={t('venueSmartWebPos.settings.staff.role')} options={roles} />
      {staff ? <RhfSwitch control={control} name="active" label={t('venueSmartWebPos.settings.staff.activeLabel')} /> : null}
      {extra}
      <FormButtons submitLabel={t('venueSmartWebPos.common.save')} busy={formState.isSubmitting} onCancel={onCancel} testId="staff" />
    </Stack>
  );
}
