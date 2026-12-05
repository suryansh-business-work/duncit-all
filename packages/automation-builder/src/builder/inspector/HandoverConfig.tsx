import { useMemo } from 'react';
import { Alert, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import { DEFAULT_TAKEOVER_HOURS, MAX_TAKEOVER_HOURS } from '../../limits';
import type { ConfigProps } from './config-props';
import { handoverSchema, type HandoverValues } from './bot-schemas';
import { str } from './schemas';
import { useNodeForm } from './useNodeForm';

/** Hand over to a person — the bot goes quiet in this chat for a while, and the flow ends. */
export default function HandoverConfig({ nodeId, config, onChange }: Readonly<ConfigProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => handoverSchema(t), [t]);
  const values: HandoverValues = { hours: Number(config.hours) || DEFAULT_TAKEOVER_HOURS, note: str(config.note) };
  const { control } = useNodeForm(nodeId, schema, values, (next) => onChange({ ...config, hours: Number(next.hours), note: next.note }));
  return (
    <Stack spacing={2}>
      <Alert severity="info">{t('ai.automation.inspector.handover.endsNote')}</Alert>
      <RhfTextField
        control={control}
        name="hours"
        type="number"
        label={t('ai.automation.inspector.handover.hours')}
        hint={t('ai.automation.inspector.handover.hoursHint', { vars: { max: MAX_TAKEOVER_HOURS } })}
        size="small"
        slotProps={{ htmlInput: { min: 1, max: MAX_TAKEOVER_HOURS, step: 1 } }}
      />
      <RhfTextField
        control={control}
        name="note"
        label={t('ai.automation.inspector.handover.note')}
        hint={t('ai.automation.inspector.handover.noteHint')}
        size="small"
        multiline
        minRows={2}
      />
    </Stack>
  );
}
