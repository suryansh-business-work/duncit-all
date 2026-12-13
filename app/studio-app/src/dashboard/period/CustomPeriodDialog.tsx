import { useMemo } from 'react';
import { useController, useForm } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';
import { parseIsoDay } from '@duncit/datetime';
import { makeWalletStatementSchema, type WalletStatementValues } from '@duncit/forms/schemas';
import { zonedToday } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { StatementDateField } from '@/components/wallet/StatementDialog/StatementDateField';
import { useDateFormat } from '@/hooks/useDateFormat';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

interface Props {
  open: boolean;
  /** The days already picked, as 'yyyy-MM-dd' ('' when none). */
  from: string;
  to: string;
  onClose: () => void;
  onApply: (from: string, to: string) => void;
}

/**
 * Two days for a custom dashboard period. The rules are the wallet
 * statement's (same Zod schema): both days, the right way round, nothing in
 * the future and at most a year, each refused beside its box.
 */
export function CustomPeriodDialog({ open, from, to, onClose, onApply }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const fmt = useDateFormat();
  const now = fmt.now();
  const schema = useMemo(
    () => makeWalletStatementSchema(now, fmt.timeZone, t),
    [now, fmt.timeZone, t],
  );
  const form = useForm<WalletStatementValues>({
    resolver: formResolver<WalletStatementValues>(schema),
    values: { preset: 'CUSTOM', from, to, format: 'PDF' },
  });
  const fromField = useController({ control: form.control, name: 'from' });
  const toField = useController({ control: form.control, name: 'to' });
  const today = parseIsoDay(zonedToday(now, fmt.timeZone)) ?? now;
  const apply = form.handleSubmit((values) => onApply(values.from, values.to));

  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="period-custom"
      title={t('studioApp.dashboard.period.customTitle')}
      subtitle={t('studioApp.dashboard.period.customHint')}
      closeLabel={t('studioApp.dashboard.period.cancel')}
      variant="center"
    >
      <YStack gap={12}>
        <StatementDateField
          testID="period-custom-from"
          label={t('withdraw.statement.fromLabel')}
          value={fromField.field.value}
          onChange={fromField.field.onChange}
          maxDate={today}
          error={fromField.fieldState.error?.message}
        />
        <StatementDateField
          testID="period-custom-to"
          label={t('withdraw.statement.toLabel')}
          value={toField.field.value}
          onChange={toField.field.onChange}
          maxDate={today}
          error={toField.fieldState.error?.message}
        />
        <XStack gap={12}>
          <YStack flex={1}>
            <DuncitButton
              testID="period-custom-cancel"
              label={t('studioApp.dashboard.period.cancel')}
              variant="outline"
              fullWidth
              onPress={onClose}
            />
          </YStack>
          <YStack flex={1}>
            <DuncitButton
              testID="period-custom-apply"
              label={t('studioApp.dashboard.period.apply')}
              fullWidth
              onPress={() => fireAndForget(apply())}
            />
          </YStack>
        </XStack>
      </YStack>
    </DuncitDialog>
  );
}
