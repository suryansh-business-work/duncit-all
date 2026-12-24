import { Chip, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslation, type Translate } from '@duncit/shell';

/** A flag's plain words: the shipped label for the key, else the key made readable for a flag added later. */
export function flagLabel(t: Translate, flag: string): string {
  const key = `learning.flags.${flag}`;
  const text = t(key);
  return text === key ? flag.replaceAll('_', ' ') : text;
}

/** What a flag means, said gently; empty for a flag with no explanation yet. */
export function flagHint(t: Translate, flag: string): string {
  const key = `learning.flagHints.${flag}`;
  const text = t(key);
  return text === key ? '' : text;
}

/**
 * The notes on how a video or a person watched, as plain neutral chips: facts
 * for a manager to read, never a score and never red.
 */
export default function FlagChips({ flags }: Readonly<{ flags: readonly string[] }>) {
  const { t } = useTranslation();
  if (flags.length === 0) {
    return (
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('learning.flags.none')}
      </Typography>
    );
  }
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5 }} aria-label={t('learning.flags.label')} role="list">
      {flags.map((flag) => (
        <Tooltip key={flag} title={flagHint(t, flag)}>
          <Chip size="small" variant="outlined" label={flagLabel(t, flag)} role="listitem" />
        </Tooltip>
      ))}
    </Stack>
  );
}
