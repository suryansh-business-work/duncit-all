import { Chip, Stack, Switch, Tooltip, Typography } from '@mui/material';
import type { useTranslation } from '@duncit/app-settings';
import { EffortSelect, effortLabel, modelUsd, warningLabel, warningSeverity, warningText } from '@duncit/shell';
import { kindLabel } from './kinds';
import type { ModelRow } from './queries';
import type { ModelActions } from './useModelActions';

export type Translate = ReturnType<typeof useTranslation>['t'];

/** The model id, and what it is the default for. */
export function ModelCell({ model, t }: Readonly<{ model: ModelRow; t: Translate }>) {
  return (
    <Stack component="span" sx={{ lineHeight: 1.3, py: 0.5 }}>
      <Typography variant="body2" component="span" sx={{ fontWeight: 700 }}>
        {model.id}
      </Typography>
      {model.default_for.length > 0 ? (
        <Stack direction="row" component="span" useFlexGap spacing={0.5} sx={{ flexWrap: 'wrap' }}>
          {model.default_for.map((kind) => (
            <Chip key={kind} size="small" color="primary" label={t('tech.openAiModels.defaultFor', { vars: { kind: kindLabel(kind, t) } })} />
          ))}
        </Stack>
      ) : null}
    </Stack>
  );
}

interface ActionCell {
  model: ModelRow;
  actions: Pick<ModelActions, 'toggle' | 'setEffort' | 'pending'>;
  t: Translate;
}

/** A default is always on, so its switch is locked with the reason on hover. */
export function EnabledCell({ model, actions, t }: Readonly<ActionCell>) {
  const isDefault = model.default_for.length > 0;
  return (
    <Tooltip title={isDefault ? t('tech.openAiModels.defaultLocked') : ''}>
      <span>
        <Switch
          size="small"
          checked={model.enabled}
          disabled={actions.pending !== null || (isDefault && model.enabled) || (!model.enabled && !model.available)}
          onChange={(_e, checked) => actions.toggle(model, checked)}
          slotProps={{ input: { 'aria-label': t('tech.openAiModels.switchAria', { vars: { model: model.id } }) } }}
        />
      </span>
    </Tooltip>
  );
}

export function EffortCell({ model, actions, t }: Readonly<ActionCell>) {
  if (model.efforts.length === 0) return <span>—</span>;
  return (
    <EffortSelect
      efforts={model.efforts}
      value={model.effort}
      automatic={model.default_effort}
      ariaLabel={t('tech.openAiModels.effortAria', { vars: { model: model.id } })}
      disabled={actions.pending !== null}
      onChange={(effort) => actions.setEffort(model, effort)}
      sx={{ minWidth: 150 }}
    />
  );
}

/** What the effort reads as in the export, the filter and the sort. */
export const effortValue = (model: ModelRow, t: Translate): string => (model.effort ? effortLabel(model.effort, t) : '');

export function PriceCell({ value, high }: Readonly<{ value: number | null | undefined; high: boolean }>) {
  if (typeof value !== 'number') return <span>—</span>;
  return (
    <Typography variant="body2" component="span" sx={{ color: high ? 'warning.main' : 'text.primary', fontWeight: high ? 700 : 400 }}>
      {modelUsd(value)}
    </Typography>
  );
}

export function WarningsCell({ model, t }: Readonly<{ model: ModelRow; t: Translate }>) {
  if (model.warnings.length === 0) return <span>—</span>;
  return (
    <Stack direction="row" component="span" useFlexGap spacing={0.5} sx={{ flexWrap: 'wrap', py: 0.5 }}>
      {model.warnings.map((warning) => (
        <Tooltip key={warning.code} title={warningText(warning, model, t)}>
          <Chip size="small" variant="outlined" tabIndex={0} color={warningSeverity(warning.code)} label={warningLabel(warning.code, t)} />
        </Tooltip>
      ))}
    </Stack>
  );
}

export const warningsValue = (model: ModelRow, t: Translate): string => model.warnings.map((w) => warningText(w, model, t)).join(' ');
