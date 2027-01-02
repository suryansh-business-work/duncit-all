import type { ReactNode } from 'react';
import { Box, Link, Stack, Typography } from '@mui/material';

import { CARD_SX } from '../../components/SummaryPanel';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

export type StepState = 'done' | 'open' | 'ahead';

interface CheckoutStepProps {
  title: string;
  state: StepState;
  /** What was given in a finished step. */
  answer?: string;
  /** Goes back to a finished step. */
  onChange: () => void;
  children: ReactNode;
}

/** One checkout step's card: its name, then the form while it is open or the answer once it is done. */
export function CheckoutStep({ title, state, answer, onChange, children }: Readonly<CheckoutStepProps>) {
  const { t } = useStoreT();
  const done = state === 'done';
  return (
    <Box component="li" aria-current={state === 'open' ? 'step' : undefined} sx={{ ...CARD_SX, p: { xs: '16px', md: '24px' }, mb: '16px' }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: '16px' }}>
        <Typography variant="h3" component="h2" sx={{ flexGrow: 1, fontSize: { md: '1.25rem' }, color: state === 'ahead' ? T.subtle : T.ink }}>
          {title}
        </Typography>
        {done ? (
          <Link component="button" type="button" onClick={onChange} aria-label={t('ecommStore.checkout.changeNamed', { vars: { name: title } })} sx={{ color: T.ctaInk, fontSize: '0.9375rem', minHeight: 32, textDecoration: 'underline' }}>
            {t('ecommStore.checkout.change')}
          </Link>
        ) : null}
      </Stack>
      {done && answer ? <Typography sx={{ pt: '8px', color: T.muted }}>{answer}</Typography> : null}
      {state === 'open' ? <Box sx={{ pt: '16px' }}>{children}</Box> : null}
    </Box>
  );
}
