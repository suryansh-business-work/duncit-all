import type { ReactNode } from 'react';
import { Box, Link, Stack, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';

import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

export type StepState = 'done' | 'open' | 'ahead';

interface CheckoutStepProps {
  number: number;
  title: string;
  state: StepState;
  /** What was given in a finished step. */
  answer?: string;
  /** Goes back to a finished step. */
  onChange: () => void;
  children: ReactNode;
}

/** One checkout step: its number, its name, then the form while it is open or the answer once it is done. */
export function CheckoutStep({ number, title, state, answer, onChange, children }: Readonly<CheckoutStepProps>) {
  const { t } = useStoreT();
  const done = state === 'done';
  const ink = state === 'ahead' ? T.subtle : T.ink;
  return (
    <Box component="li" aria-current={state === 'open' ? 'step' : undefined} sx={{ borderTop: 1, borderColor: T.border, py: '26px' }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: '16px' }}>
        <Box
          aria-hidden
          sx={{ width: 32, height: 32, flexShrink: 0, borderRadius: '50%', border: 1, borderColor: ink, display: 'grid', placeItems: 'center', fontWeight: 600, fontSize: '0.9375rem', color: done ? T.onBrand : ink, bgcolor: done ? T.navBar : 'transparent' }}
        >
          {done ? <CheckRoundedIcon fontSize="small" /> : number}
        </Box>
        <Typography variant="h3" component="h2" sx={{ flexGrow: 1, color: ink }}>
          {title}
        </Typography>
        {done ? (
          <Link component="button" type="button" onClick={onChange} aria-label={t('ecommStore.checkout.changeNamed', { vars: { name: title } })} sx={{ color: T.subtle, fontSize: '0.9375rem', minHeight: 32, textDecoration: 'underline' }}>
            {t('ecommStore.checkout.change')}
          </Link>
        ) : null}
      </Stack>
      {done && answer ? <Typography sx={{ pt: '8px', pl: '48px', color: T.muted }}>{answer}</Typography> : null}
      {state === 'open' ? <Box sx={{ pt: '24px', pl: { xs: 0, md: '48px' } }}>{children}</Box> : null}
    </Box>
  );
}
