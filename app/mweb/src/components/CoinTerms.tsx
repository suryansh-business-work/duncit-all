import { Stack, Typography } from '@mui/material';
import { coinTerms } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';

/** The coin and round-up rules, in small print beside where coins are used. RN twin: CoinTerms. */
export default function CoinTerms({ place }: Readonly<{ place: Parameters<typeof coinTerms>[1] }>) {
  const { t } = useTranslation();
  return (
    <Stack data-testid="coin-terms" spacing={0.5}>
      {coinTerms(t, place).map((line) => (
        <Typography key={line} variant="caption" sx={{ color: 'text.secondary' }}>
          {line}
        </Typography>
      ))}
    </Stack>
  );
}
