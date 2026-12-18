import { useWatch, type Control, type UseFormSetValue } from 'react-hook-form';
import { YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import { ToggleRow } from '@/components/ToggleRow';
import { useTranslation } from '@/hooks/useTranslation';

import { ChoiceChips } from './ChoiceChips';
import { PRINTER_TYPES, PRINTER_WIDTHS, SETUP_LIMITS, type RegisterValues } from './setupForms';

interface Props {
  control: Control<RegisterValues>;
  setValue: UseFormSetValue<RegisterValues>;
}

/** The till's receipt printer (type, paper, name, print after payment) and its card machine, each switched on first. */
export function RegisterDeviceFields({ control, setValue }: Readonly<Props>) {
  const { t } = useTranslation();
  const [printer, printerType, printerWidth, printAfterPay, terminal, terminalPaired] = useWatch({
    control,
    name: ['printer', 'printerType', 'printerWidth', 'printAfterPay', 'terminal', 'terminalPaired'],
  });
  return (
    <YStack gap={14}>
      <ToggleRow
        testID="pos-register-printer"
        label={t('venueSmartPos.register.printer')}
        hint={t('venueSmartPos.register.printerHint')}
        value={printer}
        onChange={(next) => setValue('printer', next)}
      />
      {printer ? (
        <YStack gap={14}>
          <ChoiceChips
            testID="pos-register-printer-type"
            label={t('venueSmartPos.register.printerType')}
            choices={PRINTER_TYPES.map((value) => ({
              value,
              label: t(`venueSmartPos.register.printerTypes.${value}`),
            }))}
            picked={[printerType]}
            onPick={(next) => setValue('printerType', next)}
          />
          <ChoiceChips
            testID="pos-register-printer-width"
            label={t('venueSmartPos.register.printerWidth')}
            choices={PRINTER_WIDTHS.map((value) => ({
              value,
              label: t('venueSmartPos.register.paperWidth', { vars: { mm: value } }),
            }))}
            picked={[printerWidth]}
            onPick={(next) => setValue('printerWidth', next)}
          />
          <FormTextField
            control={control}
            name="printerName"
            label={t('venueSmartPos.register.printerName')}
            hint={t('venueSmartPos.register.printerNameHint')}
            maxLength={SETUP_LIMITS.printerName}
          />
          <ToggleRow
            testID="pos-register-print-after"
            label={t('venueSmartPos.register.printAfterPay')}
            value={printAfterPay}
            onChange={(next) => setValue('printAfterPay', next)}
          />
        </YStack>
      ) : null}
      <ToggleRow
        testID="pos-register-terminal"
        label={t('venueSmartPos.register.terminal')}
        hint={t('venueSmartPos.register.terminalHint')}
        value={terminal}
        onChange={(next) => setValue('terminal', next)}
      />
      {terminal ? (
        <YStack gap={14}>
          <FormTextField
            control={control}
            name="terminalLabel"
            label={t('venueSmartPos.register.terminalLabel')}
            hint={t('venueSmartPos.register.terminalLabelHint')}
            maxLength={SETUP_LIMITS.cardLabel}
          />
          <ToggleRow
            testID="pos-register-terminal-paired"
            label={t('venueSmartPos.register.terminalPaired')}
            value={terminalPaired}
            onChange={(next) => setValue('terminalPaired', next)}
          />
        </YStack>
      ) : null}
    </YStack>
  );
}
