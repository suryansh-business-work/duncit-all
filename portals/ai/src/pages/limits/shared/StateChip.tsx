import { Chip } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { AI_STATE_KEYS, AI_STATE_TONES, type AiLimitStateKey } from '@duncit/utils';

/** Where an allowance stands, in the words and colour every app uses. */
export default function StateChip({ state }: Readonly<{ state: AiLimitStateKey }>) {
  const { t } = useTranslation();
  return <Chip size="small" color={AI_STATE_TONES[state]} label={t(AI_STATE_KEYS[state])} />;
}
