import { Chip, MenuItem, Select, Stack, ToggleButton, Tooltip, Typography } from '@mui/material';
import PsychologyOutlinedIcon from '@mui/icons-material/PsychologyOutlined';
import { useTranslation } from '@duncit/app-settings';
import { EffortSelect, priceText, warningLabel, warningSeverity, warningText } from '@duncit/shell';
import type { IntelModel } from '../../../graphql/chat';

export interface ModelChoice {
  model: string;
  /** '' leaves the effort to the model's own setting. */
  effort: string;
}

interface Props {
  value: ModelChoice;
  onChange: (next: ModelChoice) => void;
  models: IntelModel[];
  /** The model Deep think switches to; '' when none is on offer. */
  deepThinkModel: string;
  defaultModel: string;
  disabled?: boolean;
}

const selectSx = { minWidth: 0, maxWidth: { xs: '100%', sm: 220 }, '& .MuiSelect-select': { py: 0.75, fontSize: '0.8125rem' } };

const modelOf = (models: readonly IntelModel[], id: string) => models.find((m) => m.id === id);
const thinks = (models: readonly IntelModel[], id: string): boolean => Boolean(modelOf(models, id)?.details?.reasoning);

/**
 * What answers the question: the model, Deep think (a reasoning model, for hard
 * questions) and how hard it thinks. Only models switched on in the Tech portal
 * are here, the default is already chosen, and a costly choice says so.
 */
export default function ModelControls({ value, onChange, models, deepThinkModel, defaultModel, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const picked = modelOf(models, value.model) ?? modelOf(models, defaultModel);
  const details = picked?.details;
  const deep = thinks(models, picked?.id ?? '');
  const plain = models.find((m) => m.id === defaultModel && !m.details?.reasoning) ?? models.find((m) => !m.details?.reasoning);
  // Off goes back to a model that does not reason; with none on offer Deep think stays on.
  const target = deep ? (plain?.id ?? '') : deepThinkModel;
  const warnings = details?.warnings ?? [];

  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
      <Select
        size="small"
        value={picked?.id ?? ''}
        onChange={(e) => onChange({ model: e.target.value, effort: '' })}
        renderValue={() => t('intel.composer.modelValue', { vars: { model: picked?.label ?? '' } })}
        disabled={disabled}
        sx={selectSx}
        inputProps={{ 'aria-label': t('intel.composer.model') }}
      >
        {models.map((m) => (
          <MenuItem key={m.id} value={m.id} sx={{ display: 'block' }}>
            <Typography variant="body2">{m.label}</Typography>
            {m.details ? (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {priceText(m.details, t)}
              </Typography>
            ) : null}
          </MenuItem>
        ))}
      </Select>
      {deepThinkModel ? (
        <Tooltip title={t('intel.composer.deepThinkHint')}>
          <span>
            <ToggleButton size="small" value="deep" selected={deep} disabled={disabled || !target} onChange={() => onChange({ model: target, effort: '' })} sx={{ py: 0.5, textTransform: 'none' }}>
              <PsychologyOutlinedIcon fontSize="small" sx={{ mr: 0.5 }} />
              {t('intel.composer.deepThink')}
            </ToggleButton>
          </span>
        </Tooltip>
      ) : null}
      {details ? (
        <EffortSelect
          efforts={details.efforts}
          value={value.effort}
          automatic={details.effort || details.default_effort}
          ariaLabel={t('intel.composer.effort')}
          disabled={disabled}
          onChange={(effort) => onChange({ model: picked?.id ?? '', effort })}
          sx={selectSx}
        />
      ) : null}
      {details && warnings.length > 0
        ? warnings.map((warning) => (
            <Tooltip key={warning.code} title={warningText(warning, details, t)}>
              <Chip size="small" variant="outlined" tabIndex={0} color={warningSeverity(warning.code)} label={warningLabel(warning.code, t)} />
            </Tooltip>
          ))
        : null}
    </Stack>
  );
}
