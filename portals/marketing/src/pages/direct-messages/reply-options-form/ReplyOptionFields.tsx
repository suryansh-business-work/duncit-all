import { Controller, useWatch, type Control, type FieldValues, type Path } from 'react-hook-form';
import { FormControl, FormControlLabel, FormLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { BASIS_COPY, languageOptions } from './copy';
import { REPLY_BASES, REPLY_PROMPT_MAX, type SocialReplyBasis, type SocialReplyLanguage } from './reply-options.types';

function BasisLabel({ basis }: Readonly<{ basis: SocialReplyBasis }>) {
  const { t } = useTranslation();
  return (
    <Stack>
      <Typography variant="body2">{t(BASIS_COPY[basis].label)}</Typography>
      <Typography variant="caption" color="text.secondary">
        {t(BASIS_COPY[basis].hint)}
      </Typography>
    </Stack>
  );
}

/** What the three fields are called in the form they are on. */
export interface ReplyOptionNames<T extends FieldValues> {
  basis: Path<T>;
  prompt: Path<T>;
  language: Path<T>;
}

interface Props<T extends FieldValues> {
  control: Control<T>;
  names: ReplyOptionNames<T>;
  /** The Localization key under the prompt. */
  promptHint: string;
  detected: SocialReplyLanguage | null;
  /** Shown to be read, not changed. */
  disabled?: boolean;
}

/** What the AI goes by, the prompt when it goes by one, and the language: for one suggestion, one chat or every chat. */
export default function ReplyOptionFields<T extends FieldValues>({ control, names, promptHint, detected, disabled = false }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const basis: SocialReplyBasis = useWatch({ control, name: names.basis });
  return (
    <Stack spacing={2}>
      <Controller
        control={control}
        name={names.basis}
        render={({ field }) => (
          <FormControl component="fieldset" disabled={disabled}>
            <FormLabel component="legend">{t('marketing.replyOptions.basis')}</FormLabel>
            <RadioGroup value={field.value} onChange={field.onChange} onBlur={field.onBlur}>
              {REPLY_BASES.map((value) => (
                <FormControlLabel key={value} value={value} control={<Radio />} label={<BasisLabel basis={value} />} data-testid={`reply-basis-${value.toLowerCase()}`} />
              ))}
            </RadioGroup>
          </FormControl>
        )}
      />
      {basis === 'PROMPT' && (
        <RhfTextField
          control={control}
          name={names.prompt}
          label={t('marketing.replyOptions.promptField')}
          hint={t(promptHint, { vars: { max: REPLY_PROMPT_MAX } })}
          multiline
          minRows={3}
          maxRows={8}
          required
          disabled={disabled}
        />
      )}
      <RhfSelect control={control} name={names.language} label={t('marketing.replyOptions.language')} hint={t('marketing.replyOptions.languageHint')} options={languageOptions(t, detected)} disabled={disabled} />
    </Stack>
  );
}
