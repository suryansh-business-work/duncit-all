import { Controller, type Control } from 'react-hook-form';
import { Grid, TextField } from '@mui/material';
import type { ShortLinkCodeProblem } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { CUSTOM_PATH_MAX } from './short-link-path';
import type { CustomPathCheckState } from './useCustomPathCheck';
import type { ShortLinkFormValues } from './short-link.types';

const PROBLEM_KEYS: Readonly<Record<ShortLinkCodeProblem, string>> = {
  INVALID: 'marketing.shortLinks.customPathInvalid',
  RESERVED: 'marketing.shortLinks.customPathReserved',
  TAKEN: 'marketing.shortLinks.customPathTaken',
};

/** Why the path cannot be used, or null: the form's own rule first, then the server's answer. */
function problemText(state: CustomPathCheckState, t: Translate, formError?: string): string | null {
  if (formError) return formError;
  const problem = state.check?.problem;
  if (problem) return t(PROBLEM_KEYS[problem]);
  return state.error;
}

/** What to say under a path that has no problem. */
function statusText(state: CustomPathCheckState, t: Translate): string {
  if (state.checking) return t('marketing.shortLinks.customPathChecking');
  if (state.check?.available) return t('marketing.shortLinks.customPathAvailable', { vars: { url: state.check.short_url } });
  return t('marketing.shortLinks.customPathHint');
}

interface Props {
  control: Control<ShortLinkFormValues, unknown, ShortLinkFormValues>;
  state: CustomPathCheckState;
}

/**
 * The link's own path after duncit.com/, offered when a link is created.
 * Blank keeps a random code. Whether the path is free is the server's answer,
 * shown live, so "already used" is said here rather than after Create.
 */
export default function CustomPathField({ control, state }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Grid size={12}>
      <Controller
        control={control}
        name="code"
        render={({ field: { ref, ...field }, fieldState }) => {
          const problem = problemText(state, t, fieldState.error?.message);
          return (
            <TextField
              {...field}
              inputRef={ref}
              fullWidth
              label={t('marketing.shortLinks.customPath')}
              placeholder={t('marketing.shortLinks.customPathPlaceholder')}
              error={!!problem}
              helperText={problem ?? statusText(state, t)}
              slotProps={{
                htmlInput: { maxLength: CUSTOM_PATH_MAX, autoCapitalize: 'none', spellCheck: false },
                // Read out as it changes, so a screen-reader user hears "already used" too.
                formHelperText: { role: 'status', 'aria-live': 'polite' },
              }}
            />
          );
        }}
      />
    </Grid>
  );
}
