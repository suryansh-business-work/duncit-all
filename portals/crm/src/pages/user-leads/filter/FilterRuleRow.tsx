import { Autocomplete, MenuItem, Stack, TextField } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { newWaRule, WA_FILTER_FIELDS, waFilterField, waFilterOp, waFilterOps } from '@duncit/utils';
import type { LeadFacets } from '../waLeads.gql';
import type { DraftRule } from './filterDraft';
import RuleValue from './RuleValue';

interface Props {
  rule: DraftRule;
  facets: LeadFacets | null;
  onChange: (rule: DraftRule) => void;
  onRemove: () => void;
}

const FIELD_KEYS = WA_FILTER_FIELDS.map((field) => field.key);

/** One rule: the field, how it compares, and what with. */
export default function FilterRuleRow({ rule, facets, onChange, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const field = waFilterField(rule.field) ?? WA_FILTER_FIELDS[0];
  const ops = waFilterOps(field.kind);
  const current = waFilterOp(field.kind, rule.op);
  // An operator only AI or an old saved filter uses is offered while the rule holds it.
  const shownOps = current && !ops.includes(current) ? [...ops, current] : ops;

  const changeOp = (op: string) => {
    const sameInput = waFilterOp(field.kind, op)?.input === current?.input;
    onChange(sameInput ? { ...rule, op } : { ...rule, op, value: null, values: null });
  };

  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1}
      sx={{ alignItems: { sm: 'flex-start' } }}
      role="group"
      aria-label={t('crmWaLeads.filter.ruleLabel', { vars: { field: t(field.labelKey) } })}
      data-testid="wa-filter-rule"
    >
      <Autocomplete
        disableClearable
        size="small"
        options={FIELD_KEYS}
        getOptionLabel={(key) => t(waFilterField(key)?.labelKey ?? 'crmWa.common.unknown')}
        value={field.key}
        onChange={(_, key) => onChange({ ...newWaRule(key), id: rule.id })}
        sx={{ width: { xs: '100%', sm: 220 }, flexShrink: 0 }}
        renderInput={(params) => <TextField {...params} label={t('crmWaLeads.filter.field')} />}
      />
      <TextField
        select
        size="small"
        label={t('crmWaLeads.filter.condition')}
        value={rule.op}
        onChange={(e) => changeOp(e.target.value)}
        sx={{ width: { xs: '100%', sm: 180 }, flexShrink: 0 }}
      >
        {shownOps.map((item) => (
          <MenuItem key={item.op} value={item.op}>
            {t(item.labelKey)}
          </MenuItem>
        ))}
      </TextField>
      <RuleValue rule={rule} facets={facets} onChange={onChange} />
      <DuncitIconButton aria-label={t('crmWaLeads.filter.removeRule', { vars: { field: t(field.labelKey) } })} onClick={onRemove} sx={{ ml: { sm: 'auto' } }}>
        <DeleteIcon fontSize="small" />
      </DuncitIconButton>
    </Stack>
  );
}
