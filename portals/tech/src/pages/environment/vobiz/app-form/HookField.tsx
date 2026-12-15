import { useWatch, type Control } from 'react-hook-form';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import HookUrl from '../HookUrl';
import { hookLabel, type HookName } from '../labels';
import type { AppFormValues } from './app-form.types';

interface Props {
  control: Control<AppFormValues>;
  hook: HookName;
  /** The URL this server would use; empty when no server route serves the hook. */
  computed: string;
  appName: string;
}

/** One webhook: the computed URL to copy, and an Override that replaces it with a typed https URL. */
export default function HookField({ control, hook, computed, appName }: Readonly<Props>) {
  const { t } = useTranslation();
  const override = useWatch({ control, name: `${hook}.override` });
  const label = hookLabel(hook, t);
  return (
    <Stack spacing={1} data-testid={`vobiz-hook-${hook}`}>
      <HookUrl
        label={t('tech.environment.vobiz.form.computed', { vars: { hook: label } })}
        url={computed}
        copyLabel={t('tech.environment.vobiz.copyUrl', { vars: { hook: label, name: appName } })}
      />
      <RhfSwitch
        control={control}
        name={`${hook}.override`}
        label={t('tech.environment.vobiz.form.override', { vars: { hook: label } })}
        hint={computed ? t('tech.environment.vobiz.form.overrideHint') : t('tech.environment.vobiz.form.overrideNeeded')}
        disabled={!computed}
      />
      {override ? (
        <RhfTextField
          control={control}
          name={`${hook}.url`}
          type="url"
          required
          label={t('tech.environment.vobiz.form.overrideUrl', { vars: { hook: label } })}
          hint={t('tech.environment.vobiz.form.overrideUrlHint')}
          size="small"
        />
      ) : null}
    </Stack>
  );
}
