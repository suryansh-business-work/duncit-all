import { useMemo } from 'react';
import { Alert, Box, Chip, MenuItem, Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import { ONBOARDING_ACTION_HINT_KEYS, ONBOARDING_ACTION_LABEL_KEYS, offeredExitsOf, onboardingActionOf, onboardingOptionOf } from '../../onboarding';
import type { ConfigProps } from './config-props';
import { onboardingActionSchema, type OnboardingActionValues } from './bot-schemas';
import { useNodeForm } from './useNodeForm';

/** A label key's copy, or the server's own id for an action this build has no copy for. */
const own = (keys: Readonly<Record<string, string>>, action: string) => (Object.hasOwn(keys, action) ? keys[action] : null);

/** The values an action reads or writes, as {{tokens}} — shown, never typed. */
function VariableList({ title, hint, names, testId }: Readonly<{ title: string; hint: string; names: readonly string[]; testId: string }>) {
  const { t } = useTranslation();
  return (
    <Box data-testid={testId}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
        {hint}
      </Typography>
      <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
        {names.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('ai.automation.inspector.onboarding.noVariables')}
          </Typography>
        ) : (
          names.map((name) => <Chip key={name} size="small" variant="outlined" label={`{{${name}}}`} sx={{ fontFamily: 'monospace' }} />)
        )}
      </Stack>
    </Box>
  );
}

/**
 * The onboarding step: pick which engine action runs. The list, each action's
 * exits and its variables come from the server (`onboarding_actions`), so a
 * flow author never types an endpoint, a key or an API field.
 */
export default function OnboardingActionConfig({ nodeId, config, options, onChange }: Readonly<ConfigProps>) {
  const { t } = useTranslation();
  const offered = useMemo(() => options.onboarding_actions ?? [], [options.onboarding_actions]);
  const actions = useMemo(() => offered.map((option) => option.action), [offered]);
  const schema = useMemo(() => onboardingActionSchema(t, actions), [t, actions]);
  const values: OnboardingActionValues = { action: onboardingActionOf(config) };
  const { control, watch } = useNodeForm(nodeId, schema, values, (next) => onChange({ ...config, action: next.action, exits: offeredExitsOf(offered, next.action) }));
  const picked = onboardingOptionOf(offered, watch('action'));

  if (offered.length === 0) return <Alert severity="info">{t('ai.automation.inspector.onboarding.noActions')}</Alert>;

  const label = (action: string) => {
    const key = own(ONBOARDING_ACTION_LABEL_KEYS, action);
    return key ? t(key) : action;
  };
  const hintKey = picked ? own(ONBOARDING_ACTION_HINT_KEYS, picked.action) : null;

  return (
    <Stack spacing={2}>
      <RhfTextField
        control={control}
        name="action"
        select
        required
        label={t('ai.automation.inspector.onboarding.action')}
        hint={hintKey ? t(hintKey) : t('ai.automation.inspector.onboarding.actionHint')}
        size="small"
        slotProps={{ htmlInput: { 'data-testid': 'onboarding-action-select' } }}
      >
        {offered.map((option) => (
          <MenuItem key={option.action} value={option.action}>
            {label(option.action)}
          </MenuItem>
        ))}
      </RhfTextField>
      {picked && (
        <>
          <VariableList
            testId="onboarding-action-reads"
            title={t('ai.automation.inspector.onboarding.reads')}
            hint={t('ai.automation.inspector.onboarding.readsHint')}
            names={picked.reads}
          />
          <VariableList
            testId="onboarding-action-writes"
            title={t('ai.automation.inspector.onboarding.writes')}
            hint={t('ai.automation.inspector.onboarding.writesHint')}
            names={picked.writes}
          />
        </>
      )}
    </Stack>
  );
}
