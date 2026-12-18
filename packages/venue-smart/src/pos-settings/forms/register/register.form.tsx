import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import type { PosRegister } from '../../../pos/pos.types';
import { useVenueSmartCopy } from '../../../pos/shared/copy';
import FormButtons from '../../../pos/shared/FormButtons';
import TestReceipt from '../../registers/TestReceipt';
import {
  CARD_LABEL_MAX,
  makeRegisterSchema,
  PRINTER_CHOICES,
  PRINTER_NAME_MAX,
  PRINTER_WIDTHS,
  REGISTER_LOCATION_MAX,
  REGISTER_NAME_MAX,
  registerDefaults,
  type RegisterValues,
} from './register.types';

interface Props {
  /** The register being edited; null to add one. */
  register: PosRegister | null;
  onSubmit: (values: RegisterValues) => Promise<void>;
  onCancel: () => void;
}

const KEY = 'venueSmartWebPos.settings.registers';

/** Add or change a register: its name and place, manager approval, receipts, and the printer and card machine it should use. */
export default function RegisterForm({ register, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeRegisterSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<RegisterValues>({ resolver: zodResolver(schema), defaultValues: registerDefaults(register) });
  const [printer, width, till] = useWatch({ control, name: ['printer_type', 'printer_width', 'name'] });
  const printerOptions = PRINTER_CHOICES.map((value) => ({ value, label: t(`${KEY}.printer${value}`) }));
  const widthOptions = PRINTER_WIDTHS.map((value) => ({ value, label: t(`${KEY}.width${value}`) }));
  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="register-form">
      <RhfTextField control={control} name="name" label={t(`${KEY}.name`)} slotProps={{ htmlInput: { maxLength: REGISTER_NAME_MAX } }} />
      <RhfTextField control={control} name="location" label={t(`${KEY}.location`)} slotProps={{ htmlInput: { maxLength: REGISTER_LOCATION_MAX } }} />
      <RhfSwitch control={control} name="manager_approval" label={t(`${KEY}.approval`)} />
      <RhfSwitch control={control} name="print_receipt_after_payment" label={t(`${KEY}.printAfterPay`)} />
      <RhfSwitch control={control} name="barcode_scanner" label={t('venueSmartPos.register.scanner')} hint={t('venueSmartPos.register.scannerHint')} />
      <Typography variant="body2" color="text.secondary">
        {t(`${KEY}.devicesHint`)}
      </Typography>
      <RhfSelect control={control} name="printer_type" label={t(`${KEY}.printer`)} options={printerOptions} />
      {printer === 'NONE' ? null : (
        <>
          <RhfSelect control={control} name="printer_width" label={t(`${KEY}.printerWidth`)} options={widthOptions} />
          <RhfTextField control={control} name="printer_name" label={t(`${KEY}.printerName`)} slotProps={{ htmlInput: { maxLength: PRINTER_NAME_MAX } }} />
          <TestReceipt till={till} width={width} />
        </>
      )}
      <RhfTextField control={control} name="card_label" label={t(`${KEY}.cardLabel`)} hint={t(`${KEY}.cardLabelHint`)} slotProps={{ htmlInput: { maxLength: CARD_LABEL_MAX } }} />
      <RhfSwitch control={control} name="card_paired" label={t(`${KEY}.cardPaired`)} />
      {register ? <RhfSwitch control={control} name="active" label={t(`${KEY}.activeLabel`)} /> : null}
      <FormButtons submitLabel={t('venueSmartWebPos.common.save')} busy={formState.isSubmitting} onCancel={onCancel} testId="register" />
    </Stack>
  );
}
