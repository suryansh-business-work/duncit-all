import { FormHelperText, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { asText } from '../../../canvas/text';
import type { FieldProps } from './FieldInput';

interface Rule {
  left: string;
  operator: string;
  right: string;
}

const rulesOf = (value: unknown): Rule[] => (Array.isArray(value) ? (value as Record<string, unknown>[]).map((row) => ({ left: asText(row.left), operator: asText(row.operator), right: asText(row.right) })) : []);

/** These compare a value with nothing. */
const ALONE = new Set(['is_empty', 'not_empty', 'is_true', 'is_false']);

/** Rows of value, comparison, value. */
export default function RulesField({ field, label, value, error, onChange, operators }: Readonly<FieldProps & { operators: readonly string[] }>) {
  const { t } = useTranslation();
  const rules = rulesOf(value);
  const set = (index: number, patch: Partial<Rule>) => onChange(rules.map((rule, at) => (at === index ? { ...rule, ...patch } : rule)));
  return (
    <Stack spacing={1}>
      <Typography variant="overline">{label}</Typography>
      {rules.map((rule, index) => (
        <Paper key={`rule-${index + 1}`} variant="outlined" sx={{ p: 1 }}>
          <Stack spacing={1}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TextField size="small" fullWidth label={t('workflows.step.ruleLeft')} value={rule.left} onChange={(event) => set(index, { left: event.target.value })} />
              <DuncitIconButton size="small" aria-label={t('workflows.step.removeRule', { vars: { n: index + 1 } })} onClick={() => onChange(rules.filter((_rule, at) => at !== index))}>
                <DeleteOutlinedIcon fontSize="small" />
              </DuncitIconButton>
            </Stack>
            <TextField select size="small" label={t('workflows.step.ruleOperator')} value={rule.operator} onChange={(event) => set(index, { operator: event.target.value })}>
              {operators.map((operator) => (
                <MenuItem key={operator} value={operator}>
                  {operator.replaceAll('_', ' ')}
                </MenuItem>
              ))}
            </TextField>
            {ALONE.has(rule.operator) ? null : <TextField size="small" label={t('workflows.step.ruleRight')} value={rule.right} onChange={(event) => set(index, { right: event.target.value })} />}
          </Stack>
        </Paper>
      ))}
      <FormHelperText error={Boolean(error)}>{error ?? field.help}</FormHelperText>
      <DuncitButton size="small" startIcon={<AddIcon />} onClick={() => onChange([...rules, { left: '', operator: 'equals', right: '' }])}>
        {t('workflows.step.addRule')}
      </DuncitButton>
    </Stack>
  );
}
