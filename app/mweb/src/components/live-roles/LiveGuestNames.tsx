import { useState } from 'react';
import { ButtonBase, Typography } from '@mui/material';
import { typography } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import { liveText } from './liveStyles';

/** Names shown before "+ N more". */
const FIRST_NAMES = 4;

/** Who is booked in: the first few names, then everyone when asked. */
export default function LiveGuestNames({ names = [] }: Readonly<{ names?: string[] }>) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const shown = all ? names : names.slice(0, FIRST_NAMES);
  const hidden = names.length - shown.length;
  return (
    <Typography sx={{ ...liveText(typography.size.hint, typography.weight.regular, 'text.secondary'), overflowWrap: 'anywhere' }}>
      <span data-testid="live-guest-names">{names.length === 0 ? t('mweb.liveRoles.noGuests') : shown.join(', ')}</span>
      {hidden > 0 && ' '}
      {hidden > 0 && (
        <ButtonBase
          component="span"
          data-testid="live-guests-more"
          onClick={() => setAll(true)}
          sx={{ display: 'inline', verticalAlign: 'baseline', font: 'inherit', fontWeight: typography.weight.bold, color: 'primary.main' }}
        >
          {/* Never broken across two lines. */}
          {t('mweb.liveRoles.moreGuests', { vars: { count: hidden } }).replaceAll(' ', '\u00a0')}
        </ButtonBase>
      )}
    </Typography>
  );
}
