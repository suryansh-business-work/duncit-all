import { useMemo, type HTMLAttributes, type Ref } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Autocomplete, Box, Chip, Stack, TextField, Typography } from '@mui/material';
import type { OpenAiModelKind } from '@duncit/gql-types';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { priceText, warningLabel, warningSeverity } from './format';
import { ModelNotice } from './ModelNotice';
import { OPENAI_MODEL_OPTIONS, type ModelView } from './queries';

export interface ModelSelectProps {
  /** What the model is for: only models switched on for it are offered. */
  kind: OpenAiModelKind;
  /** '' follows the Tech portal default. */
  value: string;
  /** The picked id, and what is known about it when it is on offer. */
  onChange: (model: string, view?: ModelView) => void;
  label: string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  /** Also accept a typed name — a Gemini or Claude model where the feature can run on one. */
  allowCustom?: boolean;
  /** The setting cannot follow the default and must name a model. */
  required?: boolean;
  onBlur?: () => void;
  inputRef?: Ref<HTMLInputElement>;
}

/** Models the Tech portal's OpenAI switches do not cover. */
const OTHER_PROVIDER = /^(?:gemini|claude)-/i;

interface ModelOptionProps extends HTMLAttributes<HTMLLIElement> {
  model: ModelView | undefined;
  label: string;
}

function ModelOption({ model, label, ...rest }: Readonly<ModelOptionProps>) {
  const { t } = useTranslation();
  return (
    <Box component="li" {...rest}>
      <Stack sx={{ minWidth: 0, width: '100%' }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="body2">{label}</Typography>
          {model?.warnings.map((w) => <Chip key={w.code} size="small" variant="outlined" color={warningSeverity(w.code)} label={warningLabel(w.code, t)} />)}
        </Stack>
        {model ? (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {priceText(model, t)}
          </Typography>
        ) : null}
      </Stack>
    </Box>
  );
}

/**
 * Picks one of the OpenAI models switched on in the Tech portal, with the
 * default already selected, its live price, and the warnings about the model
 * that will actually run.
 */
export function ModelSelect({ kind, value, onChange, label, hint, error, disabled, allowCustom = false, required, onBlur, inputRef }: Readonly<ModelSelectProps>) {
  const { t } = useTranslation();
  const { data, loading, error: loadError } = useQuery(OPENAI_MODEL_OPTIONS, { variables: { kind }, fetchPolicy: 'cache-and-network' });
  const offered = data?.openAiModelOptions;
  const byId = useMemo(() => new Map((offered?.options ?? []).map((m) => [m.id, m])), [offered]);
  const standard = offered?.default_model ?? '';
  const defaultLabel = standard ? t('shell.aiModels.defaultIs', { vars: { model: standard } }) : t('shell.aiModels.default');
  const labelOf = (id: string) => id || defaultLabel;

  // A saved model that is no longer on offer stays visible until it is changed.
  const saved = value && !byId.has(value) ? [value] : [];
  const options = [...(required ? [] : ['']), ...byId.keys(), ...saved];
  const shown = byId.get(value || standard);
  const off = Boolean(offered) && saved.length > 0 && !OTHER_PROVIDER.test(value);
  const pick = (next: string | null) => {
    const id = !next || next === defaultLabel ? '' : next.trim();
    onChange(id, byId.get(id));
  };

  return (
    <Stack spacing={1}>
      {/* Keyed on the default: where a name can be typed, MUI keeps the text it first drew when only a label changes. */}
      <Autocomplete<string, false, boolean, boolean>
        key={standard}
        freeSolo={allowCustom}
        autoSelect={allowCustom}
        disableClearable={!allowCustom}
        options={options}
        value={value}
        loading={loading && !offered}
        disabled={disabled}
        getOptionLabel={labelOf}
        onChange={(_e, next) => pick(next)}
        onBlur={onBlur}
        renderOption={({ key, ...props }, id) => <ModelOption key={key} {...props} model={byId.get(id || standard)} label={labelOf(id)} />}
        renderInput={(params) => <TextField {...params} inputRef={inputRef} label={label} required={required} error={Boolean(error)} helperText={error ?? hint ?? ' '} />}
      />
      {loadError ? <Alert severity="warning">{t('shell.aiModels.loadFailed', { vars: { reason: parseApiError(loadError) } })}</Alert> : null}
      {off ? <Alert severity="warning">{t('shell.aiModels.switchedOff', { vars: { model: value } })}</Alert> : null}
      {shown ? <ModelNotice model={shown} /> : null}
    </Stack>
  );
}
