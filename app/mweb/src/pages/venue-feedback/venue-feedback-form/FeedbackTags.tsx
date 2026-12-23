import { Chip, Stack, Typography } from '@mui/material';
import { VENUE_FEEDBACK_LIMITS, VENUE_FEEDBACK_TAGS } from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';

interface Props {
  value: string[];
  onChange: (tags: string[]) => void;
  disabled?: boolean;
}

const LABEL_ID = 'venue-feedback-tags-label';

/**
 * Quick notes as toggle chips. The stored value is the tag's key, never its
 * label, so the venue reads it in its own language. Past the server's limit no
 * further tag can be added.
 */
export default function FeedbackTags({ value, onChange, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const full = value.length >= VENUE_FEEDBACK_LIMITS.tagsMax;
  const toggle = (tag: string) => onChange(value.includes(tag) ? value.filter((item) => item !== tag) : [...value, tag]);

  return (
    <Stack spacing={1}>
      <Typography id={LABEL_ID} variant="body2" sx={{ fontWeight: 600 }}>
        {t('venueFeedback.form.tags')}
      </Typography>
      <Stack role="group" aria-labelledby={LABEL_ID} direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }} data-testid="venue-feedback-tags">
        {VENUE_FEEDBACK_TAGS.map((tag) => {
          const selected = value.includes(tag);
          return (
            <Chip
              key={tag}
              label={t(`venueFeedback.tags.${tag}`)}
              color={selected ? 'primary' : 'default'}
              variant={selected ? 'filled' : 'outlined'}
              aria-pressed={selected}
              disabled={disabled || (full && !selected)}
              onClick={() => toggle(tag)}
              data-testid={`venue-feedback-tag-${tag}`}
            />
          );
        })}
      </Stack>
    </Stack>
  );
}
