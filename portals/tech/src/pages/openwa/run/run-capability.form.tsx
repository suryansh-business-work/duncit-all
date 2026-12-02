import { useEffect, useMemo, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { StatusChip } from '@duncit/ui';
import JsonBlock from '../components/JsonBlock';
import type { CapabilityRow } from '../queries';
import { ACCESS_COLORS, accessLabel } from '../shared';
import { exampleInput, makeRunCapabilitySchema, type RunCapabilityValues } from './run-capability.types';

interface Props {
  rows: readonly CapabilityRow[];
  initialOp: string;
  running: boolean;
  onSubmit: (values: RunCapabilityValues, row: CapabilityRow) => void;
}

/** Pick a capability, fill in its arguments (prefilled from its input schema) and say why. */
export default function RunCapabilityForm({ rows, initialOp, running, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const byOp = useMemo(() => new Map(rows.map((row) => [row.op, row])), [rows]);
  const schema = useMemo(() => makeRunCapabilitySchema(t, (op) => (byOp.get(op)?.access ?? 'READ') !== 'READ'), [t, byOp]);
  const start = byOp.has(initialOp) ? initialOp : '';
  const { control, handleSubmit, setValue } = useForm<RunCapabilityValues>({
    resolver: zodResolver(schema),
    defaultValues: { capability: start, input_json: exampleInput(byOp.get(start)?.input_schema_json), reason: '' },
    mode: 'onTouched',
  });
  const op = useWatch({ control, name: 'capability' });
  const prefilled = useRef(op);
  useEffect(() => {
    if (op === prefilled.current) return;
    prefilled.current = op;
    setValue('input_json', exampleInput(byOp.get(op)?.input_schema_json), { shouldValidate: true });
  }, [op, byOp, setValue]);
  const row = byOp.get(op);
  const options = useMemo(() => rows.map((one) => ({ value: one.op, label: `${one.tool ?? one.op} · ${accessLabel(one.access, t)}` })), [rows, t]);
  // The row exists whenever the schema passed: the capability field only takes listed ops.
  const submit = (values: RunCapabilityValues) => onSubmit(values, byOp.get(values.capability) as CapabilityRow);

  return (
    <Card variant="outlined">
      <CardContent>
        <form noValidate onSubmit={handleSubmit(submit)} aria-label={t('openwa.run.formTitle')}>
          <Stack spacing={2}>
            <RhfSelect control={control} name="capability" required label={t('openwa.run.capability')} options={options} />
            {row ? (
              <Stack spacing={1}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
                  <StatusChip size="small" status={row.access} label={accessLabel(row.access, t)} colorMap={ACCESS_COLORS} />
                  <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>{`${row.method} ${row.path}`}</Typography>
                </Stack>
                {row.note ? <Typography variant="body2" sx={{ color: 'text.secondary' }}>{row.note}</Typography> : null}
                {row.access === 'READ' ? null : <Alert severity="warning">{t('openwa.run.reachesPeople')}</Alert>}
                <Typography variant="caption" component="h3" sx={{ color: 'text.secondary' }}>{t('openwa.run.schema')}</Typography>
                <JsonBlock json={row.input_schema_json} label={t('openwa.run.schema')} />
              </Stack>
            ) : null}
            <RhfTextField control={control} name="input_json" multiline minRows={6} label={t('openwa.run.input')} hint={t('openwa.run.inputHint')} />
            <RhfTextField control={control} name="reason" label={t('openwa.run.reason')} hint={t('openwa.run.reasonHint')} required={!!row && row.access !== 'READ'} />
            <Stack direction="row">
              <DuncitButton type="submit" loading={running} color={row?.access === 'DESTRUCTIVE' ? 'error' : 'primary'}>
                {t('openwa.run.submit')}
              </DuncitButton>
            </Stack>
          </Stack>
        </form>
      </CardContent>
    </Card>
  );
}
