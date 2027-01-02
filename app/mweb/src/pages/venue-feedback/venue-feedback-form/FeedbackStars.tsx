import { TOUCH_TARGET } from '@duncit/buttons';
import { FormHelperText, Rating, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../../i18n/useTranslation';

interface Props {
  /** Ties the stars to their visible label for a screen reader. */
  id: string;
  label: string;
  /** 0 = nothing chosen yet. */
  value: number;
  /** 0 when the guest clears the stars. */
  onChange: (stars: number) => void;
  disabled?: boolean;
  error?: string;
  size?: 'medium' | 'large';
}

/**
 * One labelled 1-5 star control (MUI Rating: arrow keys move it, each star is
 * named "n out of 5 stars"). Used for the overall rating and each category.
 */
export default function FeedbackStars({ id, label, value, onChange, disabled, error, size = 'medium' }: Readonly<Props>) {
  const { t } = useTranslation();
  const labelId = `${id}-label`;
  return (
    <Stack spacing={0.5} data-testid={id}>
      <Typography id={labelId} variant="body2" sx={{ fontWeight: 600 }}>
        {label}
      </Typography>
      <Rating
        name={id}
        size={size}
        aria-labelledby={labelId}
        value={value || null}
        onChange={(_event, next) => onChange(next ?? 0)}
        getLabelText={(stars) => t('venueFeedback.form.star', { vars: { count: String(stars) } })}
        disabled={disabled}
        // Each star is a full touch target tall, however small its glyph.
        sx={{ '& .MuiRating-icon': { minHeight: TOUCH_TARGET, alignItems: 'center' } }}
      />
      {error && (
        <FormHelperText error role="alert" data-testid={`${id}-error`}>
          {error}
        </FormHelperText>
      )}
    </Stack>
  );
}
